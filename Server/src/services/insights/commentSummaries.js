import AiJob from '../../models/aiJob.js';
import AiUsage from '../../models/aiUsage.js';
import Book from '../../models/book.js';
import ChapterInsightSummary from '../../models/chapterInsightSummary.js';
import Comment from '../../models/comment.js';
import ParagraphComment from '../../models/paragraphComment.js';
import { aiModels, settings } from '../../config/aiAndModeration.js';
import { costUsd } from '../../config/aiPricing.js';
import { chapterBlocks } from '../../utils/chapterParagraphs.js';
import { AiError } from '../ai/errors.js';
import { defineAiJob, enqueueAiJob } from '../ai/jobs.js';
import { estimateTokens, hashInput } from '../ai/llmClient.js';
import { commentSummaryPrompt as prompt } from '../ai/prompts/readerInsights.js';
import { maskText } from '../ai/privacy.js';
import * as entitlements from '../entitlementService.js';
import { insightChapters, insightScope } from '../readerInsightsService.js';
import { publicBookComments, publicParagraphComments } from './readerActivity.js';

const HOUR = 60 * 60 * 1000, WEEK = 7 * 24 * HOUR;
const COMMENT_CHARS = 1500;
const MOST_TOKENS = 15000, FEWEST_TOKENS = 500;
const PROMPT_TOKENS = estimateTokens(prompt.system + JSON.stringify(prompt.sentSchema)) + 100;
const createdAt = comment => comment.createdAt || comment.date;

/** The chapters of a book, and the book itself, whose comments changed enough to be summarised again. */
async function dueSummaries(book, now = Date.now()) {
  const scope = await insightScope(book);
  const [chapters, paragraphComments, bookComments, stored] = await Promise.all([
    insightChapters(book._id).select('content').lean(), publicParagraphComments(book), publicBookComments(book), ChapterInsightSummary.find({ bookId: book._id }).lean(),
  ]);
  const earlier = new Map(stored.map(item => [String(item.chapterId), item]));
  const targets = [
    ...chapters.filter(chapter => scope.chapters.has(String(chapter._id))).map(chapter => ({ chapterId: chapter._id, content: chapter.content, comments: paragraphComments.filter(comment => String(comment.chapterId) === String(chapter._id)) })),
    ...(scope.book ? [{ chapterId: null, comments: bookComments }] : []),
  ];
  return targets.map(target => ({ ...target, contentHash: hashInput([prompt.version, ...target.comments.map(comment => [String(comment._id), comment.content, Boolean(comment.isSpoiler)])]) }))
    .filter(({ chapterId, comments, contentHash }) => {
      const before = earlier.get(String(chapterId)), least = settings.insightsNewComments;
      if (comments.length < least || before?.contentHash === contentHash) return false;
      return !before || now - before.generatedAt >= WEEK || comments.filter(comment => createdAt(comment) > before.generatedAt).length >= least;
    });
}
const inputHash = due => hashInput(due.map(target => target.contentHash));

/** Evenly spread over the discussion, so a long one is read from its beginning to its end. */
function sample(comments, tokens) {
  const texts = comments.map(comment => ({ id: comment._id, paragraph: comment.paragraphIndex ?? null, spoiler: Boolean(comment.isSpoiler), text: maskText(comment.content || '').slice(0, COMMENT_CHARS) })).filter(item => item.text.trim());
  const size = item => estimateTokens(item.text) + 30;
  const total = texts.reduce((sum, item) => sum + size(item), 0);
  if (total <= tokens) return texts;
  const step = total / tokens;
  let used = 0;
  return texts.filter((item, index) => {
    if (Math.floor(index / step) === Math.floor((index - 1) / step) || used + size(item) > tokens) return false;
    used += size(item);
    return true;
  });
}

const sameText = text => text.toLocaleLowerCase('tr-TR').replace(/\s+/gu, ' ').trim();
/** Only what the comments really say: quotes are looked up in their comment, paragraphs in the chapter. */
function readSummary(answer, read, paragraphCount) {
  const quotes = [];
  for (const { no, text } of answer.representativeQuotes) {
    const comment = read[no - 1], quote = text.trim();
    if (quotes.length < 3 && comment && quote && quote.split(/\s+/u).length <= 25 && sameText(comment.text).includes(sameText(quote))) quotes.push({ commentId: comment.id, text: quote });
  }
  const { positive, mixed, negative } = answer.sentiment, total = positive + mixed + negative;
  const share = value => (total ? Number((value / total).toFixed(2)) : 0);
  return {
    themes: answer.themes.slice(0, 5), praise: answer.praise.slice(0, 5), criticism: answer.criticism.slice(0, 5), representativeQuotes: quotes,
    confusionPoints: answer.confusionPoints.map(({ paragraphIndex, note }) => ({ paragraphIndex: paragraphIndex !== null && paragraphIndex < paragraphCount ? paragraphIndex : null, note })),
    sentiment: { positive: share(positive), mixed: share(mixed), negative: share(negative) },
  };
}

