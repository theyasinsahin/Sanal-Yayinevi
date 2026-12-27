import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { DAY, member, onSale, subscription } from './subscriptionFixtures.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Subscription from '../src/models/subscription.js';
import User from '../src/models/user.js';

let reader, author, book, first;
beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => {
  [reader, author] = [await member(), await member({ fullName: 'Selin Yazar' })]; await subscription(reader, 'READER'); await subscription(author, 'READER');
  book = await Book.create({ title: 'Fener', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED' });
  const make = (title, extra = {}) => Chapter.create({ title, bookId: book._id, authorId: author._id, content: `<p>${title}</p>`, ...extra });
  first = await make('Bir'); await make('İki'); await make('Gizli', { isHidden: true }); await make('Planlı', { isHidden: true, scheduleState: 'SCHEDULED', publishAt: new Date(Date.now() + DAY) }); await make('Silinmiş', { isDeleted: true });
});
const run = (source, user = reader) => graphql({ schema, source, contextValue: { user, User } });
const load = (id = book.id, user) => run(`{ offlineBook(bookId: "${id}") { bookId title authorName version expiresAt chapters { id title content } } }`, user);
const check = (ids = [book.id], user) => run(`{ offlineCheckIn(bookIds: ${JSON.stringify(ids)}) { expiresAt books { bookId version } } }`, user);

test.each([['a reader', () => reader], ['the author', () => author]])('%s gets the published chapters only, for 30 days', async (_, who) => {
  const { data, errors } = await load(book.id, who());
  expect(errors).toBeUndefined();
  expect(data.offlineBook).toMatchObject({ title: 'Fener', authorName: 'Selin Yazar', chapters: [{ title: 'Bir', content: '<p>Bir</p>' }, { title: 'İki' }] });
  expect(data.offlineBook.chapters).toHaveLength(2);
  expect(Math.round((new Date(data.offlineBook.expiresAt) - Date.now()) / DAY)).toBe(30);
});

test('the check-in names what may stay and tells when the text changed', async () => {
  const { version } = (await load()).data.offlineBook;
  expect((await check()).data.offlineCheckIn.books).toEqual([{ bookId: book.id, version }]);
  await Chapter.updateOne({ _id: first._id }, { content: '<p>Yeni</p>' });
  expect((await check()).data.offlineCheckIn.books[0].version).not.toBe(version);
  await Book.updateOne({ _id: book._id }, { digitalStatus: 'DRAFT', status: 'DRAFT' });
  expect((await check([book.id, '000000000000000000000000'])).data.offlineCheckIn.books).toEqual([]);
  expect((await load()).errors[0].extensions.code).toBe('NOT_FOUND');
  expect((await check(Array.from({ length: 11 }, () => book.id))).errors[0].message).toContain('En fazla 10');
});

test('a deactivated author and an ended package close it', () => onSale(async () => {
  await User.updateOne({ _id: author._id }, { isActive: false });
  expect((await check()).data.offlineCheckIn.books).toEqual([]);
  await Subscription.updateMany({}, { status: 'EXPIRED', open: false });
  for (const result of [await check(), await load()]) expect(result.errors[0].extensions).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'READER_OFFLINE' });
  expect((await run(`{ offlineBook(bookId: "${book.id}") { title } }`, null)).errors[0].extensions.code).toBe('UNAUTHENTICATED');
}));

test('the look of the reader is saved with the package, kept without it and shown to nobody else', () => onSale(async () => {
  const save = user => run('mutation { updateReaderAppearance(appearance: { background: SEPIA, font: COURIER, spacing: WIDE, width: NARROW }) { readerAppearance { background font spacing width } } }', user);
  const look = { background: 'SEPIA', font: 'COURIER', spacing: 'WIDE', width: 'NARROW' };
  expect((await save()).data.updateReaderAppearance.readerAppearance).toEqual(look);
  const mine = async () => (await run('{ me { readerAppearance { background font spacing width } } }', await User.findById(reader._id))).data.me.readerAppearance;
  expect(await mine()).toEqual(look);
  await Subscription.updateMany({ userId: reader._id }, { status: 'EXPIRED', open: false });
  expect(await mine()).toBeNull();
  expect((await save()).errors[0].extensions.entitlement).toBe('READER_THEMES');
  expect((await run(`{ getUserProfile(username: "${reader.username}") { readerAppearance { font } personalRecommendations } }`, author)).data?.getUserProfile ?? { readerAppearance: null }).toMatchObject({ readerAppearance: null });
}));
