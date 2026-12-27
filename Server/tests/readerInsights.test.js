import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import AiJob from '../src/models/aiJob.js';
import AiUsage from '../src/models/aiUsage.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ChapterInsightSummary from '../src/models/chapterInsightSummary.js';
import ChapterReaderStat from '../src/models/chapterReaderStat.js';
import Comment from '../src/models/comment.js';
import ParagraphComment from '../src/models/paragraphComment.js';
import Quote from '../src/models/quote.js';
import ReadingProgress from '../src/models/readingProgress.js';
import User from '../src/models/user.js';
import { runDueAiJobs } from '../src/services/ai/jobs.js';
import { fakeCalls, setFakeResponse } from '../src/services/ai/providers/fake.js';
import { collectCommentSummaries } from '../src/services/insights/commentSummaries.js';
import { chapterBlocks } from '../src/utils/chapterParagraphs.js';
import Subscription from '../src/models/subscription.js';
import { onSale, subscription } from './subscriptionFixtures.js';

jest.setTimeout(60000);
let writer, admin, publisher, readers, book, chapters;

const QUERY = `query($id: ID!) { bookReaderInsights(bookId: $id) { minReaders readers summariesEnabled
  summary { ...S } chapters { chapterId order title wordCount enoughData readers estimatedReaders completedReaders lossRate averageSeconds medianSeconds secondsPerWord skimmed
    activity { paragraphCount commentCount quoteCount unplacedCount paragraphs { paragraphIndex excerpt comments quotes } } summary { ...S } } } }
  fragment S on ReaderCommentSummary { themes praise criticism confusionPoints { paragraphIndex note } sentiment { positive mixed negative } representativeQuotes commentCount readCount }`;
const run = async (user, id = book.id) => graphql({ schema, source: QUERY, variableValues: { id }, contextValue: { user: user && await User.findById(user.id) } });
const insights = async (user = writer) => { const result = await run(user); expect(result.errors).toBeUndefined(); return result.data.bookReaderInsights; };
const code = result => result.errors?.[0].extensions.code;
const read = (chapter, who, seconds = 60) => ChapterReaderStat.create(who.map(user => ({ userId: user.id, bookId: book.id, chapterId: chapter.id, seconds, estimated: !seconds })));
const say = (chapter, user, content, values = {}) => ParagraphComment.create({ bookId: book.id, chapterId: chapter.id, userId: user.id, paragraphIndex: 0, content, ...values });
const quote = (chapter, user, text, values = {}) => Quote.create({ bookId: book.id, chapterId: chapter.id, userId: user.id, text, normalizedText: text.toLowerCase(), ...values });
const sent = call => JSON.parse(call.content.replace(/^<veri>\n|\n<\/veri>$/gu, ''));
const answer = (values = {}) => ({ themes: ['Kurgu'], praise: [], criticism: [], confusionPoints: [], sentiment: { positive: 0.5, mixed: 0.3, negative: 0.2 }, representativeQuotes: [], ...values });
const summarise = async () => { await collectCommentSummaries(); await runDueAiJobs(); };
const nextDay = () => AiJob.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - 25 * 3600000) } });

beforeAll(connect);
afterAll(closeDatabase);
beforeEach(async () => {
  process.env.AI_READER_INSIGHTS_ENABLED = 'true';
  setFakeResponse(() => answer());
  const people = await User.create(['writer', 'admin', 'publisher', ...Array.from({ length: 12 }, (_, index) => `reader${index}`)].map(username => ({ username, fullName: username, email: `${username}@test.com`, password: 'hash', role: { admin: 'ADMIN', publisher: 'PUBLISHER' }[username] || 'USER' })));
  [writer, admin, publisher, ...readers] = people;
  await subscription(writer, 'AUTHOR');
  book = await Book.create({ title: 'Kitap', description: 'Roman', authorId: writer.id, status: 'WRITING', digitalStatus: 'PUBLISHED', imageUrl: 'https://example.com/a.jpg' });
  chapters = [];
  for (let index = 0; index < 10; index++) {
    chapters.push(await Chapter.create({ title: `Bölüm ${index + 1}`, bookId: book.id, authorId: writer.id, createdAt: new Date(2026, 0, index + 1), content: '<h2>Başlık</h2><p>Rüzgâr sabaha kadar esti &amp; durdu.</p><p>Kapı <strong>yavaşça</strong> açıldı.</p>' }));
  }
});
afterEach(async () => { delete process.env.AI_READER_INSIGHTS_ENABLED; await clearDatabase(); });

