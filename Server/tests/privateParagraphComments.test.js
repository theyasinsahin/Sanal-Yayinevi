import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Notification from '../src/models/notification.js';
import ParagraphComment from '../src/models/paragraphComment.js';
import UserBlock from '../src/models/userBlock.js';
import * as comments from '../src/services/paragraphCommentService.js';
import * as blocks from '../src/services/userBlockService.js';

jest.setTimeout(30000);
let author, me, ana, bora, outsider, book, chapter;
beforeAll(async () => { await connect(); await UserBlock.init(); });
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => {
  const make = (username, extra = {}) => User.create({ username, fullName: `${username} kişisi`, email: `${username}@test.com`, password: 'hash', ...extra });
  [author, ana, bora, outsider] = await Promise.all(['yazar', 'ana', 'bora', 'dis'].map(name => make(name)));
  me = await make('ben', { following: [ana._id, bora._id] });
  book = await Book.create({ title: 'Kitap', authorId: author.id, status: 'WRITING' });
  chapter = await Chapter.create({ title: 'Bölüm', bookId: book.id, authorId: author.id, content: '<p>Bir</p><p>İki</p>' });
});
const post = (user, extra = {}) => comments.addParagraphComment(user.id, { bookId: book.id, chapterId: chapter.id, paragraphIndex: 0, content: 'Yorum', ...extra });
const privately = (recipients = [ana], extra = {}) => post(me, { visibility: 'PRIVATE', recipientIds: recipients.map(user => String(user._id)), ...extra });
const list = (viewer, index = 0) => comments.getParagraphComments(chapter.id, index, viewer).then(rows => rows.map(row => row.content));
const total = async viewer => (await comments.getParagraphCommentCounts(chapter.id, viewer)).reduce((sum, row) => sum + row.count, 0);
const reason = promise => promise.then(() => null, error => error.message);

describe('who sees a private comment', () => {
  test('only its author and the chosen people, in the list and in the counters', async () => {
    await post(outsider, { content: 'Herkese açık' });
    await privately([ana], { content: 'Gizli' });
    expect(await list(me)).toEqual(['Herkese açık', 'Gizli']);
    expect(await list(ana)).toEqual(['Herkese açık', 'Gizli']);
    for (const viewer of [bora, outsider, author, null]) expect(await list(viewer)).toEqual(['Herkese açık']);
    expect(await total(me)).toBe(2);
    expect(await total(ana)).toBe(2);
    for (const viewer of [bora, outsider, author, null]) expect(await total(viewer)).toBe(1);
  });

  test('an empty list is a note to oneself', async () => {
    await privately([], { content: 'Kendime not' });
    expect(await list(me)).toEqual(['Kendime not']);
    expect(await list(ana)).toEqual([]);
    expect(await total(ana)).toBe(0);
  });

  test('a block in either direction hides it from the chosen person', async () => {
    await privately([ana, bora]);
    await blocks.blockUser(ana.id, me.id);
    expect(await list(ana)).toEqual([]);
    expect(await total(ana)).toBe(0);
    await blocks.blockUser(me.id, bora.id);
    expect(await list(bora)).toEqual([]);
    expect(await list(me)).toEqual(['Yorum']);
  });

  test('comments saved before this feature stay public', async () => {
    await ParagraphComment.collection.insertOne({ bookId: book._id, chapterId: chapter._id, userId: outsider._id, paragraphIndex: 0, content: 'Eski', likedBy: [], isDeleted: false, createdAt: new Date(), updatedAt: new Date() });
    expect(await list(null)).toEqual(['Eski']);
    expect(await total(null)).toBe(1);
    const [old] = await comments.getParagraphComments(chapter.id, 0, null);
    expect(old).toMatchObject({ visibility: 'PUBLIC', isSpoiler: false });
  });

  test('a private comment cannot be liked by someone who cannot see it', async () => {
    const secret = await privately([ana]);
    expect(await reason(comments.toggleParagraphCommentLike(secret.id, outsider.id))).toContain('bulunamadı');
    expect(await reason(comments.toggleParagraphCommentLike(secret.id, ana.id))).toBeNull();
    expect(await ParagraphComment.countDocuments({ likedBy: ana._id })).toBe(1);
  });
});

describe('writing a private comment', () => {
  test.each([
    ['someone who is not followed', () => privately([outsider]), 'Yalnızca takip ettiğiniz'],
    ['more than ten people', () => post(me, { visibility: 'PRIVATE', recipientIds: Array.from({ length: 11 }, (_, index) => String(index).padStart(24, 'a')) }), 'En fazla 10'],
  ])('refuses %s', async (_, attempt, message) => {
    expect(await reason(attempt())).toContain(message);
    expect(await ParagraphComment.countDocuments()).toBe(0);
  });

  test('refuses a blocked person', async () => {
    await blocks.blockUser(me.id, bora.id);
    expect(await reason(privately([bora]))).toContain('Yalnızca takip ettiğiniz');
  });

  test('a public comment ignores any people sent along and keeps the spoiler flag', async () => {
    const saved = await post(me, { recipientIds: [String(ana._id)], isSpoiler: true });
    expect(saved).toMatchObject({ visibility: 'PUBLIC', isSpoiler: true });
    expect(saved.visibleTo).toHaveLength(0);
    expect(await list(outsider)).toEqual(['Yorum']);
  });

  test('tags in a private comment only notify the people who can see it', async () => {
    await privately([ana], { content: 'Bak @ana ve @bora ve @dis' });
    const notified = await Notification.find().lean();
    expect(notified.map(notice => String(notice.userId))).toEqual([String(ana._id)]);
  });

  test('tags in a public comment still notify everyone tagged', async () => {
    await post(me, { content: 'Bak @ana ve @dis' });
    expect(await Notification.countDocuments()).toBe(2);
  });
});

describe('through GraphQL', () => {
  const run = (source, variables, user) => graphql({ schema, source, variableValues: variables, contextValue: { user } });
  const add = `mutation($b: ID!, $c: ID!, $v: ParagraphCommentVisibility, $r: [ID!], $s: Boolean) {
    addParagraphComment(bookId: $b, chapterId: $c, paragraphIndex: 0, content: "Merhaba", visibility: $v, recipientIds: $r, isSpoiler: $s) { id visibility isSpoiler visibleTo { username } } }`;

  test('the author sees who it was shared with, nobody else does', async () => {
    const made = await run(add, { b: book.id, c: chapter.id, v: 'PRIVATE', r: [String(ana._id)], s: true }, me);
    expect(made.errors).toBeUndefined();
    expect(made.data.addParagraphComment).toMatchObject({ visibility: 'PRIVATE', isSpoiler: true, visibleTo: [{ username: 'ana' }] });
    const read = 'query($c: ID!) { getParagraphComments(chapterId: $c, paragraphIndex: 0) { visibility isSpoiler visibleTo { username } } }';
    expect((await run(read, { c: chapter.id }, me)).data.getParagraphComments).toEqual([{ visibility: 'PRIVATE', isSpoiler: true, visibleTo: [{ username: 'ana' }] }]);
    expect((await run(read, { c: chapter.id }, ana)).data.getParagraphComments).toEqual([{ visibility: 'PRIVATE', isSpoiler: true, visibleTo: [] }]);
    expect((await run(read, { c: chapter.id }, outsider)).data.getParagraphComments).toEqual([]);
  });

  test('leaving the new arguments out still posts a public comment', async () => {
    const made = await run(add, { b: book.id, c: chapter.id }, me);
    expect(made.data.addParagraphComment).toMatchObject({ visibility: 'PUBLIC', isSpoiler: false, visibleTo: [] });
  });
});
