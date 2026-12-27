import { connect, clearDatabase, closeDatabase } from './db.js';
import { member } from './subscriptionFixtures.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ReadingDay from '../src/models/readingDay.js';
import ReadingSession from '../src/models/readingSession.js';
import UserScore from '../src/models/userScore.js';
import schema from '../src/graphql/schema.js';
import { resources } from '../src/services/adminResources.js';
import { initializeScores } from '../src/services/scoreService.js';
import { recordReadingDay } from '../src/services/readingDays.js';
import { reportReadingTime, startReadingSession } from '../src/services/readingService.js';
import { eraseLinkedRecords } from '../src/services/userService.js';

let author, reader, book, chapters;
beforeAll(async () => { await connect(); await Promise.all([initializeScores(), ReadingSession.init(), ReadingDay.init()]); });
afterAll(closeDatabase);
beforeEach(async () => {
  process.env.READING_HISTORY_ENABLED = 'true';
  [author, reader] = [await member(), await member()];
  book = await Book.create({ title: 'Roman', authorId: author._id, status: 'WRITING' });
  chapters = await Chapter.create([1, 2].map(number => ({ title: `Bölüm ${number}`, bookId: book._id, authorId: author._id, content: '<p>Okunabilir metin.</p>' })));
});
afterEach(async () => { delete process.env.READING_HISTORY_ENABLED; await clearDatabase(); });

async function read(user, seconds, chapter = chapters[0], repeat = 1) {
  const { sessionId } = await startReadingSession(user, book.id, chapter.id);
  await ReadingSession.updateOne({ userId: user._id }, { $set: { lastHeartbeatAt: new Date(Date.now() - seconds * 1000) } });
  for (let time = 0; time < repeat; time++) await reportReadingTime(user, { sessionId, sequence: 1, seconds, chapterId: chapter.id });
}

test('one record per reader, book and day; a repeated packet counts once', async () => {
  await read(reader, 30, chapters[0], 2);
  await read(reader, 20, chapters[1]);
  const days = await ReadingDay.find().lean();
  expect(days).toHaveLength(1);
  expect(days[0]).toMatchObject({ userId: reader._id, bookId: book._id, seconds: 50 });
  expect(days[0].chapterIds.map(String)).toEqual(chapters.map(chapter => chapter.id));
});

test('days change at midnight in Istanbul', async () => {
  const add = at => recordReadingDay({ userId: reader._id, bookId: book._id, chapterId: chapters[0]._id, seconds: 10, now: new Date(at) });
  await add('2026-12-31T20:59:00Z'); await add('2026-12-31T21:01:00Z');
  expect((await ReadingDay.find().sort('day').lean()).map(({ day, seconds }) => [day.toISOString(), seconds])).toEqual([['2026-12-30T21:00:00.000Z', 10], ['2026-12-31T21:00:00.000Z', 10]]);
});

test('switched off, nothing is written and points are still earned', async () => {
  delete process.env.READING_HISTORY_ENABLED;
  await read(reader, 60);
  expect(await ReadingDay.countDocuments()).toBe(0);
  expect((await UserScore.findOne({ userId: reader._id })).stats.minutesRead).toBe(1);
});

test('rereading your own book is not in your history', async () => {
  await read(author, 30);
  expect(await ReadingDay.countDocuments()).toBe(0);
});

test('kept for 14 months, deleted with the account, and out of reach of the API and the admin panel', async () => {
  await read(reader, 30); await read(author, 5);
  const indexes = await ReadingDay.collection.indexes();
  expect(indexes.find(index => index.expireAfterSeconds)).toMatchObject({ key: { day: 1 }, expireAfterSeconds: 426 * 86400 });
  await eraseLinkedRecords(reader._id);
  expect(await ReadingDay.countDocuments()).toBe(0);
  expect(schema.getType('ReadingDay')).toBeUndefined();
  expect(resources.has('ReadingDay')).toBe(false);
});
