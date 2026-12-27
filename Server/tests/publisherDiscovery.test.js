import { connect, clearDatabase, closeDatabase } from './db.js';
import { member } from './subscriptionFixtures.js';
import { adult, code, finishedBook, interested, ok, openPublishing, partner, run } from './publishingFixtures.js';
import Book from '../src/models/book.js';
import BookDiscoveryStat from '../src/models/bookDiscoveryStat.js';
import Genre from '../src/models/genre.js';
import ManuscriptReview from '../src/models/manuscriptReview.js';
import ModerationCase from '../src/models/moderationCase.js';
import PublisherBlock from '../src/models/publisherBlock.js';
import ReadingProgress from '../src/models/readingProgress.js';
import User from '../src/models/user.js';
import { refreshDiscovery } from '../src/services/publisherDiscoveryService.js';

let restore, author, editor, house;
beforeAll(async () => { restore = openPublishing(); await connect(); }, 60000);
afterAll(async () => { restore(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => { author = await adult({ fullName: 'İpek Yazar' }); ({ user: editor, publisher: house } = await partner()); });

const find = (user = editor, args = '') => run(`{ publisherDiscovery${args} { total items { id title authorName genres interestCount readerCount completionRate hasManuscriptReview acceptsOffers openOfferId } } }`, user);
const titles = async args => (await ok(find(editor, args))).publisherDiscovery.items.map(item => item.title);
const read = async (book, total, finished) => { const people = await Promise.all(Array.from({ length: total }, () => member())); await ReadingProgress.insertMany(people.map((user, index) => ({ userId: user._id, bookId: book._id, isCompleted: index < finished }))); };

test('lists finished public books with totals, sorted as asked and filtered by genre', async () => {
  const [novel, poem] = await Genre.create([{ name: 'Roman', slug: 'roman', group: 'FICTION' }, { name: 'Şiir', slug: 'siir', group: 'FICTION' }]);
  const a = (await finishedBook(author, { title: 'A', genreIds: [novel._id], publishDate: new Date('2026-01-01') })).book, b = (await finishedBook(author, { title: 'B', genreIds: [poem._id], publishDate: new Date('2026-05-01') })).book;
  await finishedBook(author, { title: 'Süren', writingStatus: 'WRITING', status: 'WRITING' }); await finishedBook(author, { title: 'Taslak', digitalStatus: 'DRAFT', status: 'DRAFT' });
  await interested(a, 3); await interested(b, 1); await read(a, 5, 1); await read(b, 6, 6); await ReadingProgress.create({ userId: author._id, bookId: a._id, isCompleted: true });
  expect(await refreshDiscovery()).toBe(2);
  const { items, total } = (await ok(find())).publisherDiscovery;
  expect(total).toBe(2);
  expect(items[0]).toEqual({ id: a.id, title: 'A', authorName: 'İpek Yazar', genres: ['Roman'], interestCount: 3, readerCount: 5, completionRate: 20, hasManuscriptReview: false, acceptsOffers: true, openOfferId: null });
  expect(await titles('(sort: COMPLETION)')).toEqual(['B', 'A']); expect(await titles('(sort: NEWEST)')).toEqual(['B', 'A']);
  expect(await titles(`(genreId: "${novel.id}")`)).toEqual(['A']); expect(await titles('(search: "ipek")')).toHaveLength(2); expect(await titles('(search: ".*")')).toEqual([]);
});

test('a rate from fewer than five readers is hidden', async () => {
  const { book } = await finishedBook(author); await read(book, 4, 4); await refreshDiscovery();
  expect((await ok(find())).publisherDiscovery.items[0]).toMatchObject({ readerCount: 4, completionRate: null });
});

test('a book that is no longer public disappears at once, one with a removal at the next count', async () => {
  const { book } = await finishedBook(author), second = (await finishedBook(author, { title: 'İkinci' })).book; await refreshDiscovery();
  await Book.updateOne({ _id: book._id }, { digitalStatus: 'DRAFT', status: 'DRAFT' });
  expect(await titles('')).toEqual(['İkinci']);
  await ModerationCase.create({ targetType: 'BOOK', targetId: second._id, source: 'USER_REPORT', decision: 'ALLOW', contentHash: 'x', state: 'RESOLVED', resolution: 'REMOVED' });
  await refreshDiscovery(); expect(await titles('')).toEqual([]); expect(await BookDiscoveryStat.countDocuments()).toBe(0);
});

test('books of closed accounts are not shown', async () => {
  await finishedBook(author); await refreshDiscovery(); await User.updateOne({ _id: author._id }, { isActive: false });
  expect(await titles('')).toEqual([]);
});

test('a switched-off setting, a block and an age under 18 give the same answer', async () => {
  const young = await adult({ birthDate: `${new Date().getFullYear() - 15}-01-01` }), closed = await adult({ authorSettings: { publishingVisible: false } }), blocker = await adult();
  await PublisherBlock.create({ authorId: blocker._id, publisherId: house._id });
  for (const person of [young, closed, blocker]) await finishedBook(person);
  await refreshDiscovery();
  expect((await ok(find())).publisherDiscovery.items.map(item => item.acceptsOffers)).toEqual([false, false, false]);
});

test('a report shows only once the author has shared it', async () => {
  const { book } = await finishedBook(author); await refreshDiscovery();
  await ManuscriptReview.collection.insertOne({ bookId: book._id, authorId: author._id, contentHash: 'x', sharedWithPublishers: false, report: { a: 1 } });
  expect((await ok(find())).publisherDiscovery.items[0].hasManuscriptReview).toBe(false);
  await ManuscriptReview.collection.updateOne({}, { $set: { sharedWithPublishers: true } });
  expect((await ok(find())).publisherDiscovery.items[0].hasManuscriptReview).toBe(true);
});

test('readers, accounts without a publisher and a closed feature see nothing', async () => {
  expect(code(await find(null))).toBe('UNAUTHENTICATED'); expect(code(await find(author))).toBe('FORBIDDEN'); expect(code(await find(await member({ role: 'PUBLISHER' })))).toBe('PUBLISHER_REQUIRED');
  process.env.PUBLISHER_OFFERS_ENABLED = 'false';
  try { expect(code(await find())).toBe('FEATURE_DISABLED'); } finally { process.env.PUBLISHER_OFFERS_ENABLED = 'true'; }
});