/** How many tokens of comments the next request may read, if even its second try must fit into what is left. */
function affordableTokens(spent) {
  const model = aiModels()[prompt.model], request = (settings.insightsRunUsd - spent) / 2;
  const fits = tokens => costUsd(model, PROMPT_TOKENS + tokens, prompt.maxTokens) <= request;
  let tokens = MOST_TOKENS;
  while (tokens >= FEWEST_TOKENS && !fits(tokens)) tokens = Math.floor(tokens * 0.8);
  return tokens >= FEWEST_TOKENS ? tokens : 0;
}

async function run(job, ask) {
  const book = await Book.findOne({ _id: job.targetId, isDeleted: false }).select('authorId').lean();
  // The package may have ended while the job waited. Summaries cost money and only its owner could read them.
  if (!book || !await entitlements.has(book.authorId, 'AUTHOR_CHAPTER_ANALYTICS')) return;
  let done = 0;
  for (const { chapterId, content, comments, contentHash } of await dueSummaries(book)) {
    const [usage] = await AiUsage.aggregate([{ $match: { jobId: job._id } }, { $group: { _id: null, usd: { $sum: '$costUsd' } } }]);
    const tokens = affordableTokens(usage?.usd || 0);
    if (!tokens) {
      if (!done) throw new AiError('RUN_LIMIT');
      return; // The rest is still due and gets a run of its own later.
    }
    const read = sample(comments, tokens);
    let result;
    try {
      const answer = await ask({ prompt, data: { scope: chapterId ? 'CHAPTER' : 'BOOK', comments: read.map(({ paragraph, spoiler, text }, index) => ({ no: index + 1, ...(chapterId && { paragraph }), spoiler, text })) } });
      result = { unreadable: false, ...readSummary(answer, read, chapterId ? chapterBlocks(content).filter(block => block.paragraphIndex !== null).length : 0) };
    } catch (error) {
      if (!(error instanceof AiError) || !['REFUSED', 'INVALID_ANSWER', 'ANSWER_LOST'].includes(error.code)) throw error;
      result = { unreadable: true };
    }
    const values = { ...result, contentHash, promptVersion: prompt.version, commentCount: comments.length, readCount: read.length, generatedAt: new Date() };
    await ChapterInsightSummary.updateOne({ bookId: book._id, chapterId }, { $set: values }, { upsert: true });
    done++;
  }
}

/** Queues one job for each book with something new to summarise, at most one a day. */
export async function collectCommentSummaries() {
  await ChapterInsightSummary.init();
  const enough = [{ $match: { isDeleted: { $ne: true } } }, { $group: { _id: '$bookId', count: { $sum: 1 } } }, { $match: { count: { $gte: settings.insightsNewComments } } }];
  const ids = [...await ParagraphComment.aggregate(enough), ...await Comment.aggregate(enough)].map(row => row._id);
  const recent = await AiJob.distinct('targetId', { type: 'SUMMARIZE_COMMENTS', createdAt: { $gt: new Date(Date.now() - 24 * HOUR) } });
  for (const book of await Book.find({ _id: { $in: ids, $nin: recent }, isDeleted: false, kind: { $ne: 'PRINTED' } }).select('authorId').lean()) {
    if (!await entitlements.has(book.authorId, 'AUTHOR_CHAPTER_ANALYTICS')) continue;
    const due = await dueSummaries(book);
    if (due.length) await enqueueAiJob({ type: 'SUMMARIZE_COMMENTS', targetType: 'BOOK', targetId: book._id, inputHash: inputHash(due) });
  }
}

let nextCollect = 0;
async function collect() {
  // Looks through all comments, so not on every round of the queue.
  if (Date.now() < nextCollect) return;
  nextCollect = Date.now() + HOUR;
  await collectCommentSummaries();
}

defineAiJob('SUMMARIZE_COMMENTS', { feature: 'READER_INSIGHTS', run, collect });
