import { connect, clearDatabase, closeDatabase } from './db.js';
import { adult, code, finishedBook, interested, ok, openPublishing, run } from './publishingFixtures.js';
import Notification from '../src/models/notification.js';
import PointEvent from '../src/models/pointEvent.js';
import PrintInterest from '../src/models/printInterest.js';
import User from '../src/models/user.js';
import { eraseLinkedRecords } from '../src/services/userService.js';

let restore, author, reader;
beforeAll(async () => { restore = openPublishing(); await connect(); await Promise.all([PrintInterest.init(), Notification.init()]); }, 60000);
afterAll(async () => { restore(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => { [author, reader] = [await adult(), await adult()]; });

const set = (user, book, interestedNow = true) => run('mutation($id: ID!, $on: Boolean!) { setPrintInterest(bookId: $id, interested: $on) { id printInterest { count mine } } }', user, { id: book.id, on: interestedNow });
const seen = async (user, book) => (await ok(run('query($id: ID!) { getBookById(id: $id) { printInterest { count mine } } }', user, { id: book.id }))).getBookById.printInterest;
const milestones = async () => (await Notification.find({ type: 'PRINT_INTEREST' }).sort({ createdAt: 1 })).map(item => item.meta.milestone);

test('one record per account, and it can be taken back', async () => {
  const { book } = await finishedBook(author);
  expect((await ok(set(reader, book))).setPrintInterest.printInterest).toEqual({ count: 1, mine: true });
  await Promise.all([set(reader, book), set(reader, book)]);
  expect(await PrintInterest.countDocuments()).toBe(1);
  expect(await seen(null, book)).toEqual({ count: 1, mine: false });
  expect((await ok(set(reader, book, false))).setPrintInterest.printInterest).toEqual({ count: 0, mine: false });
  expect(await PrintInterest.countDocuments()).toBe(0);
});

test('no package is needed, and no points or badges are given', async () => {
  const { book } = await finishedBook(author);
  await ok(set(reader, book));
  expect(await PointEvent.countDocuments()).toBe(0);
  expect(await Notification.countDocuments()).toBe(0);
});

test('only finished, published digital books of open accounts take part', async () => {
  for (const extra of [{ writingStatus: 'WRITING', status: 'WRITING' }, { digitalStatus: 'DRAFT', status: 'DRAFT' }]) {
    const { book } = await finishedBook(author, extra);
    expect(code(await set(reader, book))).toBe('CONFLICT');
    expect(await seen(author, book)).toBeNull();
  }
  const { book } = await finishedBook(author);
  await User.updateOne({ _id: author._id }, { isActive: false });
  expect((await set(reader, book)).errors).toBeDefined();
  expect(await PrintInterest.countDocuments()).toBe(0);
});

test('visitors, unverified accounts and the author are refused', async () => {
  const { book } = await finishedBook(author), unverified = await adult({ isVerified: false });
  expect(code(await set(null, book))).toBe('UNAUTHENTICATED');
  expect(code(await set(unverified, book))).toBe('EMAIL_NOT_VERIFIED');
  expect(code(await set(author, book))).toBe('FORBIDDEN');
});

test('old records of unverified, closed and own accounts do not count', async () => {
  const { book } = await finishedBook(author);
  await interested(book, 3); await interested(book, 1, { isVerified: false }); await interested(book, 1, { isActive: false }); await interested(book, 1, { isDeleted: true });
  await PrintInterest.create({ bookId: book._id, userId: author._id });
  expect((await seen(null, book)).count).toBe(3);
});

test('the author hears about 50, 100 and 200 once each', async () => {
  const { book } = await finishedBook(author);
  await interested(book, 48);
  await ok(set(reader, book)); expect(await milestones()).toEqual([]);
  const second = await adult(); await ok(set(second, book)); expect(await milestones()).toEqual([50]);
  await ok(set(second, book, false)); await ok(set(second, book)); expect(await milestones()).toEqual([50]);
  const many = await interested(book, 60); await ok(set(await adult(), book)); expect(await milestones()).toEqual([50, 100]);
  // Falling below 100 and coming back past 50 is no news.
  await PrintInterest.deleteMany({ userId: { $in: many.map(user => user._id) } });
  await ok(set(await adult(), book)); expect(await milestones()).toEqual([50, 100]);
  await interested(book, 160); await ok(set(await adult(), book)); expect(await milestones()).toEqual([50, 100, 200]);
  expect((await Notification.findOne({ 'meta.milestone': 200 })).message).toContain('satış değildir');
});

test('the flag hides the number and refuses new records', async () => {
  const { book } = await finishedBook(author);
  process.env.PRINT_INTEREST_ENABLED = 'false';
  try { expect(code(await set(reader, book))).toBe('FEATURE_DISABLED'); expect(await seen(reader, book)).toBeNull(); } finally { process.env.PRINT_INTEREST_ENABLED = 'true'; }
});

test('records go with the account', async () => {
  const { book } = await finishedBook(author);
  await ok(set(reader, book)); await eraseLinkedRecords(reader._id);
  expect(await PrintInterest.countDocuments()).toBe(0);
});
