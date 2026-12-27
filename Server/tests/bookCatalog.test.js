import { ApolloServer } from '@apollo/server';
import schema from '../src/graphql/schema.js';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Genre from '../src/models/genre.js';
import Quote from '../src/models/quote.js';
import { getBookFeed } from '../src/services/bookCatalogService.js';
import { clientOperation } from './clientOperations.js';
import { print } from 'graphql';
import { connect, clearDatabase, closeDatabase } from './db.js';

let api, sequence = 0;
async function fixture(changes = {}) {
  const number = ++sequence;
  const author = await User.create({ username: `author${number}`, fullName: `Yazar ${number}`, email: `author${number}@example.test`, password: 'test-only' });
  const book = await Book.create({ title: `Kitap ${number}`, description: 'Test eseri açıklaması.', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', ...changes });
  return { author, book };
}
const ids = page => page.books.map(book => book.id);
beforeAll(async () => {
  await connect(); await Promise.all([Book.init(), User.init()]);
  api = new ApolloServer({ schema }); await api.start();
}, 60000);
afterEach(clearDatabase);
afterAll(async () => { await api.stop(); await closeDatabase(); });

test('the actual client feed operation returns readable books', async () => {
  const { book } = await fixture();
  const result = (await api.executeOperation({ query: print(clientOperation('GetBookFeed')), variables: {} }, { contextValue: { user: null } })).body.singleResult;
  expect(result.errors).toBeUndefined();
  expect(ids(result.data.getBookFeed)).toEqual([book.id]);
});

test('search by title, author, quote and classification is applied before pagination', async () => {
  const genre = await Genre.create({ name: 'Roman', slug: 'roman', group: 'FICTION', classificationVersion: 1 });
  const first = await fixture({ title: 'İstanbul Romanı', genreIds: [genre._id] });
  const second = await fixture({ title: 'Başka Kitap', genreIds: [genre._id] });
  await User.updateOne({ _id: first.author._id }, { fullName: 'İpek Yazar' });
  await Quote.create({ bookId: second.book._id, userId: second.author._id, text: 'Deniz ve yıldızlar.', normalizedText: 'deniz ve yıldızlar' });
  await fixture();
  for (const search of ['istanbul', 'ipek']) {
    expect(ids(await getBookFeed({ classification: { genres: ['roman'] }, search, limit: 1 }))).toEqual([first.book.id]);
  }
  expect(ids(await getBookFeed({ search: 'yıldızlar', classification: { genres: ['roman'] } }))).toEqual([second.book.id]);
  expect(ids(await getBookFeed({ search: '.*' }))).toEqual([]);
  expect(ids(await getBookFeed({ classification: { genres: ['missing'] } }))).toEqual([]);
});

test('draft, deleted and printed books and books of inactive authors stay out', async () => {
  for (const changes of [{ status: 'DRAFT', digitalStatus: 'DRAFT' }, { status: 'WRITING', digitalStatus: 'DRAFT' }, { isDeleted: true }, { kind: 'PRINTED' }]) await fixture(changes);
  const inactive = await fixture(); await User.updateOne({ _id: inactive.author._id }, { isActive: false });
  expect(ids(await getBookFeed())).toEqual([]);
});

test('older records with a funding status are ordinary readable books', async () => {
  const item = await fixture({ status: 'FUNDED', digitalStatus: undefined });
  expect(ids(await getBookFeed())).toEqual([item.book.id]);
});

test('cursors cannot be reused with another search, genre or sort, or after being changed', async () => {
  await fixture(); await fixture();
  const first = await getBookFeed({ sort: 'POPULAR', limit: 1 });
  expect(first.hasNextPage).toBe(true);
  for (const changes of [{ sort: 'NEWEST' }, { search: 'other' }, { classification: { genres: ['roman'] } }]) {
    await expect(getBookFeed({ sort: 'POPULAR', after: first.endCursor, ...changes })).rejects.toThrow('Listeyi yenileyin');
  }
  const cursor = JSON.parse(Buffer.from(first.endCursor, 'base64url').toString());
  for (const changes of [{ value: '500' }, { value: null }, { id: 'x' }, { scope: undefined }]) {
    await expect(getBookFeed({ sort: 'POPULAR', after: Buffer.from(JSON.stringify({ ...cursor, ...changes })).toString('base64url') })).rejects.toThrow('Listeyi yenileyin');
  }
});

test('removed or unknown sorts are rejected', async () => {
  for (const sort of ['CLOSEST_TO_TARGET', 'UNKNOWN']) await expect(getBookFeed({ sort })).rejects.toThrow('sıralama');
});

test.each(['NEWEST', 'OLDEST', 'UPDATED', 'POPULAR'])('%s paginates in order', async sort => {
  const first = await fixture({ stats: { likes: 1 }, publishDate: new Date('2026-01-01'), updatedAt: new Date('2026-01-01') });
  const second = await fixture({ stats: { likes: 9 }, publishDate: new Date('2026-02-01'), updatedAt: new Date('2026-02-01') });
  const page = await getBookFeed({ sort, limit: 1 });
  const next = await getBookFeed({ sort, limit: 1, after: page.endCursor });
  expect([...ids(page), ...ids(next)]).toEqual(sort === 'OLDEST' ? [first.book.id, second.book.id] : [second.book.id, first.book.id]);
  expect(next.hasNextPage).toBe(false);
});

test('equal values keep one stable order across pages', async () => {
  for (let index = 0; index < 5; index++) await fixture({ stats: { likes: index < 3 ? 9 : 5 } });
  const expected = ids(await getBookFeed({ sort: 'POPULAR' }));
  const collected = []; let after;
  do {
    const page = await getBookFeed({ sort: 'POPULAR', limit: 2, after });
    collected.push(...ids(page)); after = page.hasNextPage ? page.endCursor : null;
  } while (after);
  expect(collected).toEqual(expected);
  expect(new Set(collected).size).toBe(5);
});
