import { jest } from '@jest/globals';
import { connect, clearDatabase, closeDatabase } from './db.js';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import AdminAudit from '../src/models/adminAudit.js';
import PointEvent from '../src/models/pointEvent.js';
import UserScore from '../src/models/userScore.js';
import bookResolvers from '../src/graphql/resolvers/book.js';
import { updateDigitalStatus } from '../src/services/bookPublicationService.js';

jest.setTimeout(30000);
let user, book;
beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => {
  user = await User.create({ username: 'author', fullName: 'Author', email: 'author@example.test', password: 'hash' });
  book = await Book.create({ title: 'Taslak', authorId: user._id, status: 'DRAFT' });
});
const changeStatus = status => updateDigitalStatus({ user }, { bookId: book.id, status });

test.each(['WRITING', 'PUBLISHED', 'COMPLETED'])('a book with no chapters cannot enter %s', async status => {
  await expect(changeStatus(status)).rejects.toThrow('en az bir bölüme metin');
  expect((await Book.findById(book.id)).status).toBe('DRAFT');
});

test.each(['', ' \n\t', '<p><br></p>', '<p>&nbsp;&#160;&#xA0;&#8203;&ZeroWidthSpace;</p>', '<script>hidden text</script>'])('empty markup cannot make a book visible: %s', async content => {
  await Chapter.create({ bookId: book.id, authorId: user.id, title: 'Bölüm', content });
  await expect(changeStatus('WRITING')).rejects.toThrow('en az bir bölüme metin');
  expect((await Book.findById(book.id)).status).toBe('DRAFT');
});

test('deleted chapter content cannot publish a book, while a saved chapter permits the full lifecycle', async () => {
  const chapter = await Chapter.create({ bookId: book.id, authorId: user.id, title: 'Bölüm', content: '<p>Bir hikâye.</p>', isDeleted: true });
  await expect(changeStatus('PUBLISHED')).rejects.toThrow('en az bir bölüme metin');
  await Chapter.updateOne({ _id: chapter.id }, { isDeleted: false });
  expect((await changeStatus('WRITING')).digitalStatus).toBe('PUBLISHED');
  expect((await changeStatus('COMPLETED')).writingStatus).toBe('COMPLETED');
  expect((await changeStatus('DRAFT')).digitalStatus).toBe('DRAFT');
  expect((await changeStatus('PUBLISHED')).digitalStatus).toBe('PUBLISHED');
});

const addChapter = () => Chapter.create({ bookId: book.id, authorId: user.id, title: 'Bölüm', content: '<p>Bir hikâye.</p>' });

test('publication and completion are separate steps', async () => {
  await addChapter();
  expect(await changeStatus('WRITING')).toMatchObject({ digitalStatus: 'PUBLISHED', writingStatus: 'WRITING', status: 'WRITING' });
  expect(await changeStatus('COMPLETED')).toMatchObject({ digitalStatus: 'PUBLISHED', writingStatus: 'COMPLETED', status: 'COMPLETED' });
});

test('statuses of the removed funding system cannot be set, but old records with them stay readable', async () => {
  await addChapter();
  for (const status of ['FUNDING', 'FUNDED', 'UNKNOWN']) await expect(changeStatus(status)).rejects.toThrow('Geçerli bir kitap durumu');
  for (const status of ['FUNDING', 'FUNDED']) {
    expect(bookResolvers.Book.digitalStatus({ status })).toBe('PUBLISHED');
    expect(bookResolvers.Book.writingStatus({ status })).toBe('COMPLETED');
  }
});

test('publishing twice awards the publication points once', async () => {
  await addChapter();
  for (let attempt = 0; attempt < 2; attempt++) await bookResolvers.Mutation.updateBookStatus(null, { bookId: book.id, status: 'PUBLISHED' }, { user });
  expect(await PointEvent.countDocuments({ userId: user._id, action: 'publish', sourceId: book.id })).toBe(1);
  expect((await UserScore.findOne({ userId: user._id })).totalPoints).toBe(50);
});

test('only an administrator changing somebody else\'s book is recorded', async () => {
  await addChapter();
  await changeStatus('PUBLISHED');
  expect(await AdminAudit.countDocuments()).toBe(0);
  const [admin, stranger] = await User.create([{ username: 'admin', role: 'ADMIN' }, { username: 'stranger' }]
    .map(data => ({ fullName: data.username, email: `${data.username}@example.test`, password: 'hash', ...data })));
  await expect(updateDigitalStatus({ user: stranger }, { bookId: book.id, status: 'DRAFT' })).rejects.toThrow('Yetkiniz yok');
  await updateDigitalStatus({ user: admin }, { bookId: book.id, status: 'DRAFT' });
  expect(await AdminAudit.find().lean()).toEqual([expect.objectContaining({ actorId: admin._id, resource: 'Book', recordId: book.id, action: 'UPDATE_STATUS',
    reason: 'Kitap durumu: PUBLISHED/WRITING → DRAFT/WRITING' })]);
});
