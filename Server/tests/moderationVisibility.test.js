import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Comment from '../src/models/comment.js';
import ParagraphComment from '../src/models/paragraphComment.js';
import Quote from '../src/models/quote.js';
import QuoteComment from '../src/models/quoteComment.js';
import Session from '../src/models/session.js';
import SessionEntry from '../src/models/sessionEntry.js';
import PrintedBookReading from '../src/models/printedBookReading.js';
import Conversation from '../src/models/conversation.js';
import Message from '../src/models/message.js';
import { findRepliesByParentId } from '../src/services/commentService.js';
import { getSocialShare } from '../src/services/socialShareService.js';
import { normalizeText } from '../src/services/quoteService.js';

// Every place that lists, counts or opens a short text must hide it from others while it is under review.
jest.setTimeout(60000);
const SECRET = 'Bekletilen gizli metin burada duruyor';
let writer, reader, admin, book, printed, chapter, room, conversation, records;
beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);

beforeEach(async () => {
  [writer, reader, admin] = await User.create(['writer', 'reader', 'admin'].map(username => ({ username, fullName: username, email: `${username}@test.com`, password: 'hash', role: username === 'admin' ? 'ADMIN' : 'USER' })));
  [book, printed] = await Book.create([{ title: 'Dijital', authorId: reader.id, status: 'WRITING', digitalStatus: 'PUBLISHED', imageUrl: 'https://example.com/a.jpg', description: 'x' },
    { title: 'Basili', kind: 'PRINTED', publicationStatus: 'APPROVED', status: 'PUBLISHED', submittedBy: reader.id, pageCount: 100, imageUrl: 'https://example.com/b.jpg', description: 'x' }]);
  chapter = await Chapter.create({ title: 'Bir', bookId: book.id, authorId: reader.id, content: '<p>Metin</p>' });
  room = await Session.create({ title: 'Oda', type: 'OPEN', createdBy: reader.id });
  const quoteData = { text: SECRET, normalizedText: normalizeText(SECRET), bookId: book.id, chapterId: chapter.id };
  const [quote, openQuote] = await Quote.create([{ ...quoteData, userId: writer.id }, { ...quoteData, text: 'Baska', normalizedText: 'baska', userId: reader.id }]);
  const parent = await Comment.create({ userId: reader.id, bookId: book.id, content: 'Ana yorum' });
  const reply = await Comment.create({ userId: writer.id, bookId: book.id, content: SECRET, parentId: parent.id });
  await Comment.updateOne({ _id: parent.id }, { replies: [reply._id] });
  conversation = await Conversation.create({ participants: [writer.id, reader.id] });
  await Message.create({ conversationId: conversation.id, senderId: writer.id, type: 'QUOTE', attachedQuoteId: quote.id });
  records = {
    parent, reply, quote, openQuote,
    comment: await Comment.create({ userId: writer.id, bookId: book.id, content: SECRET }),
    paragraph: await ParagraphComment.create({ userId: writer.id, bookId: book.id, chapterId: chapter.id, paragraphIndex: 0, content: SECRET }),
    // Someone else's repost carries a copy of the quoted text.
    repost: await Quote.create({ ...quoteData, userId: reader.id, isRepost: true, originalQuoteId: quote.id }),
    quoteComment: await QuoteComment.create({ userId: writer.id, quoteId: openQuote.id, content: SECRET }),
    entry: await SessionEntry.create({ userId: writer.id, sessionId: room.id, content: SECRET }),
    reading: await PrintedBookReading.create({ userId: writer.id, bookId: printed.id, rating: 4, review: SECRET }),
  };
});
const hold = () => Promise.all([[Comment, 'comment'], [Comment, 'reply'], [ParagraphComment, 'paragraph'], [Quote, 'quote'], [QuoteComment, 'quoteComment'], [SessionEntry, 'entry'], [PrintedBookReading, 'reading']]
  .map(([model, key]) => model.updateOne({ _id: records[key]._id }, { moderationState: 'HELD' })));
