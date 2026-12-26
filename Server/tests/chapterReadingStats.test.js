import { jest } from '@jest/globals';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { connect, clearDatabase, closeDatabase, getTestDatabaseUri } from './db.js';
import mongoose from 'mongoose';
import User from '../src/models/user.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Notification from '../src/models/notification.js';
import ReadingProgress from '../src/models/readingProgress.js';
import ReadingSession from '../src/models/readingSession.js';
import ChapterReaderStat from '../src/models/chapterReaderStat.js';
import ChapterDailyStat from '../src/models/chapterDailyStat.js';
import { startReadingSession, reportReadingTime } from '../src/services/readingService.js';
import { initializeScores } from '../src/services/scoreService.js';
import { initializeChapterStats, recordChapterReading } from '../src/services/chapterReadingStats.js';
import { backfillChapterStats } from '../src/scripts/backfillChapterStats.js';

jest.setTimeout(30000);
let author, admin, readers, book, chapters;
beforeAll(async () => { await connect(); await Promise.all([initializeScores(), ReadingSession.init(), initializeChapterStats()]); });
afterAll(closeDatabase);
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });
beforeEach(async () => {
  const make = (username, extra) => User.create({ username, fullName: username, email: `${username}@example.test`, password: 'hash', ...extra });
  [author, admin, ...readers] = await Promise.all([make('yazar'), make('yonetici', { role: 'ADMIN' }), ...Array.from({ length: 6 }, (_, i) => make(`okur${i}`))]);
  book = await Book.create({ title: 'Roman', authorId: author.id, status: 'WRITING' });
  chapters = await Chapter.create([0, 1, 2].map(i => ({ title: `Bölüm ${i}`, bookId: book.id, authorId: author.id, content: '<p>Okunabilir bölüm metni.</p>', createdAt: new Date(1700000000000 + i * 1000) })));
});
const start = async (user, chapter = chapters[0]) => (await startReadingSession(user, book.id, chapter.id)).sessionId;
const advance = (user, seconds) => ReadingSession.updateMany({ userId: user.id }, [{ $set: {
  lastHeartbeatAt: { $subtract: ['$lastHeartbeatAt', seconds * 1000] }, expiresAt: { $subtract: ['$expiresAt', seconds * 1000] },
} }], { updatePipeline: true }).exec();
const report = (user, sessionId, sequence, seconds, chapter = chapters[0]) => reportReadingTime(user, { sessionId, sequence, seconds, chapterId: chapter.id });
async function read(user, seconds, chapter = chapters[0]) {
  const token = await start(user, chapter); await advance(user, seconds);
  return report(user, token, 1, seconds, chapter);
}

test('accepted time is added per chapter, once per packet, and a reader counts once per day', async () => {
  const token = await start(readers[0]);
  await advance(readers[0], 15); await report(readers[0], token, 1, 15);
  await advance(readers[0], 20); await report(readers[0], token, 2, 20);
  await report(readers[0], token, 2, 20);
  await advance(readers[0], 10); await report(readers[0], token, 3, 10, chapters[1]);
  await read(readers[1], 30);
  const stats = await ChapterReaderStat.find({ userId: readers[0].id }).sort({ seconds: -1 }).lean();
  expect(stats.map(stat => [String(stat.chapterId), stat.seconds, stat.estimated])).toEqual([[chapters[0].id, 35, false], [chapters[1].id, 10, false]]);
  expect(stats[0].firstReadAt < stats[0].lastReadAt).toBe(true);
  const days = await ChapterDailyStat.find().sort({ seconds: -1 }).lean();
  expect(days.map(day => [String(day.chapterId), String(day.bookId), day.seconds, day.readerCount])).toEqual([[chapters[0].id, book.id, 65, 2], [chapters[1].id, book.id, 10, 1]]);
});

test('a new Istanbul day starts a new daily record and counts the returning reader again', async () => {
  const add = now => recordChapterReading({ userId: readers[0]._id, bookId: book._id, chapterId: chapters[0]._id, seconds: 15, now: new Date(now) });
  await add('2026-10-25T20:59:00Z'); await add('2026-10-25T21:01:00Z'); await add('2026-10-25T21:30:00Z');
  const days = await ChapterDailyStat.find().sort({ day: 1 }).lean();
  expect(days.map(day => [day.day.toISOString(), day.seconds, day.readerCount])).toEqual([['2026-10-24T21:00:00.000Z', 15, 1], ['2026-10-25T21:00:00.000Z', 30, 1]]);
  expect(await ChapterReaderStat.findOne().lean()).toMatchObject({ seconds: 45, firstReadAt: new Date('2026-10-25T20:59:00Z'), lastReadAt: new Date('2026-10-25T21:30:00Z') });
});

test('rejected packets leave no statistics', async () => {
  const token = await start(readers[0]);
  await expect(report(readers[0], token, 1, 60)).rejects.toMatchObject({ extensions: { code: 'READING_TOO_FAST' } });
  await advance(readers[0], 15);
  await expect(report(readers[0], token, 2, 15)).rejects.toThrow('sırayla');
  expect(await ChapterReaderStat.countDocuments()).toBe(0);
  expect(await ChapterDailyStat.countDocuments()).toBe(0);
});