test('paragraphs are numbered like in the reader', () => {
  expect(chapterBlocks('<h1>Ad</h1><p>Bir &lt;3</p><blockquote><p>iç</p></blockquote><p><br></p><ul><li>a</li><li>b</li></ul><p>İki<br>satır</p>')).toEqual([
    { paragraphIndex: null, text: 'Ad' }, { paragraphIndex: 0, text: 'Bir <3' }, { paragraphIndex: null, text: 'iç' }, { paragraphIndex: 1, text: '' },
    { paragraphIndex: null, text: 'a b' }, { paragraphIndex: 2, text: 'İki satır' }]);
});

describe('reading', () => {
  test('the funnel of ten chapters matches the calculation by hand', async () => {
    const counts = [12, 12, 9, 9, 8, 6, 6, 5, 5, 5];
    for (const [index, count] of counts.entries()) await read(chapters[index], readers.slice(0, count));
    const { readers: total, chapters: rows } = await insights();
    expect(total).toBe(12);
    expect(rows.map(row => [row.order, row.readers])).toEqual(counts.map((count, index) => [index + 1, count]));
    expect(rows.map(row => row.lossRate)).toEqual([null, 0, 0.25, 0, 0.1111, 0.25, 0, 0.1667, 0, 0]);
  });

  test('time is averaged per reader and a chapter read too fast is flagged', async () => {
    for (const [index, seconds] of [10, 20, 30, 40, 400].entries()) await read(chapters[0], [readers[index]], seconds);
    await read(chapters[1], readers.slice(0, 5), 0.2);
    const [first, second] = (await insights()).chapters;
    expect(first).toMatchObject({ wordCount: 9, averageSeconds: 100, medianSeconds: 30, secondsPerWord: 3.333, skimmed: false });
    expect(second.skimmed).toBe(true);
  });

  test('the author, closed accounts, hidden and deleted chapters do not count', async () => {
    await read(chapters[0], [...readers.slice(0, 5), writer]);
    await User.updateOne({ _id: readers[4].id }, { isActive: false });
    await Chapter.updateOne({ _id: chapters[1].id }, { isHidden: true });
    await Chapter.updateOne({ _id: chapters[2].id }, { isDeleted: true });
    const { chapters: rows, readers: total } = await insights();
    expect(total).toBeNull();
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatchObject({ enoughData: false, readers: null });
  });

  test('ticked chapters and estimated readers stay apart from measured ones', async () => {
    await read(chapters[0], readers.slice(0, 5));
    await read(chapters[0], readers.slice(5, 11), 0);
    await ReadingProgress.create(readers.slice(0, 6).map(user => ({ userId: user.id, bookId: book.id, completedChapters: [chapters[0].id] })));
    expect((await insights()).chapters[0]).toMatchObject({ readers: 5, estimatedReaders: 6, completedReaders: 6 });
  });

  test('nothing about a chapter with four readers appears in the answer', async () => {
    await read(chapters[0], readers.slice(0, 5));
    await read(chapters[1], readers.slice(0, 4), 77);
    await ReadingProgress.create(readers.slice(0, 4).map(user => ({ userId: user.id, bookId: book.id, completedChapters: [chapters[0].id, chapters[1].id] })));
    for (const user of readers.slice(0, 6)) await say(chapters[1], user, 'Merhaba');
    await ChapterInsightSummary.create({ bookId: book.id, chapterId: chapters[1].id, contentHash: 'x', promptVersion: 'x', commentCount: 6, readCount: 6, themes: ['Gizli'], sentiment: { positive: 1, mixed: 0, negative: 0 }, generatedAt: new Date() });
    const [first, second, third] = (await insights()).chapters;
    // Four people ticked the first chapter: that number is left out too.
    expect(first).toMatchObject({ readers: 5, completedReaders: null });
    const { chapterId, order, title, wordCount, enoughData, ...numbers } = second;
    expect(enoughData).toBe(false);
    expect(Object.values(numbers).every(value => value === null)).toBe(true);
    expect(third.lossRate).toBeNull();
    await summarise();
    expect(fakeCalls).toHaveLength(0);
  });
});