const run = (source, user) => graphql({ schema, source, contextValue: { user, User, Book, Chapter, Comment } });
const shows = async (source, user) => JSON.stringify(await run(source, user)).includes(SECRET);

// name, query, whether the writer keeps seeing the text
const readPoints = [
  ['book comments', () => `{ getCommentsByBookId(bookId: "${book.id}") { content } }`, true],
  ['one comment', () => `{ getCommentById(id: "${records.comment.id}") { content } }`, true],
  ['one reply', () => `{ getCommentById(id: "${records.reply.id}") { content } }`, true],
  ['comments of a person', () => `{ getCommentsByUserId(userId: "${writer.id}") { content } }`, true],
  ['all comments', () => '{ getAllComments { content } }', true],
  ['comments on the book record', () => `{ getBookById(id: "${book.id}") { comments { content } } }`, true],
  ['paragraph comments', () => `{ getParagraphComments(chapterId: "${chapter.id}", paragraphIndex: 0) { content } }`, true],
  ['quotes of a book', () => `{ getQuotesByBook(bookId: "${book.id}") { text } }`, true],
  ['quote page of a book', () => `{ getBookQuotes(bookId: "${book.id}") { items { text } } }`, false],
  ['quotes of a person', () => `{ getQuotesByUser(userId: "${writer.id}") { text } }`, true],
  ['reposts of the quote', () => `{ getQuotesByUser(userId: "${reader.id}") { text originalQuote { text } } }`, false],
  ['quote feed', () => '{ getQuotesFeed(limit: 20, offset: 0, sortBy: "newest") { text } }', false],
  ['quote search', () => '{ searchQuotes(query: "gizli metin", limit: 20, offset: 0) { text } }', false],
  ['duplicate check', () => `{ checkQuoteExists(text: "${SECRET}", bookId: "${book.id}") { exists quote { text } } }`, false],
  ['one quote', () => `{ getQuoteById(id: "${records.quote.id}") { text } }`, false],
  ['share card of the quote', () => `{ getSocialShare(type: QUOTE, id: "${records.quote.id}") { description } }`, false],
  ['share card of a repost', () => `{ getSocialShare(type: QUOTE, id: "${records.repost.id}") { description } }`, false],
  ['quote comments', () => `{ getQuoteComments(quoteId: "${records.openQuote.id}") { content } }`, true],
  ['room entries', () => `{ getSessionEntries(sessionId: "${room.id}") { content } }`, true],
  ['one room entry', () => `{ getSessionEntry(sessionId: "${room.id}", entryId: "${records.entry.id}") { content } }`, true],
  ['printed book reviews', () => `{ getPrintedReadings(userId: "${writer.id}") { items { review } } }`, true],
];
test.each(readPoints)('%s: others never see a text under review', async (_, query, writerKeeps) => {
  expect(await shows(query(), reader)).toBe(true);
  expect(await shows(query(), null)).toBe(true);
  await hold();
  expect(await shows(query(), reader)).toBe(false);
  expect(await shows(query(), null)).toBe(false);
  expect(await shows(query(), admin)).toBe(false);
  if (writerKeeps) expect(await shows(query(), writer)).toBe(true);
});

test('a quote attached to a private message disappears with the quote', async () => {
  const query = `{ getMessages(conversationId: "${conversation.id}") { attachedQuote { text } } }`;
  expect(await shows(query, reader)).toBe(true);
  await hold();
  expect(await shows(query, reader)).toBe(false);
});

