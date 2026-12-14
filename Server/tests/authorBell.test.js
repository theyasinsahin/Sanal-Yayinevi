import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Notification from '../src/models/notification.js';
import AuthorSubscription from '../src/models/authorSubscription.js';
import { updateDigitalStatus } from '../src/services/print/applicationService.js';
import { notifyAuthorSubscribers } from '../src/services/authorSubscriptionService.js';
import { createSession } from '../src/services/sessionService.js';
import chapterResolvers from '../src/graphql/resolvers/chapter.js';

jest.setTimeout(30000);
let author, reader, follower, stranger;
beforeAll(async () => { await connect(); await Promise.all([User.init(), Notification.init(), AuthorSubscription.init()]); });
afterAll(closeDatabase);
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });
beforeEach(async () => {
  [author, reader, follower, stranger] = await User.create(['author', 'reader', 'follower', 'stranger'].map(username => ({
    username, fullName: username === 'author' ? 'Ayşe Yazar' : username, email: `${username}@example.test`, password: 'hash',
    sessionCreationAccess: { status: username === 'author' ? 'APPROVED' : 'NONE' },
  })));
});
const run = (source, variables, user) => graphql({ schema, source, variableValues: variables, contextValue: { user } });
const ring = (viewer = reader, authorId = author.id) => run('mutation($a:ID!){subscribeToAuthor(authorId:$a){id newBook newChapter campaign publicRoom chapterBookIds}}', { a: authorId }, viewer);
const notices = (type, user = reader) => Notification.find({ userId: user.id, type }).lean();
const settle = () => new Promise(resolve => setTimeout(resolve, 150));

test('ringing the bell needs no follow, defaults to everything and cannot be set for yourself', async () => {
  const result = await ring();
  expect(result.errors).toBeUndefined();
  expect(result.data.subscribeToAuthor).toMatchObject({ newBook: true, newChapter: 'ALL', campaign: true, publicRoom: true, chapterBookIds: [] });
  expect((await ring()).errors).toBeUndefined();
  expect(await AuthorSubscription.countDocuments()).toBe(1);
  expect((await ring(author, author.id)).errors[0].message).toMatch('Kendi hesabın');
  expect((await ring(null)).errors[0].message).toMatch('Giriş');
  expect((await ring(reader, 'not-an-id')).errors[0].message).toMatch('Yazar bulunamadı');
  expect((await run('query($a:ID!){myAuthorSubscription(authorId:$a){newBook}}', { a: author.id }, stranger)).data.myAuthorSubscription).toBeNull();
});

test('a private profile can only be watched by its approved followers', async () => {
  await User.updateOne({ _id: author.id }, { 'privacySettings.isProfilePublic': false, followers: [follower.id] });
  expect((await ring(reader)).errors[0].message).toMatch('zil kurulamadı');
  expect((await ring(follower)).errors).toBeUndefined();
  // Unfollowing later stops delivery even though the old bell record remains.
  await User.updateOne({ _id: author.id }, { followers: [] });
  expect(await notifyAuthorSubscribers(author.id, 'newBook', { subjectId: 'b1', title: 'T', message: 'M' })).toBe(0);
});

test('the reader chooses events and which books announce new chapters, limited to the authors own books', async () => {
  await ring();
  const mine = await Book.create({ title: 'Seçilen', authorId: author.id, status: 'WRITING' });
  const foreign = await Book.create({ title: 'Başkası', authorId: stranger.id, status: 'WRITING' });
  const update = await run(`mutation($a:ID!,$i:AuthorSubscriptionInput!){updateAuthorSubscription(authorId:$a,input:$i){newBook newChapter campaign publicRoom chapterBookIds}}`,
    { a: author.id, i: { newBook: false, newChapter: 'SELECTED', publicRoom: false, chapterBookIds: [mine.id, foreign.id] } }, reader);
  expect(update.errors).toBeUndefined();
  expect(update.data.updateAuthorSubscription).toEqual({ newBook: false, newChapter: 'SELECTED', campaign: true, publicRoom: false, chapterBookIds: [mine.id] });
  const list = await run('query{myAuthorSubscriptions{authorId author{username} newChapter books{id title}}}', {}, reader);
  expect(list.data.myAuthorSubscriptions).toEqual([{ authorId: author.id, author: { username: 'author' }, newChapter: 'SELECTED', books: [{ id: mine.id, title: 'Seçilen' }] }]);
  expect((await run('mutation($a:ID!){updateAuthorSubscription(authorId:$a,input:{newBook:true}){newBook}}', { a: author.id }, stranger)).errors[0].message).toMatch('Önce yazarın zilini aç');
  expect((await run('mutation($a:ID!){unsubscribeFromAuthor(authorId:$a)}', { a: author.id }, reader)).data.unsubscribeFromAuthor).toBe(true);
  expect(await AuthorSubscription.countDocuments()).toBe(0);
});