test('only the author and administrators may ask', async () => {
  expect(code(await run(null))).toBe('UNAUTHENTICATED');
  expect(code(await run(readers[0]))).toBe('FORBIDDEN');
  expect(code(await run(publisher))).toBe('FORBIDDEN');
  expect(code(await run(writer, 'yok'))).toBe('NOT_FOUND');
  expect((await insights(admin)).minReaders).toBe(5);
});

describe('paragraph activity', () => {
  beforeEach(() => read(chapters[0], readers.slice(0, 5)));

  test('comments and quotes are placed on their paragraph', async () => {
    await say(chapters[0], readers[0], 'Güzel', { paragraphIndex: 1 });
    await say(chapters[0], readers[1], 'Eski', { paragraphIndex: 40 });
    await quote(chapters[0], readers[0], 'KAPI  yavaşça açıldı');
    await quote(chapters[0], readers[1], 'esti & durdu. Kapı');
    await quote(chapters[0], readers[2], 'artık metinde yok');
    await quote(chapters[0], readers[3], 'Başlık');
    await quote(chapters[0], readers[4], 'Kapı', { isRepost: true });
    expect((await insights()).chapters[0].activity).toEqual({ paragraphCount: 2, commentCount: 2, quoteCount: 4, unplacedCount: 3, paragraphs: [
      { paragraphIndex: 0, excerpt: 'Rüzgâr sabaha kadar esti & durdu.', comments: 0, quotes: 1 }, { paragraphIndex: 1, excerpt: 'Kapı yavaşça açıldı.', comments: 1, quotes: 1 }] });
  });

  test('private, held, deleted and the author\'s own texts are neither counted nor sent', async () => {
    for (const user of readers.slice(0, 5)) await say(chapters[0], user, 'Açık yorum');
    const hidden = { private: { visibility: 'PRIVATE' }, held: { moderationState: 'HELD' }, deleted: { isDeleted: true } };
    for (const [name, values] of Object.entries(hidden)) {
      await say(chapters[0], readers[0], `Saklı ${name}`, values);
      await quote(chapters[0], readers[0], 'Kapı', values);
      await Comment.create({ bookId: book.id, userId: readers[0].id, content: `Saklı ${name}`, ...(name === 'private' ? { isDeleted: true } : values) });
    }
    await say(chapters[0], writer, 'Saklı yazar');
    await Comment.create(readers.slice(0, 5).map(user => ({ bookId: book.id, userId: user.id, content: 'Kitap yorumu' })));
    expect((await insights()).chapters[0].activity).toMatchObject({ commentCount: 5, quoteCount: 0 });
    await summarise();
    expect(fakeCalls).toHaveLength(2);
    expect(fakeCalls.map(call => call.content).join()).not.toContain('Saklı');
  });
});