const stat = (share, label) => share.stats.find(item => item.label === label)?.value ?? 0;
const counts = {
  'book comment count': async user => (await run(`{ getBookById(id: "${book.id}") { commentCount } }`, user)).data.getBookById.commentCount,
  'paragraph comment count': async user => (await run(`{ getParagraphCommentCounts(chapterId: "${chapter.id}") { count } }`, user)).data.getParagraphCommentCounts.reduce((sum, item) => sum + item.count, 0),
  'quote total of a book': async user => (await run(`{ getBookQuotes(bookId: "${book.id}") { total } }`, user)).data.getBookQuotes.total,
  'comment count of a quote': async user => (await run(`{ getQuoteById(id: "${records.openQuote.id}") { commentCount } }`, user)).data.getQuoteById.commentCount,
  'printed review total': async user => (await run(`{ getPrintedReadings(userId: "${writer.id}") { total } }`, user)).data.getPrintedReadings.total,
  'comments on the book share image': async () => stat(await (await getSocialShare('BOOK', book.id)).card(), 'yorum'),
  'quotes on the book share image': async () => stat(await (await getSocialShare('BOOK', book.id)).card(), 'alıntı'),
  'quotes on the profile share image': async () => stat(await (await getSocialShare('PROFILE', writer.id)).card(), 'alıntı'),
  'replies of a comment': async () => (await findRepliesByParentId(await Comment.findById(records.parent.id))).length,
};
test.each(Object.entries(counts))('%s: a text under review is not counted', async (name, count) => {
  const before = await count(reader);
  await hold();
  expect(before - await count(reader)).toBe(name.startsWith('book comment count') || name.startsWith('comments on') ? 2 : 1);
});

test('the book catalogue does not find a book by a held quote', async () => {
  const { getBookFeed } = await import('../src/services/bookCatalogService.js');
  const search = async () => JSON.stringify(await getBookFeed({ search: 'gizli metin' }));
  expect(await search()).toContain('Dijital');
  await Quote.deleteOne({ _id: records.repost._id });
  await hold();
  expect(await search()).not.toContain('Dijital');
});

const actions = {
  'like a comment': () => `mutation { toggleCommentLike(commentId: "${records.comment.id}") { id } }`,
  'reply to a comment': () => `mutation { replyToComment(bookId: "${book.id}", content: "Selam", parentCommentId: "${records.comment.id}") { id content } }`,
  'like a paragraph comment': () => `mutation { toggleParagraphCommentLike(id: "${records.paragraph.id}") { id } }`,
  'like a quote': () => `mutation { toggleQuoteLike(id: "${records.quote.id}") { id } }`,
  'repost a quote': () => `mutation { repostQuote(originalQuoteId: "${records.quote.id}") { id text } }`,
  'comment on a quote': () => `mutation { addQuoteComment(quoteId: "${records.quote.id}", content: "Selam") { id } }`,
  'like a quote comment': () => `mutation { toggleQuoteCommentLike(id: "${records.quoteComment.id}") { id content } }`,
  'like a room entry': () => `mutation { toggleSessionEntryLike(entryId: "${records.entry.id}") { id content } }`,
  'report it again': () => `mutation { reportContent(targetType: COMMENT, targetId: "${records.comment.id}", reason: SPAM) { alreadyReported } }`,
};
test.each(Object.entries(actions))('others cannot %s while it is under review', async (_, mutation) => {
  await hold();
  const result = await run(mutation(), reader);
  expect(result.errors).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain(SECRET);
});
test('sharing the same passage again neither fails nor reveals the held quote', async () => {
  await hold();
  await Quote.deleteOne({ _id: records.repost._id });
  const result = await run(`mutation { createQuote(text: "${SECRET}", bookId: "${book.id}", chapterId: "${chapter.id}") { id } }`, reader);
  expect(result.errors).toBeUndefined();
});
test('only the writer is told that the text is under review', async () => {
  await hold();
  const own = await run(`{ getCommentById(id: "${records.comment.id}") { underReview } }`, writer);
  expect(own.data.getCommentById.underReview).toBe(true);
  expect((await run(`{ getCommentById(id: "${records.parent.id}") { underReview } }`, writer)).data.getCommentById.underReview).toBe(false);
});
