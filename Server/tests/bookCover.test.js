import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import Book from '../src/models/book.js';
import User from '../src/models/user.js';
import Chapter from '../src/models/chapter.js';
import Comment from '../src/models/comment.js';
import Genre from '../src/models/genre.js';

let author, other, book;
beforeAll(connect);
afterAll(closeDatabase);
beforeEach(async () => {
  [author, other] = await User.create([
    { username: 'writer', email: 'writer@example.test', fullName: 'Writer', password: 'test' },
    { username: 'other', email: 'other@example.test', fullName: 'Other', password: 'test' },
  ]);
  book = await Book.create({ title: 'Kapaklı', authorId: author._id, status: 'WRITING', digitalStatus: 'DRAFT', description: 'Açıklama', imageUrl: 'https://res.cloudinary.com/c/image/upload/old.jpg' });
});
afterEach(clearDatabase);
const change = (user, imageUrl) => graphql({ schema, contextValue: { user, Book, User, Chapter, Comment, Genre }, variableValues: { bookId: String(book._id), imageUrl },
  source: 'mutation($bookId: ID!, $imageUrl: String) { updateBook(bookId: $bookId, imageUrl: $imageUrl) { id imageUrl title } }' });

test('the author can replace the cover later and nothing else changes', async () => {
  const result = await change(author, 'https://res.cloudinary.com/c/image/upload/new.jpg');
  expect(result.errors).toBeUndefined();
  expect(result.data.updateBook).toMatchObject({ imageUrl: 'https://res.cloudinary.com/c/image/upload/new.jpg', title: 'Kapaklı' });
  expect((await Book.findById(book._id)).imageUrl).toBe('https://res.cloudinary.com/c/image/upload/new.jpg');
});

test('other readers cannot replace someone else\'s cover', async () => {
  const result = await change(other, 'https://res.cloudinary.com/c/image/upload/new.jpg');
  expect(result.errors?.[0].message).toMatch(/Yetkiniz yok/);
  expect((await Book.findById(book._id)).imageUrl).toMatch(/old\.jpg$/);
});

test.each(['', 'not a url', 'javascript:alert(1)', 'http://example.com/a.jpg', `https://example.com/${'a'.repeat(500)}`])('an unusable cover address %# is refused', async imageUrl => {
  const result = await change(author, imageUrl);
  expect(result.errors?.[0].message).toBe('Geçerli bir kapak görseli adresi gerekli.');
  expect((await Book.findById(book._id)).imageUrl).toMatch(/old\.jpg$/);
});

test('a local development cover over http is accepted', async () => {
  expect((await change(author, 'http://localhost:3000/images/development-book-cover.svg')).errors).toBeUndefined();
});