test('statistics and points commit or roll back together', async () => {
  const token = await start(readers[0]); await advance(readers[0], 60);
  jest.spyOn(Notification, 'create').mockRejectedValueOnce(new Error('notification unavailable'));
  await expect(report(readers[0], token, 1, 60)).rejects.toThrow('notification unavailable');
  expect(await ChapterReaderStat.countDocuments()).toBe(0);
  jest.spyOn(ChapterDailyStat, 'updateOne').mockImplementationOnce(() => { throw new Error('stats unavailable'); });
  await expect(report(readers[0], token, 1, 60)).rejects.toThrow('stats unavailable');
  expect((await ReadingSession.findOne({ userId: readers[0].id })).sequence).toBe(0);
  expect((await report(readers[0], token, 1, 60)).score.totalPoints).toBe(1);
  expect((await ChapterReaderStat.findOne()).seconds).toBe(60);
});

test('simultaneous first readers of a chapter are all counted', async () => {
  const tokens = await Promise.all(readers.map(user => start(user)));
  await Promise.all(readers.map(user => advance(user, 15)));
  await Promise.all(readers.map((user, i) => report(user, tokens[i], 1, 15)));
  expect(await ChapterDailyStat.find().lean()).toEqual([expect.objectContaining({ seconds: 90, readerCount: 6 })]);
  expect(await ChapterReaderStat.countDocuments()).toBe(6);
});

test('the author and hidden chapter previews earn points as before but are not readership', async () => {
  expect((await read(author, 60)).earnedPoints).toBe(1);
  await Chapter.updateOne({ _id: chapters[1]._id }, { isHidden: true });
  expect((await read(admin, 15, chapters[1])).acceptedSeconds).toBe(15);
  expect(await ChapterReaderStat.countDocuments()).toBe(0);
  expect(await ChapterDailyStat.countDocuments()).toBe(0);
});

describe('backfill', () => {
  const progress = (user, completed, last) => ReadingProgress.create({ userId: user.id, bookId: book.id, completedChapters: completed.map(chapter => chapter.id), lastChapterId: last?.id });

  test('a dry run reports without writing; applying marks every record as an estimate and can be repeated', async () => {
    await progress(readers[0], [chapters[0], chapters[1]], chapters[1]);
    await progress(readers[1], [chapters[0]], chapters[2]);
    expect(await backfillChapterStats()).toEqual({ mode: 'dry-run', progressRecords: 2, reachedChapters: 4, estimatedRecords: 4 });
    expect(await ChapterReaderStat.countDocuments()).toBe(0);
    expect((await backfillChapterStats({ apply: true })).estimatedRecords).toBe(4);
    expect((await backfillChapterStats({ apply: true })).estimatedRecords).toBe(0);
    const stats = await ChapterReaderStat.find().lean();
    expect(stats).toHaveLength(4);
    expect(stats.every(stat => stat.estimated === true && stat.seconds === 0 && !stat.firstReadAt && !stat.lastReadAt)).toBe(true);
    expect(await ChapterDailyStat.countDocuments()).toBe(0);
  });

  test('measured records are kept, and later reading turns an estimate into a measurement', async () => {
    await read(readers[0], 30);
    await progress(readers[0], [chapters[0], chapters[1]], chapters[1]);
    expect((await backfillChapterStats({ apply: true })).estimatedRecords).toBe(1);
    expect(await ChapterReaderStat.findOne({ chapterId: chapters[0].id }).lean()).toMatchObject({ seconds: 30, estimated: false });
    await read(readers[0], 15, chapters[1]);
    const measured = await ChapterReaderStat.findOne({ chapterId: chapters[1].id }).lean();
    expect(measured).toMatchObject({ seconds: 15, estimated: false, firstReadAt: expect.any(Date) });
    expect((await ChapterDailyStat.findOne({ chapterId: chapters[1].id })).readerCount).toBe(1);
  });

  test('authors, deleted accounts, foreign, hidden and removed chapters are skipped', async () => {
    const foreign = await Chapter.create({ title: 'Yabancı', bookId: new mongoose.Types.ObjectId(), authorId: author.id, content: 'Metin' });
    await Chapter.updateOne({ _id: chapters[1]._id }, { isHidden: true });
    await Chapter.updateOne({ _id: chapters[2]._id }, { isDeleted: true });
    await User.updateOne({ _id: readers[1]._id }, { isDeleted: true });
    await progress(author, [chapters[0]], chapters[0]);
    await progress(readers[0], [chapters[1], chapters[2], foreign]);
    await progress(readers[1], [chapters[0]], chapters[0]);
    expect(await backfillChapterStats({ apply: true })).toMatchObject({ progressRecords: 3, reachedChapters: 0, estimatedRecords: 0 });
  });

  test('the command needs an explicit database and writes only with --apply', async () => {
    const run = (args, uri) => promisify(execFile)(process.execPath, ['src/scripts/backfillChapterStats.js', ...args], { cwd: new URL('..', import.meta.url), env: { PATH: process.env.PATH, ...(uri && { CHAPTER_STATS_MONGO_URI: uri }) } });
    await expect(run([])).rejects.toMatchObject({ stderr: expect.stringContaining('CHAPTER_STATS_MONGO_URI') });
    await expect(run(['--database', 'betik'], 'mongodb://db.example.test/')).rejects.toMatchObject({ stderr: expect.stringContaining('--allow-remote') });
    await progress(readers[0], [chapters[0]], chapters[0]);
    const { stdout } = await run(['--database', mongoose.connection.name], getTestDatabaseUri());
    expect(JSON.parse(stdout)).toMatchObject({ mode: 'dry-run', estimatedRecords: 1 });
    expect(await ChapterReaderStat.countDocuments()).toBe(0);
  });
});
