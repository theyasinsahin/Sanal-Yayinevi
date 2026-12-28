import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member } from './subscriptionFixtures.js';
import { adult, finishedBook, ok, openPublishing, partner, run } from './publishingFixtures.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ReadingProgress from '../src/models/readingProgress.js';
import ReadingSession from '../src/models/readingSession.js';
import Session from '../src/models/session.js';
import * as entitlements from '../src/services/entitlementService.js';
import * as scores from '../src/services/scoreService.js';
import { updateDigitalStatus } from '../src/services/bookPublicationService.js';
import { createSharedHighlight, getSharedHighlights } from '../src/services/sharedHighlightService.js';
import { createQuote } from '../src/services/quoteService.js';
import { getRecommendations } from '../src/services/recommendationService.js';
import { recordReadingDay } from '../src/services/readingDays.js';
import { yearInReview } from '../src/services/yearInReviewService.js';
import { bookReaderTotals } from '../src/services/readingShelfService.js';
import { startReadingSession, reportReadingTime } from '../src/services/readingService.js';
import { addSessionEntry } from '../src/services/sessionService.js';

// What no package may ever lock. Runs with subscriptions on sale and members who have no package at all.
let author, reader, book, chapter;
beforeAll(async () => { process.env.SUBSCRIPTIONS_ENABLED = 'true'; await connect(); await scores.initializeScores(); await ReadingSession.init(); });
afterAll(async () => { delete process.env.SUBSCRIPTIONS_ENABLED; await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => {
  [author, reader] = [await member(), await member()];
  book = await Book.create({ title: 'Roman', description: 'Açıklama', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED' });
  chapter = await Chapter.create({ title: 'Bölüm', bookId: book._id, authorId: author._id, content: '<p>Gece uzundu ve kimse uyumuyordu.</p>' });
  expect((await entitlements.list(reader._id)).size).toBe(0);
});

test('reading a chapter', async () => {
  const result = await graphql({ schema, source: `{ getChapterById(id:"${chapter.id}") { title content } }`, contextValue: { user: reader, Book, Chapter } });
  expect(result.errors).toBeUndefined();
  expect(result.data.getChapterById.content).toContain('uyumuyordu');
});

test('publishing any number of books', async () => {
  for (let number = 0; number < 4; number++) {
    const draft = await Book.create({ title: `Kitap ${number}`, authorId: author._id, status: 'DRAFT' });
    await Chapter.create({ title: 'Bölüm', bookId: draft._id, authorId: author._id, content: '<p>Metin.</p>' });
    expect((await updateDigitalStatus({ user: author }, { bookId: draft.id, status: 'PUBLISHED' })).digitalStatus).toBe('PUBLISHED');
  }
});

test('sharing public and private quotes', async () => {
  for (const visibility of ['PUBLIC', 'PRIVATE']) expect(await createQuote(reader._id, { text: 'Gece uzundu', bookId: book.id, chapterId: chapter.id, visibility })).toBeTruthy();
});

test('reading points, badges and the leaderboard', async () => {
  const { sessionId } = await startReadingSession(reader, book.id, chapter.id);
  await ReadingSession.updateMany({}, [{ $set: { lastHeartbeatAt: { $subtract: ['$lastHeartbeatAt', 60000] } } }], { updatePipeline: true });
  expect((await reportReadingTime(reader, { sessionId, sequence: 1, seconds: 60, chapterId: chapter.id })).earnedPoints).toBe(1);
  expect((await scores.getLeaderboard('weekly')).map(row => row.user.id)).toContain(reader.id);
});

test('simple recommendations', async () => {
  expect(Array.isArray((await getRecommendations(reader._id, { limit: 5 })).items ?? await getRecommendations(reader._id, { limit: 5 }))).toBe(true);
});

test('the author sees how many people read and finished the book', async () => {
  await ReadingProgress.create({ userId: reader._id, bookId: book._id, isCompleted: true, completedChapters: [chapter._id] });
  expect(await bookReaderTotals({ user: author }, { bookId: book.id })).toEqual({ total: 1, finished: 1 });
});

test('writing in a room', async () => {
  const room = await Session.create({ title: 'Oda', type: 'OPEN', createdBy: author._id });
  expect((await addSessionEntry(reader._id, room.id, 'Merhaba')).content).toContain('Merhaba');
});

test('seeing a line somebody shared with you', async () => {
  author.following = [reader._id]; await author.save();
  await createSharedHighlight(author.id, { chapterId: chapter.id, recipientIds: [reader.id], anchor: { paragraphIndex: 0, start: 5, end: 11, text: 'uzundu', prefix: 'Gece ', suffix: ' ve kimse uyumuyordu.' } });
  expect(await getSharedHighlights(chapter.id, reader)).toHaveLength(1);
});

test('saying "Basılmasını istiyorum", and answering an offer from a publisher', async () => {
  const close = openPublishing();
  try {
    const writer = await adult(), { book: finished } = await finishedBook(writer), { user: editor } = await partner();
    expect((await ok(run(`mutation { setPrintInterest(bookId: "${finished.id}", interested: true) { printInterest { count mine } } }`, reader))).setPrintInterest.printInterest).toEqual({ count: 1, mine: true });
    const { sendPublisherOffer: { id } } = await ok(run(`mutation { sendPublisherOffer(bookId: "${finished.id}", dealType: TRADITIONAL, validDays: 10, terms: { royaltyPercent: 10, advance: false, printRun: 1000, rightsYears: 2, ebookRights: false }) { id } }`, editor));
    expect((await ok(run('{ myPublisherOffers { total } }', writer))).myPublisherOffers.total).toBe(1);
    expect((await ok(run(`mutation { respondToOffer(id: "${id}", accept: true) { status } }`, writer))).respondToOffer.status).toBe('ACCEPTED_FOR_TALKS');
  } finally { close(); }
});

test('the year in review', async () => {
  for (const flag of ['YEAR_IN_REVIEW_ENABLED', 'READING_HISTORY_ENABLED']) process.env[flag] = 'true';
  try {
    await recordReadingDay({ userId: reader._id, bookId: book._id, chapterId: chapter._id, seconds: 600, now: new Date('2027-05-05T12:00:00Z') });
    expect((await yearInReview({ user: reader }, {}, { now: new Date('2027-12-27T12:00:00Z') })).data.minutes).toBe(10);
  } finally { for (const flag of ['YEAR_IN_REVIEW_ENABLED', 'READING_HISTORY_ENABLED']) delete process.env[flag]; }
});
