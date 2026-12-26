import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import Book from '../src/models/book.js';
import User from '../src/models/user.js';
import Chapter from '../src/models/chapter.js';
import Comment from '../src/models/comment.js';
import Genre from '../src/models/genre.js';
import ReadingProgress from '../src/models/readingProgress.js';
import PrintedBookReading from '../src/models/printedBookReading.js';
import { bookReaderTotals, getBookReaders, getReadingShelf } from '../src/services/readingShelfService.js';
import { onSale, subscription } from './subscriptionFixtures.js';

let author, reader, other, admin, published, draft;
beforeAll(connect);
afterAll(closeDatabase);
beforeEach(async () => {
  [author, reader, other, admin] = await User.create([
    { username: 'writer', email: 'writer@example.test', fullName: 'Writer', password: 'test' },
    { username: 'reader', email: 'reader@example.test', fullName: 'Reader One', password: 'test' },
    { username: 'other', email: 'other@example.test', fullName: 'Reader Two', password: 'test' },
    { username: 'admin', email: 'admin@example.test', fullName: 'Admin', password: 'test', role: 'ADMIN' },
  ]);
  published = await Book.create({ title: 'Yayında', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', description: 'Açıklama' });
  draft = await Book.create({ title: 'Taslak', authorId: author._id, status: 'DRAFT', digitalStatus: 'DRAFT', description: 'Açıklama' });
});
afterEach(clearDatabase);
const context = user => ({ user, Book, User, Chapter, Comment, Genre });
const progress = (user, book, extra = {}) => ReadingProgress.create({ userId: user._id, bookId: book._id, ...extra });
const printedBook = () => Book.create({ title: 'Basılı', kind: 'PRINTED', publicationStatus: 'APPROVED', authorId: author._id, status: 'PUBLISHED', description: 'Açıklama' });
const printedReading = (user, book, readAt = new Date()) => PrintedBookReading.create({ userId: user._id, bookId: book._id, rating: 4, readAt });

describe('reading shelves', () => {
  test('started and finished shelves split by completion and finished includes printed books', async () => {
    const done = await Book.create({ title: 'Bitti', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', description: 'Açıklama' });
    await progress(reader, published, { isCompleted: false });
    await progress(reader, done, { isCompleted: true, lastReadAt: new Date('2026-01-02') });
    await printedReading(reader, await printedBook(), new Date('2026-01-03'));
    const started = await getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'STARTED' });
    expect(started).toMatchObject({ total: 1, canView: true, totalPages: 1 });
    expect(started.items.map(item => [item.book.title, item.source])).toEqual([['Yayında', 'DIGITAL']]);
    const finished = await getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'FINISHED' });
    expect(finished.items.map(item => [item.book.title, item.source])).toEqual([['Basılı', 'PRINTED'], ['Bitti', 'DIGITAL']]);
  });

  test('drafts, deleted books and unapproved printed books never reach a shelf', async () => {
    const hidden = await Book.create({ title: 'Silinmiş', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', description: 'Açıklama', isDeleted: true });
    await progress(reader, draft); await progress(reader, hidden);
    await printedReading(reader, await Book.create({ title: 'Bekleyen', kind: 'PRINTED', publicationStatus: 'PENDING', authorId: author._id, status: 'PUBLISHED', description: 'Açıklama' }));
    expect((await getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'STARTED' })).total).toBe(0);
    expect((await getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'FINISHED' })).total).toBe(0);
  });

  test('a hidden library keeps the shelves from everyone but the owner', async () => {
    await progress(reader, published);
    await User.updateOne({ _id: reader._id }, { 'privacySettings.isLibraryPublic': false });
    const asOther = await getReadingShelf(context(other), { userId: String(reader._id), shelf: 'STARTED' });
    expect(asOther).toMatchObject({ canView: false, items: [], total: 0 });
    expect((await getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'STARTED' })).total).toBe(1);
  });

  test('shelves page by twelve and reject bad pages and shelves', async () => {
    const many = await Book.insertMany(Array.from({ length: 13 }, (_, index) => ({ title: `Kitap ${index}`, authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', description: 'Açıklama' })));
    await ReadingProgress.insertMany(many.map((book, index) => ({ userId: reader._id, bookId: book._id, lastReadAt: new Date(2026, 0, index + 1) })));
    const first = await getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'STARTED', page: 1 });
    const second = await getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'STARTED', page: 2 });
    expect([first.items.length, second.items.length, first.totalPages]).toEqual([12, 1, 2]);
    expect(first.items[0].book.title).toBe('Kitap 12');
    await expect(getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'STARTED', page: 0 })).rejects.toThrow('Geçerli bir sayfa seçin.');
    await expect(getReadingShelf(context(reader), { userId: String(reader._id), shelf: 'OTHER' })).rejects.toThrow('Geçerli bir raf seçin.');
  });
});

