import { ApolloServer } from '@apollo/server';
import mongoose from 'mongoose';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Comment from '../src/models/comment.js';
import UserScore from '../src/models/userScore.js';
import PointEvent from '../src/models/pointEvent.js';
import { FundingCampaign } from '../src/models/printFunding.js';
import * as scores from '../src/services/scoreService.js';
import { EDIT_LOCK_MESSAGE } from '../src/services/bookEditLock.js';

let api, author, reader, book;
beforeAll(async () => { await connect(); await scores.initializeScores(); api = new ApolloServer({ schema }); await api.start(); });
afterAll(async () => { await api.stop(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => {
  [author, reader] = await User.create(['author', 'reader'].map(username => ({ username, fullName: username, email: `${username}@example.test`, password: 'test' })));
  book = await Book.create({ title: 'Roman', description: 'Açıklama', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED' });
});
const run = async (query, variables, user = null) => (await api.executeOperation({ query, variables }, { contextValue: { user, Book, Chapter } })).body.singleResult;
const points = async user => (await UserScore.findOne({ userId: user._id }))?.totalPoints ?? 0;
const oid = () => new mongoose.Types.ObjectId();
const lockBook = (changes = {}) => FundingCampaign.create({ bookId: book._id, authorId: author._id, applicationId: oid(), versionId: oid(), tariffId: oid(), title: 'Roman', targetMinor: 100000,
  startsAt: new Date('2026-01-01'), endsAt: new Date('2099-01-01'), state: 'ACTIVE', activeLock: true, ...changes });

const CREATE = 'mutation($b:ID!){ createChapter(bookId:$b,title:"Yeni",content:"<p>Metin</p>"){ id } }';
const DELETE = 'mutation($id:ID!){ deleteChapter(id:$id){ code } }';

describe('deleting a chapter takes back the points its creation earned', () => {
  test('points and the chapter counter drop once, and a repeat does nothing', async () => {
    const created = await run(CREATE, { b: book.id }, author);
    expect(created.errors).toBeUndefined();
    const id = created.data.createChapter.id;
    expect(await points(author)).toBe(15);
    const first = await run(DELETE, { id }, author);
    expect(first.errors).toBeUndefined();
    expect(await points(author)).toBe(0);
    expect((await UserScore.findOne({ userId: author._id })).stats.chaptersAdded).toBe(0);
    expect(await PointEvent.countDocuments({ userId: author._id, action: 'chapterRevoked', sourceId: id })).toBe(1);
    await scores.onChapterDeleted(author._id, id);
    expect(await points(author)).toBe(0);
  });

  test('create, delete, create again cannot farm points', async () => {
    for (let round = 0; round < 3; round++) {
      const id = (await run(CREATE, { b: book.id }, author)).data.createChapter.id;
      await run(DELETE, { id }, author);
    }
    expect(await points(author)).toBe(0);
    const kept = await run(CREATE, { b: book.id }, author);
    expect(kept.errors).toBeUndefined();
    expect(await points(author)).toBe(15);
  });

  test('a chapter that never earned points revokes nothing', async () => {
    expect(await scores.onChapterDeleted(author._id, oid())).toBeNull();
    expect(await points(author)).toBe(0);
  });
});

describe('a running support campaign freezes the book', () => {
  test('editLocked follows the campaign state', async () => {
    const query = 'query($id:ID!){ getBookById(id:$id){ editLocked } }';
    expect((await run(query, { id: book.id }, author)).data.getBookById.editLocked).toBe(false);
    const campaign = await lockBook();
    expect((await run(query, { id: book.id }, author)).data.getBookById.editLocked).toBe(true);
    await FundingCampaign.updateOne({ _id: campaign._id }, { state: 'FAILED', activeLock: false });
    expect((await run(query, { id: book.id }, author)).data.getBookById.editLocked).toBe(false);
  });

  test('chapters cannot be created, changed or deleted while it runs, and can be again afterwards', async () => {
    const chapter = await Chapter.create({ bookId: book._id, authorId: author._id, title: 'Bir', content: '<p>Eski</p>' });
    const campaign = await lockBook();
    const update = 'mutation($id:ID!){ updateChapter(chapterId:$id,content:"<p>Yeni</p>"){ id } }';
    const hide = 'mutation($id:ID!){ updateChapter(chapterId:$id,isHidden:true){ id } }';
    for (const [query, variables] of [[CREATE, { b: book.id }], [update, { id: chapter.id }], [hide, { id: chapter.id }], [DELETE, { id: chapter.id }]]) {
      const result = await run(query, variables, author);
      expect(result.errors?.[0].message).toBe(EDIT_LOCK_MESSAGE);
    }
    expect((await Chapter.findById(chapter._id)).content).toBe('<p>Eski</p>');
    expect(await Chapter.countDocuments({ bookId: book._id })).toBe(1);
    await FundingCampaign.updateOne({ _id: campaign._id }, { state: 'FAILED', activeLock: false });
    expect((await run(update, { id: chapter.id }, author)).errors).toBeUndefined();
  });

  test('book details and classification are frozen too', async () => {
    await lockBook();
    const rename = await run('mutation($id:ID!){ updateBook(bookId:$id,title:"Başka"){ id } }', { id: book.id }, author);
    expect(rename.errors?.[0].message).toBe(EDIT_LOCK_MESSAGE);
    expect((await Book.findById(book._id)).title).toBe('Roman');
  });
});

describe('likedByViewer', () => {
  const query = 'query($id:ID!){ getBookById(id:$id){ likedByViewer stats{ likes } } }';
  test('is false for guests, reflects the viewer\'s like, and is per viewer', async () => {
    expect((await run(query, { id: book.id })).data.getBookById.likedByViewer).toBe(false);
    expect((await run(query, { id: book.id }, reader)).data.getBookById.likedByViewer).toBe(false);
    const liked = await run('mutation($id:ID!){ likeBook(bookId:$id){ likedByViewer stats{ likes } } }', { id: book.id }, reader);
    expect(liked.errors).toBeUndefined();
    expect(liked.data.likeBook).toMatchObject({ likedByViewer: true, stats: { likes: 1 } });
    expect((await run(query, { id: book.id }, reader)).data.getBookById.likedByViewer).toBe(true);
    expect((await run(query, { id: book.id }, author)).data.getBookById.likedByViewer).toBe(false);
    const unliked = await run('mutation($id:ID!){ likeBook(bookId:$id){ likedByViewer stats{ likes } } }', { id: book.id }, reader);
    expect(unliked.data.likeBook).toMatchObject({ likedByViewer: false, stats: { likes: 0 } });
  });
});

describe('spoiler comments', () => {
  const create = 'mutation($b:ID!,$s:Boolean){ createComment(bookId:$b,content:"Çok güzeldi",isSpoiler:$s){ id isSpoiler } }';
  test('the flag is stored and returned, and defaults to false', async () => {
    const plain = await run(create, { b: book.id }, reader);
    expect(plain.errors).toBeUndefined();
    expect(plain.data.createComment.isSpoiler).toBe(false);
    const spoiler = await run(create, { b: book.id, s: true }, reader);
    expect(spoiler.data.createComment.isSpoiler).toBe(true);
    expect((await Comment.findById(spoiler.data.createComment.id)).isSpoiler).toBe(true);
    const list = await run('query($b:ID!){ getCommentsByBookId(bookId:$b){ isSpoiler } }', { b: book.id });
    expect(list.errors).toBeUndefined();
    expect(list.data.getCommentsByBookId.map(comment => comment.isSpoiler).sort()).toEqual([false, true]);
  });
});
