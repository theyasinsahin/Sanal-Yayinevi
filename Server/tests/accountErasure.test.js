import { jest } from '@jest/globals';
import { connect, clearDatabase, closeDatabase } from './db.js';

jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail: jest.fn() }, contactRecipient: () => 'test@example.test' }));
const { default: User } = await import('../src/models/user.js');
const { default: Book } = await import('../src/models/book.js');
const { default: Chapter } = await import('../src/models/chapter.js');
const { default: ReadingProgress } = await import('../src/models/readingProgress.js');
const { default: ChapterReaderStat } = await import('../src/models/chapterReaderStat.js');
const { default: SharedHighlight } = await import('../src/models/sharedHighlight.js');
const { default: HighlightMute } = await import('../src/models/highlightMute.js');
const { default: UserBlock } = await import('../src/models/userBlock.js');
const { default: AuthorSubscription } = await import('../src/models/authorSubscription.js');
const users = await import('../src/services/userService.js');

jest.setTimeout(30000);
let leaving, friend, other, book, chapter;
beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => {
  const make = username => User.create({ username, fullName: username, email: `${username}@example.test`, password: 'hash' });
  [leaving, friend, other] = await Promise.all(['ayrilan', 'arkadas', 'diger'].map(make));
  book = await Book.create({ title: 'Kitap', authorId: other.id, status: 'WRITING' });
  chapter = await Chapter.create({ title: 'Bölüm', bookId: book.id, authorId: other.id, content: '<p>Gece uzundu.</p>' });
});
const anchor = { paragraphIndex: 0, start: 5, end: 11, text: 'uzundu', prefix: 'Gece ', suffix: '.', chapterRevision: 1 };
const line = (ownerId, recipients, extra = {}) => SharedHighlight.create({ chapterId: chapter.id, bookId: book.id, ownerId, anchor, recipients, ...extra });

test('deleting an account erases the records that only exist because of that person', async () => {
  await ReadingProgress.create([{ userId: leaving.id, bookId: book.id }, { userId: friend.id, bookId: book.id }]);
  await ChapterReaderStat.create([leaving, friend].map(user => ({ userId: user.id, bookId: book.id, chapterId: chapter.id, seconds: 30 })));
  await line(leaving.id, [friend.id]);
  await HighlightMute.create([{ userId: leaving.id, mutedUserId: friend.id }, { userId: friend.id, mutedUserId: leaving.id }, { userId: friend.id, mutedUserId: other.id }]);
  await UserBlock.create([{ blockerId: leaving.id, blockedId: friend.id }, { blockerId: friend.id, blockedId: leaving.id }, { blockerId: friend.id, blockedId: other.id }]);

  await users.deleteAccountCompletely(leaving.id);

  expect(await ReadingProgress.find().lean()).toEqual([expect.objectContaining({ userId: friend._id })]);
  expect(await ChapterReaderStat.find().lean()).toEqual([expect.objectContaining({ userId: friend._id })]);
  expect(await SharedHighlight.countDocuments()).toBe(0);
  expect(await HighlightMute.find().lean()).toEqual([expect.objectContaining({ userId: friend._id, mutedUserId: other._id })]);
  expect(await UserBlock.find().lean()).toEqual([expect.objectContaining({ blockerId: friend._id, blockedId: other._id })]);
  expect((await User.findById(leaving.id)).isDeleted).toBe(true);
});

test('lines other people shared keep their other recipients and lose only the deleted person', async () => {
  const mixed = await line(friend.id, [leaving.id, other.id], { hiddenBy: [leaving.id] });
  const onlyLeaving = await line(friend.id, [leaving.id]);

  await users.deleteAccountCompletely(leaving.id);

  const kept = await SharedHighlight.findById(mixed.id).lean();
  expect(kept.recipients.map(String)).toEqual([String(other._id)]);
  expect(kept.hiddenBy).toEqual([]);
  expect(await SharedHighlight.findById(onlyLeaving.id)).toBeNull();
});

test('erasure can safely run again and touches nobody else', async () => {
  await ReadingProgress.create({ userId: friend.id, bookId: book.id });
  const kept = await line(friend.id, [other.id]);
  await users.deleteAccountCompletely(leaving.id);
  await users.eraseLinkedRecords(leaving._id);
  expect(await ReadingProgress.countDocuments()).toBe(1);
  expect((await SharedHighlight.findById(kept.id).lean()).recipients.map(String)).toEqual([String(other._id)]);
});

test('deleting an account removes the bell subscriptions it made and the ones pointed at it', async () => {
  await AuthorSubscription.create([
    { subscriberId: leaving.id, authorId: other.id },
    { subscriberId: friend.id, authorId: leaving.id },
    { subscriberId: friend.id, authorId: other.id },
  ]);
  await users.deleteAccountCompletely(leaving.id);
  expect(await AuthorSubscription.find().lean()).toEqual([expect.objectContaining({ subscriberId: friend._id, authorId: other._id })]);
});
