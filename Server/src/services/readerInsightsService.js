import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import ChapterInsightSummary from '../models/chapterInsightSummary.js';
import ChapterReaderStat from '../models/chapterReaderStat.js';
import ReadingProgress from '../models/readingProgress.js';
import { aiFeatureEnabled, settings } from '../config/aiAndModeration.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import { chapterWordCount } from '../utils/chapterLength.js';
import { chapterBlocks } from '../utils/chapterParagraphs.js';
import * as entitlements from './entitlementService.js';
import { publicBookComments, publicParagraphComments, publicQuotes } from './insights/readerActivity.js';

const fail = (message, code) => new GraphQLError(message, { extensions: { code } });

async function ownBook(user, bookId) {
  if (!user || user.isDeleted || user.isActive === false) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  const book = mongoose.isObjectIdOrHexString(bookId) && await Book.findOne({ _id: bookId, isDeleted: false, kind: { $ne: 'PRINTED' } }).select('authorId').lean();
  if (!book) throw fail('Kitap bulunamadı.', 'NOT_FOUND');
  if (user.role !== 'ADMIN' && String(book.authorId) !== String(user._id || user.id)) throw fail('Okur analizini yalnızca kitabın yazarı görebilir.', 'FORBIDDEN');
  return book;
}

export const insightChapters = bookId => Chapter.find({ bookId, isDeleted: false, isHidden: { $ne: true } }).sort({ createdAt: 1, _id: 1 });

