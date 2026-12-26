import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { DAY, member, onSale, subscription } from './subscriptionFixtures.js';
import AuthorSubscription from '../src/models/authorSubscription.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Comment from '../src/models/comment.js';
import Notification from '../src/models/notification.js';
import Subscription from '../src/models/subscription.js';
import User from '../src/models/user.js';
import { publishDueChapters } from '../src/services/chapterScheduleService.js';
import { runDueJobs } from '../src/services/scheduler.js';
import '../src/services/authorJobs.js';

let author, reader, follower, ringer, admin, book, open;
const now = () => new Date();
const inDays = days => new Date(Date.now() + days * DAY);
const later = days => ({ now: inDays(days) });
beforeAll(async () => { process.env.SUBSCRIPTIONS_ENABLED = 'true'; await connect(); });
afterAll(async () => { delete process.env.SUBSCRIPTIONS_ENABLED; await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => {
  [author, reader, follower, ringer, admin] = await Promise.all([member(), member(), member(), member(), member({ role: 'ADMIN' })]);
  await subscription(author, 'AUTHOR');
  book = await Book.create({ title: 'Roman', description: 'Açıklama', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED' });
  open = await Chapter.create({ title: 'Açık bölüm', bookId: book._id, authorId: author._id, content: '<p>Gece uzundu.</p>', pageCount: 2 });
  await User.updateOne({ _id: follower._id }, { followedBooks: [book._id] });
  await AuthorSubscription.create({ subscriberId: ringer._id, authorId: author._id, events: { newChapter: 'ALL' } });
});
const run = async (source, user, variableValues) => graphql({ schema, source, variableValues, contextValue: { user: user && await User.findById(user.id), Book, Chapter, Comment } });
const code = result => result.errors?.[0].extensions.code;
const add = async (content = '<p>Saklı satırlar.</p>') => {
  const result = await run('mutation($id: ID!, $content: String!) { createChapter(bookId: $id, title: "Gizli başlık", content: $content, pageCount: 7, isHidden: true) { id } }', author, { id: book.id, content });
  expect(result.errors).toBeUndefined();
  return result.data.createChapter.id;
};
const plan = (id, publishAt = inDays(1), user = author) => run('mutation($id: ID!, $at: DateTime!) { scheduleChapter(chapterId: $id, publishAt: $at) { id isHidden scheduleState publishAt } }', user, { id, at: publishAt.toISOString() });
const planned = async (...args) => { const id = await add(...args), result = await plan(id); expect(result.errors).toBeUndefined(); return id; };
const notices = async (type, user) => (await Notification.find({ type, ...(user && { userId: user._id }) })).map(item => item.message);
const settle = () => new Promise(resolve => setTimeout(resolve, 100));

const EVERYWHERE = `query($b: ID!, $c: ID!, $a: ID!, $url: String!, $part: String!) {
  book: getBookById(id: $b) { pageCount chapters { id title } } one: getChapterById(id: $c) { id title accessStatus } list: getChaptersByBookId(bookId: $b) { id title } author: getChaptersByAuthorId(authorId: $a) { id title }
  all: getAllChapters { id title } reading: getReadingChapter(bookId: $b, chapterId: $c) { id title } route: resolvePublicRoute(type: BOOK, reference: $url, chapter: $part, legacy: true) { chapterId path } }`;
const everywhere = (id, user) => run(EVERYWHERE, user, { b: book.id, c: id, a: author.id, url: book.id, part: id });

test('a waiting chapter cannot be noticed by readers in any way', async () => {
  const id = await planned();
  await settle();
  for (const viewer of [null, reader, follower]) {
    const result = await everywhere(id, viewer);
    expect(result.errors).toBeUndefined();
    expect(JSON.stringify(result.data)).not.toMatch(new RegExp(`Gizli başlık|${id}`, 'u'));
    expect(result.data.book).toMatchObject({ pageCount: 2, chapters: [{ title: 'Açık bölüm' }] });
    expect(result.data.route).toBeNull();
  }
  expect(await Notification.countDocuments({ type: { $in: ['NEW_CHAPTER', 'AUTHOR_NEW_CHAPTER'] } })).toBe(0);
  // Reading everything that is there finishes the book; an unfinishable book would give the chapter away.
  const progress = await run('mutation($b: ID!, $c: ID!) { saveReadingProgress(bookId: $b, chapterId: $c, completedChapterIds: [$c]) { isCompleted } }', reader, { b: book.id, c: open.id });
  expect(progress.data.saveReadingProgress.isCompleted).toBe(true);
  for (const [query, field] of [[`mutation { startReadingSession(bookId: "${book.id}", chapterId: "${id}") { sessionId } }`], [`{ getSocialShare(type: CHAPTER, id: "${id}") { title } }`], [`{ getParagraphComments(chapterId: "${id}", paragraphIndex: 0) { id } }`, 'getParagraphComments']]) {
    const result = await run(query, reader);
    if (field) expect(result.data[field]).toEqual([]); else expect(result.errors).toBeDefined();
  }
  for (const viewer of [author, admin]) expect((await everywhere(id, viewer)).data).toMatchObject({ one: { title: 'Gizli başlık' }, route: { chapterId: id } });
});

test('it opens at its time, once, and people hear about it then', async () => {
  const id = await planned();
  expect(await publishDueChapters({ now: now() })).toBe(0);
  const opened = await Promise.all([publishDueChapters(later(1.01)), publishDueChapters(later(1.01)), publishDueChapters(later(1.01))]);
  expect(opened.reduce((sum, count) => sum + count)).toBe(1);
  expect(await publishDueChapters(later(3))).toBe(0);
  expect(await notices('NEW_CHAPTER')).toEqual(['"Gizli başlık" bölümü eklendi.']);
  expect(await notices('AUTHOR_NEW_CHAPTER')).toEqual(['"Gizli başlık" bölümü eklendi.']);
  expect(await notices('NEW_CHAPTER', follower)).toHaveLength(1);
  const result = await run('query($c: ID!, $b: ID!) { getChapterById(id: $c) { content isHidden scheduleState publishAt } getBookById(id: $b) { pageCount } }', reader, { c: id, b: book.id });
  expect(result.data).toMatchObject({ getChapterById: { isHidden: false, scheduleState: null, publishAt: null }, getBookById: { pageCount: 9 } });
  expect(result.data.getChapterById.content).toContain('Saklı satırlar');
});

test('the scheduler runs it every minute without keeping a record of each run', async () => {
  await planned();
  await Chapter.updateMany({ scheduleState: 'SCHEDULED' }, { publishAt: new Date(Date.now() - 1000) });
  expect(await runDueJobs({ only: ['scheduled-chapters'] })).toEqual(['scheduled-chapters']);
  expect(await notices('NEW_CHAPTER')).toHaveLength(1);
});

test('scheduling needs the package; cancelling and what is already planned do not', async () => {
  const id = await planned(), second = await add();
  await Subscription.updateMany({}, { status: 'EXPIRED', open: false });
  expect(code(await plan(second))).toBe('ENTITLEMENT_REQUIRED');
  expect(code(await plan(id, inDays(5)))).toBe('ENTITLEMENT_REQUIRED');
  expect(await publishDueChapters(later(2))).toBe(1);
  await Chapter.updateOne({ _id: second }, { scheduleState: 'SCHEDULED', publishAt: inDays(1) });
  const cancelled = await run('mutation($id: ID!) { cancelChapterSchedule(chapterId: $id) { isHidden scheduleState publishAt } }', author, { id: second });
  expect(cancelled.data.cancelChapterSchedule).toEqual({ isHidden: true, scheduleState: null, publishAt: null });
  expect(await publishDueChapters(later(2))).toBe(0);
});

test('strangers get the same answer as for a chapter that does not exist', async () => {
  const id = await planned();
  await subscription(reader, 'AUTHOR');
  const missing = await plan('0123456789abcdef01234567', inDays(1), reader), foreign = await plan(id, inDays(1), reader);
  expect(foreign.errors[0].message).toBe(missing.errors[0].message);
  expect(code(foreign)).toBe('NOT_FOUND');
  expect(code(await run('mutation($id: ID!) { cancelChapterSchedule(chapterId: $id) { id } }', reader, { id }))).toBe('NOT_FOUND');
});

test('impossible times, open chapters and drafts are refused', async () => {
  const id = await add();
  expect(code(await plan(id, new Date(Date.now() - 1000)))).toBe('BAD_USER_INPUT');
  expect(code(await plan(id, inDays(400)))).toBe('BAD_USER_INPUT');
  expect(code(await plan(open.id))).toBe('CONFLICT');
  await Book.updateOne({ _id: book._id }, { digitalStatus: 'DRAFT', status: 'DRAFT' });
  expect(code(await plan(id))).toBe('CONFLICT');
});

test('moved to another time, only the new time counts', async () => {
  const id = await planned();
  expect((await plan(id, inDays(5))).errors).toBeUndefined();
  expect(await publishDueChapters(later(2))).toBe(0);
  expect(await publishDueChapters(later(6))).toBe(1);
});

test('opening it by hand ends the schedule and tells people once', async () => {
  const id = await planned();
  const show = isHidden => run('mutation($id: ID!, $hidden: Boolean!) { updateChapter(chapterId: $id, isHidden: $hidden) { isHidden scheduleState } }', author, { id, hidden: isHidden });
  expect((await show(false)).data.updateChapter).toEqual({ isHidden: false, scheduleState: null });
  await show(true); await show(false);
  expect(await publishDueChapters(later(2))).toBe(0);
  expect(await notices('NEW_CHAPTER')).toHaveLength(1);
});

test('the text is checked when it opens, and the author is told why it did not', async () => {
  const id = await planned();
  await Chapter.updateOne({ _id: id }, { content: '<p></p>' });
  expect(await publishDueChapters(later(2))).toBe(0);
  expect(await Chapter.findById(id)).toMatchObject({ isHidden: true, scheduleState: 'BLOCKED' });
  expect((await notices('MODERATION', author))[0]).toContain('bölümde metin yok');
  expect(await notices('NEW_CHAPTER')).toEqual([]);
  expect(JSON.stringify((await everywhere(id, reader)).data)).not.toContain('Gizli başlık');
  // The next round does not write to the author again; a new time is a new attempt.
  await publishDueChapters(later(2));
  expect(await notices('MODERATION', author)).toHaveLength(1);
  await Chapter.updateOne({ _id: id }, { content: '<p>Bir <strong>satır</strong>.</p>' });
  expect((await plan(id)).data.scheduleChapter.scheduleState).toBe('SCHEDULED');
  expect(await publishDueChapters(later(2))).toBe(1);
});

test('a book taken back to draft keeps its chapter waiting; deleted chapters and closed accounts stay closed', async () => {
  const id = await planned();
  await User.updateOne({ _id: author._id }, { isActive: false });
  expect(await publishDueChapters(later(2))).toBe(0);
  await User.updateOne({ _id: author._id }, { isActive: true });
  await Book.updateOne({ _id: book._id }, { digitalStatus: 'DRAFT', status: 'DRAFT' });
  expect(await publishDueChapters(later(2))).toBe(0);
  expect((await Chapter.findById(id)).scheduleState).toBe('BLOCKED');
  await Book.updateOne({ _id: book._id }, { digitalStatus: 'PUBLISHED', status: 'WRITING' });
  const second = await planned();
  await run('mutation($id: ID!) { deleteChapter(id: $id) { code } }', author, { id: second });
  expect(await publishDueChapters(later(2))).toBe(0);
});