describe('who read my book', () => {
  test('only the author and admins may see the readers', async () => {
    await progress(reader, published);
    await expect(getBookReaders(context(reader), { bookId: String(published._id) })).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(getBookReaders(context(null), { bookId: String(published._id) })).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    expect((await getBookReaders(context(author), { bookId: String(published._id) })).total).toBe(1);
    expect((await getBookReaders(context(admin), { bookId: String(published._id) })).total).toBe(1);
  });

  test('a reader who hides is still counted and listed, without any identity', async () => {
    await progress(reader, published, { isCompleted: true, completedChapters: [], lastReadAt: new Date('2026-02-01') });
    await progress(other, published, { lastReadAt: new Date('2026-03-01') });
    await User.updateOne({ _id: other._id }, { 'privacySettings.authorCanSeeReading': false });
    const page = await getBookReaders(context(author), { bookId: String(published._id) });
    expect(page).toMatchObject({ total: 2, finished: 1, totalPages: 1 });
    expect(page.items[0]).toMatchObject({ hidden: true, reader: null, isCompleted: false });
    expect(page.items[1]).toMatchObject({ hidden: false, isCompleted: true });
    expect(page.items[1].reader).toMatchObject({ username: 'reader' });
    expect(JSON.stringify(page.items[0])).not.toMatch(/other|Reader Two/);
  });

  test('the totals stay free while the list of names needs the package', () => onSale(async () => {
    await progress(reader, published, { isCompleted: true }); await progress(other, published);
    const id = { bookId: String(published._id) };
    expect(await bookReaderTotals(context(author), id)).toEqual({ total: 2, finished: 1 });
    await expect(getBookReaders(context(author), id)).rejects.toMatchObject({ extensions: { code: 'ENTITLEMENT_REQUIRED', entitlement: 'AUTHOR_NAMED_READERS', plans: ['AUTHOR', 'BUNDLE'] } });
    // Somebody else learns nothing about the book, not even that a package would help.
    await expect(getBookReaders(context(reader), id)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(bookReaderTotals(context(reader), id)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(bookReaderTotals(context(null), id)).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    await User.updateOne({ _id: other._id }, { 'privacySettings.authorCanSeeReading': false });
    await subscription(author, 'AUTHOR');
    const page = await getBookReaders(context(author), id);
    expect(page.items.map(item => item.reader?.username ?? null).sort()).toEqual([null, 'reader']);
    expect(JSON.stringify(page)).not.toMatch(/other|Reader Two/);
    expect((await getBookReaders(context(admin), id)).total).toBe(2);
  }));

  test('the author, deleted and suspended readers do not count', async () => {
    await progress(author, published); await progress(reader, published); await progress(other, published);
    await User.updateOne({ _id: other._id }, { isActive: false });
    expect((await getBookReaders(context(author), { bookId: String(published._id) })).total).toBe(1);
  });

  test('readers page by twenty, newest first', async () => {
    const users = await User.insertMany(Array.from({ length: 21 }, (_, index) => ({ username: `r${index}`, email: `r${index}@example.test`, fullName: `R ${index}`, password: 'test' })));
    await ReadingProgress.insertMany(users.map((user, index) => ({ userId: user._id, bookId: published._id, lastReadAt: new Date(2026, 0, index + 1) })));
    const first = await getBookReaders(context(author), { bookId: String(published._id), page: 1 });
    const second = await getBookReaders(context(author), { bookId: String(published._id), page: 2 });
    expect([first.items.length, second.items.length, first.totalPages, first.total]).toEqual([20, 1, 2, 21]);
    expect(first.items[0].reader.username).toBe('r20');
  });

  test('the privacy setting defaults to on and the GraphQL documents resolve', async () => {
    expect((await User.findById(reader._id)).privacySettings.authorCanSeeReading).toBe(true);
    await progress(reader, published);
    const readers = await graphql({ schema, contextValue: context(author), variableValues: { bookId: String(published._id) },
      source: 'query($bookId: ID!) { getBookReaders(bookId: $bookId) { total finished items { id hidden isCompleted completedChapterCount lastReadAt reader { id username fullName profilePicture } } } }' });
    expect(readers.errors).toBeUndefined();
    expect(readers.data.getBookReaders.items[0].reader.username).toBe('reader');
    const shelf = await graphql({ schema, contextValue: context(reader), variableValues: { userId: String(reader._id) },
      source: 'query($userId: ID!) { getReadingShelf(userId: $userId, shelf: STARTED) { canView total items { source at book { id title } } } }' });
    expect(shelf.errors).toBeUndefined();
    expect(shelf.data.getReadingShelf.items[0]).toMatchObject({ source: 'DIGITAL', book: { id: String(published._id), title: 'Yayında' } });
  });
});