const groupBy = (rows, key) => rows.reduce((groups, row) => {
  const id = String(row[key]);
  return groups.set(id, [...(groups.get(id) || []), row]);
}, new Map());
const median = values => {
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
// A number about fewer people than this could point at one of them, so it is left out rather than rounded.
const enough = count => count >= settings.insightsMinReaders;
const orNull = count => (enough(count) ? count : null);

/** Measured and estimated readers per chapter, without the author and closed accounts. */
async function readersOf(book) {
  const stats = await ChapterReaderStat.find({ bookId: book._id, userId: { $nin: [...await inactiveUserIds(), book.authorId] } }).select('userId chapterId seconds').lean();
  return { measured: stats.filter(stat => stat.seconds > 0), estimated: stats.filter(stat => !stat.seconds) };
}

/** What may be shown or summarised at all: chapters, and the book as a whole, with enough measured readers. */
export async function insightScope(book) {
  const { measured } = await readersOf(book), byChapter = groupBy(measured, 'chapterId');
  return { book: enough(new Set(measured.map(stat => String(stat.userId))).size), chapters: new Set([...byChapter].filter(([, stats]) => enough(stats.length)).map(([id]) => id)) };
}

async function completionsOf(book) {
  const rows = await ReadingProgress.aggregate([
    { $match: { bookId: book._id, userId: { $nin: [...await inactiveUserIds(), book.authorId] } } },
    { $project: { completedChapters: { $setUnion: [{ $ifNull: ['$completedChapters', []] }, []] } } },
    { $unwind: '$completedChapters' }, { $group: { _id: '$completedChapters', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map(({ _id, count }) => [String(_id), count]));
}

function timeOf(stats, words) {
  const seconds = stats.map(stat => stat.seconds), middle = median(seconds);
  return {
    averageSeconds: Math.round(seconds.reduce((sum, value) => sum + value, 0) / seconds.length), medianSeconds: Math.round(middle),
    secondsPerWord: words ? Number((middle / words).toFixed(3)) : null,
    skimmed: words > 0 && middle > 0 && words / (middle / 60) > settings.insightsSkimWordsPerMinute,
  };
}

const comparable = text => text.toLocaleLowerCase('tr-TR').replace(/[“”«»"]/gu, '"').replace(/[‘’]/gu, "'").replace(/\s+/gu, ' ').trim();

/** Comments and quotes per paragraph. What can no longer be placed, because the text changed, counts for the chapter only. */
function heatOf(chapter, comments, quotes) {
  const blocks = chapterBlocks(chapter.content), numbered = blocks.filter(block => block.paragraphIndex !== null);
  const heat = new Map();
  const add = (index, kind) => heat.set(index, { comments: 0, quotes: 0, ...heat.get(index), [kind]: (heat.get(index)?.[kind] || 0) + 1 });
  let text = '';
  const starts = blocks.map(block => { const at = text.length; text += `${comparable(block.text)} `; return at; });
  let unplaced = 0;
  for (const { paragraphIndex } of comments) if (numbered[paragraphIndex]) add(paragraphIndex, 'comments'); else unplaced++;
  for (const quote of quotes) {
    const wanted = comparable(quote.text), at = wanted ? text.indexOf(wanted) : -1;
    const block = at < 0 ? null : blocks[starts.findLastIndex(start => start <= at)];
    if (block && block.paragraphIndex !== null) add(block.paragraphIndex, 'quotes'); else unplaced++;
  }
  return {
    paragraphCount: numbered.length, commentCount: comments.length, quoteCount: quotes.length, unplacedCount: unplaced,
    paragraphs: [...heat].sort(([a], [b]) => a - b).map(([paragraphIndex, counts]) => ({ paragraphIndex, ...counts, excerpt: numbered[paragraphIndex].text.slice(0, 90) })),
  };
}

/** A stored summary without quotes whose comment is no longer open to everyone. */
function summaryOf(record, openComments) {
  if (!record || record.unreadable) return null;
  const open = new Set(openComments.map(comment => String(comment._id)));
  const { themes, praise, criticism, confusionPoints, sentiment, commentCount, readCount, generatedAt } = record;
  return { themes, praise, criticism, confusionPoints, sentiment, commentCount, readCount, generatedAt, representativeQuotes: record.representativeQuotes.filter(quote => open.has(String(quote.commentId))).map(quote => quote.text) };
}

/** Aggregates about the readers of one book. Never returns anything about a single reader. */
export async function bookReaderInsights(context, { bookId }) {
  const book = await ownBook(context.user, bookId);
  await entitlements.require(context, 'AUTHOR_CHAPTER_ANALYTICS');
  const [chapters, readers, completions, comments, bookComments, quotes, summaries] = await Promise.all([
    insightChapters(book._id).select('title content').lean(), readersOf(book), completionsOf(book),
    publicParagraphComments(book), publicBookComments(book), publicQuotes(book), ChapterInsightSummary.find({ bookId: book._id }).lean(),
  ]);
  const measured = groupBy(readers.measured, 'chapterId'), estimated = groupBy(readers.estimated, 'chapterId');
  const commentsOf = groupBy(comments, 'chapterId'), quotesOf = groupBy(quotes, 'chapterId'), summaryFor = new Map(summaries.map(item => [String(item.chapterId), item]));
  const bookReaders = new Set(readers.measured.map(stat => String(stat.userId))).size;
  let previous = null;
  const rows = chapters.map((chapter, index) => {
    const id = String(chapter._id), stats = measured.get(id) || [], words = chapterWordCount(chapter.content);
    const row = { chapterId: id, order: index + 1, title: chapter.title || '', wordCount: words, enoughData: enough(stats.length), estimatedReaders: orNull(estimated.get(id)?.length || 0) };
    if (!row.enoughData) { previous = null; return row; }
    const lossRate = previous ? Math.max(0, Number((1 - stats.length / previous).toFixed(4))) : null;
    previous = stats.length;
    const open = commentsOf.get(id) || [];
    return { ...row, readers: stats.length, completedReaders: orNull(completions.get(id) || 0), lossRate, ...timeOf(stats, words),
      activity: heatOf(chapter, open, quotesOf.get(id) || []), summary: summaryOf(summaryFor.get(id), open) };
  });
  return {
    minReaders: settings.insightsMinReaders, readers: orNull(bookReaders), summariesEnabled: aiFeatureEnabled('READER_INSIGHTS'), chapters: rows,
    summary: enough(bookReaders) ? summaryOf(summaryFor.get('null'), bookComments) : null, generatedAt: new Date(),
  };
}