test('publishing a draft rings the bell once; republishing or a draft does not', async () => {
  await ring(); await ring(follower);
  await run('mutation($a:ID!){updateAuthorSubscription(authorId:$a,input:{newBook:false}){newBook}}', { a: author.id }, follower);
  const book = await Book.create({ title: 'Yeni Roman', authorId: author.id, status: 'DRAFT', digitalStatus: 'DRAFT' });
  await Chapter.create({ bookId: book.id, authorId: author.id, title: 'Bölüm', content: '<p>Metin var.</p>' });
  await updateDigitalStatus({ user: author }, { bookId: book.id, status: 'PUBLISHED' });
  await settle();
  const [notice] = await notices('AUTHOR_NEW_BOOK');
  expect(notice).toMatchObject({ title: 'Ayşe Yazar yeni bir kitap yayınladı', message: '"Yeni Roman" artık okunabilir.', isRead: false });
  expect(notice.meta).toMatchObject({ bookId: book.id, authorId: author.id });
  expect(await notices('AUTHOR_NEW_BOOK', follower)).toHaveLength(0);
  await updateDigitalStatus({ user: author }, { bookId: book.id, status: 'COMPLETED' });
  await settle();
  expect(await notices('AUTHOR_NEW_BOOK')).toHaveLength(1);
});

test('new chapters honour the book choice, hidden chapters and drafts stay quiet, and book followers are not told twice', async () => {
  const [chosen, other] = await Book.create([{ title: 'Seçilen', authorId: author.id, status: 'WRITING', digitalStatus: 'PUBLISHED' }, { title: 'Diğer', authorId: author.id, status: 'WRITING', digitalStatus: 'PUBLISHED' }]);
  const draft = await Book.create({ title: 'Taslak', authorId: author.id, status: 'DRAFT', digitalStatus: 'DRAFT' });
  await ring(); await ring(follower);
  await run('mutation($a:ID!,$b:[ID!]){updateAuthorSubscription(authorId:$a,input:{newChapter:SELECTED,chapterBookIds:$b}){newChapter}}', { a: author.id, b: [chosen.id] }, reader);
  await User.updateOne({ _id: follower.id }, { followedBooks: [other.id] });
  const add = (book, title, isHidden = false) => chapterResolvers.Mutation.createChapter(null, { bookId: book.id, title, content: '<p>Metin</p>', isHidden }, { user: author });
  await add(chosen, 'Birinci'); await add(other, 'İkinci'); await add(chosen, 'Gizli', true); await add(draft, 'Taslak bölüm');
  await settle();
  expect((await notices('AUTHOR_NEW_CHAPTER')).map(item => item.message)).toEqual(['"Birinci" bölümü eklendi.']);
  // The follower follows "Diğer" and so already gets the existing new-chapter notice, not a second one.
  expect((await notices('AUTHOR_NEW_CHAPTER', follower)).map(item => item.message)).toEqual(['"Birinci" bölümü eklendi.']);
  expect((await notices('NEW_CHAPTER', follower)).map(item => item.meta.chapterTitle)).toEqual(['İkinci']);
});

test('only open rooms are announced; followers-only and private rooms are not', async () => {
  await ring();
  await createSession(author.id, { title: 'Sabah Okuma', type: 'OPEN' });
  await createSession(author.id, { title: 'Takipçi Odası', type: 'FOLLOWERS_ONLY' });
  await createSession(author.id, { title: 'Gizli Oda', type: 'PRIVATE', accessCode: 'abcd1234' });
  await settle();
  expect((await notices('AUTHOR_ROOM')).map(item => item.message)).toEqual(['"Sabah Okuma" odası herkese açık.']);
  await run('mutation($a:ID!){updateAuthorSubscription(authorId:$a,input:{publicRoom:false}){publicRoom}}', { a: author.id }, reader);
  await createSession(author.id, { title: 'İkinci Oda', type: 'OPEN' });
  await settle();
  expect(await notices('AUTHOR_ROOM')).toHaveLength(1);
});

test('readers who are deactivated or removed are skipped and an event never notifies twice', async () => {
  await ring(); await ring(stranger);
  await User.updateOne({ _id: stranger.id }, { isActive: false });
  const args = { subjectId: 'event-1', title: 'T', message: 'M' };
  expect(await notifyAuthorSubscribers(author.id, 'campaign', args)).toBe(1);
  // The repeat is skipped by the unique key, so nobody was notified and the count must say so.
  expect(await notifyAuthorSubscribers(author.id, 'campaign', args)).toBe(0);
  expect(await notices('AUTHOR_CAMPAIGN')).toHaveLength(1);
  expect(await notices('AUTHOR_CAMPAIGN', stranger)).toHaveLength(0);
});

test('the count only includes readers who really received the notice when part of a batch repeats', async () => {
  await ring();
  const args = { subjectId: 'event-2', title: 'T', message: 'M' };
  expect(await notifyAuthorSubscribers(author.id, 'campaign', args)).toBe(1);
  await ring(stranger);
  expect(await notifyAuthorSubscribers(author.id, 'campaign', args)).toBe(1);
  expect(await notices('AUTHOR_CAMPAIGN')).toHaveLength(1);
  expect(await notices('AUTHOR_CAMPAIGN', stranger)).toHaveLength(1);
});