describe('comment summaries', () => {
  beforeEach(async () => {
    await read(chapters[0], readers.slice(0, 5));
    for (const [index, user] of readers.slice(0, 5).entries()) await say(chapters[0], user, `Kapı sahnesi çok iyiydi ${index}, yaz bana: 0532 123 45 67 @reader1`, { isSpoiler: index === 0 });
  });

  test('the analysis and its paid summaries need the author package', () => onSale(async () => {
    await Subscription.deleteMany({});
    expect(code(await run(writer))).toBe('ENTITLEMENT_REQUIRED');
    expect(code(await run(readers[0]))).toBe('FORBIDDEN');
    await summarise();
    expect(fakeCalls).toHaveLength(0);
    await subscription(writer, 'AUTHOR');
    expect((await insights()).readers).toBe(5);
    await collectCommentSummaries();
    expect(await AiJob.countDocuments()).toBe(1);
    // The package ends while the job waits.
    await Subscription.updateMany({}, { status: 'EXPIRED', open: false });
    await runDueAiJobs();
    expect(fakeCalls).toHaveLength(0);
  }));

  test('it is not free before packages are on sale either', async () => {
    await Subscription.deleteMany({});
    expect(code(await run(writer))).toBe('ENTITLEMENT_REQUIRED');
  });

  test('nothing is sent while the feature is off', async () => {
    delete process.env.AI_READER_INSIGHTS_ENABLED;
    await summarise();
    expect(fakeCalls).toHaveLength(0);
    expect(await insights()).toMatchObject({ summariesEnabled: false });
  });

  test('the summary holds only what the comments support, and the request names nobody', async () => {
    setFakeResponse(() => answer({ themes: Array(8).fill('Konu'), sentiment: { positive: 1, mixed: 0.5, negative: 0.5 }, confusionPoints: [{ paragraphIndex: 1, note: 'Kapıyı kim açtı' }, { paragraphIndex: 9, note: 'Belirsiz' }],
      representativeQuotes: [{ no: 1, text: 'kapı sahnesi çok iyiydi 0' }, { no: 2, text: 'uydurma söz' }, { no: 9, text: 'Kapı' }, { no: 3, text: Array(26).fill('a').join(' ') }] }));
    await summarise();
    const request = sent(fakeCalls[0]);
    expect(request).toMatchObject({ scope: 'CHAPTER', comments: [{ no: 1, paragraph: 0, spoiler: true }, {}, {}, {}, { spoiler: false }] });
    expect(fakeCalls[0].content).not.toMatch(/reader1|0532/u);
    for (const user of readers) expect(fakeCalls[0].content).not.toContain(user.id);
    expect((await insights()).chapters[0].summary).toEqual({ themes: Array(5).fill('Konu'), praise: [], criticism: [], confusionPoints: [{ paragraphIndex: 1, note: 'Kapıyı kim açtı' }, { paragraphIndex: null, note: 'Belirsiz' }],
      sentiment: { positive: 0.5, mixed: 0.25, negative: 0.25 }, representativeQuotes: ['kapı sahnesi çok iyiydi 0'], commentCount: 5, readCount: 5 });
    // The comment is taken down later: its words disappear at once.
    await ParagraphComment.updateOne({ userId: readers[0].id }, { moderationState: 'HELD' });
    expect((await insights()).chapters[0].summary.representativeQuotes).toEqual([]);
  });

  test('it runs again after five new comments, or after a week if something changed', async () => {
    await summarise(); await nextDay(); await summarise();
    expect(fakeCalls).toHaveLength(1);
    await say(chapters[0], readers[5], 'Altıncı'); await nextDay(); await summarise();
    expect(fakeCalls).toHaveLength(1);
    await ChapterInsightSummary.updateMany({}, { generatedAt: new Date(Date.now() - 8 * 24 * 3600000) });
    await nextDay(); await summarise();
    expect(fakeCalls).toHaveLength(2);
    for (const user of readers.slice(6, 11)) await say(chapters[0], user, 'Yeni yorum');
    await summarise();
    expect(fakeCalls).toHaveLength(2); // at most one run a day
    await nextDay(); await summarise();
    expect(fakeCalls).toHaveLength(3);
  });

  test('one run never costs more than its limit; the rest waits for the next day', async () => {
    for (const chapter of chapters.slice(1)) {
      await read(chapter, readers.slice(0, 5));
      await ParagraphComment.insertMany(Array.from({ length: 60 }, (_, index) => ({ bookId: book.id, chapterId: chapter.id, userId: readers[index % 12].id, paragraphIndex: 0, content: `${index} ${'uzun yorum '.repeat(100)}` })));
    }
    // Every answer is as expensive as it can be and never fits the schema.
    setFakeResponse(() => ({ text: '{}', finished: true, inputTokens: 17000, outputTokens: 3000 }));
    await summarise();
    const [{ usd }] = await AiUsage.aggregate([{ $group: { _id: null, usd: { $sum: '$costUsd' } } }]);
    expect(usd).toBeLessThanOrEqual(0.02);
    const first = await ChapterInsightSummary.find().lean();
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThan(10);
    expect(first.every(item => item.unreadable && item.readCount <= item.commentCount)).toBe(true);
    expect(first.some(item => item.readCount < item.commentCount)).toBe(true);
    expect((await insights()).chapters[0].summary).toBeNull();
    setFakeResponse(() => answer());
    await nextDay(); await summarise();
    expect(await ChapterInsightSummary.countDocuments()).toBe(10);
  });
});
