import { jest } from '@jest/globals';
import { graphql } from 'graphql';
import express from 'express';
import { once } from 'node:events';
import { connect, clearDatabase, closeDatabase } from './db.js';

const sendMail = jest.fn();
jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail }, contactRecipient: () => 'test@example.test' }));
const { default: schema } = await import('../src/graphql/schema.js');
const { default: Badge } = await import('../src/models/badge.js');
const { default: Book } = await import('../src/models/book.js');
const { default: Genre } = await import('../src/models/genre.js');
const { default: PointEvent } = await import('../src/models/pointEvent.js');
const { default: ReadingDay } = await import('../src/models/readingDay.js');
const { default: SharedHighlight } = await import('../src/models/sharedHighlight.js');
const { default: Subscription } = await import('../src/models/subscription.js');
const { default: User } = await import('../src/models/user.js');
const { default: UserBadge } = await import('../src/models/userBadge.js');
const { default: UserScore } = await import('../src/models/userScore.js');
const { default: WeeklyReport } = await import('../src/models/weeklyReport.js');
const { default: JobRun } = await import('../src/models/jobRun.js');
const { recordReadingDay } = await import('../src/services/readingDays.js');
const { streaks, wholeMinutes } = await import('../src/services/readingRecap.js');
const { runDueJobs } = await import('../src/services/scheduler.js');
const { dayName, lastFinishedWeek, weeklyReport, weeklyReportSlot, runWeeklyReports } = await import('../src/services/weeklyReportService.js');
await import('../src/services/readerJobs.js');
const { default: reportRoutes } = await import('../src/routes/reportRoutes.js');
const { member, subscription } = await import('./subscriptionFixtures.js');

const at = value => new Date(`${value}+03:00`), WEEK = at('2027-01-04T00:00:00'), MONDAY = at('2027-01-11T09:00:00');
const flags = ['WEEKLY_REPORT_ENABLED', 'READING_HISTORY_ENABLED', 'SUBSCRIPTIONS_ENABLED'];
let reader, author, novel, poems, server, base;
beforeAll(async () => {
  for (const flag of flags) process.env[flag] = 'true';
  await connect(); await ReadingDay.init();
  server = express().use('/api/reports', reportRoutes).listen(0, '127.0.0.1'); await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/reports`;
}, 60000);
afterAll(async () => { for (const flag of flags) delete process.env[flag]; server.close(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => {
  sendMail.mockReset().mockResolvedValue({ accepted: ['x'] });
  [reader, author] = [await member(), await member({ fullName: 'Selin Yazar' })];
  await subscription(reader, 'READER', { currentPeriodStart: at('2027-01-01T00:00:00'), currentPeriodEnd: at('2099-02-01T00:00:00') });
  const [roman, siir] = await Genre.create([{ name: 'Roman', slug: 'roman' }, { name: 'Şiir', slug: 'siir' }]);
  novel = await Book.create({ title: 'Fener', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', genreIds: [roman._id, siir._id] });
  poems = await Book.create({ title: 'Kıyı', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', genreIds: [siir._id] });
});
let chapter = 0;
const read = (book, when, seconds, user = reader, chapterId = `${++chapter}`.padStart(24, 'c')) => recordReadingDay({ userId: user._id, bookId: book._id, chapterId, seconds, now: at(when) });
const points = (value, when, user = reader) => PointEvent.collection.insertOne({ userId: user._id, points: value, action: 'readMinute', createdAt: at(when) });
const line = (text, when, recipients = []) => SharedHighlight.collection.insertOne({ ownerId: reader._id, bookId: novel._id, chapterId: novel._id, recipients, createdAt: at(when), anchor: { text } });
const report = (now = MONDAY, week) => weeklyReport({ user: reader }, { week }, { now });

test('Sunday 23:59 belongs to the week, Monday 00:00 to the next', async () => {
  await read(novel, '2027-01-04T00:00:00', 60); await read(novel, '2027-01-10T23:59:59', 60);
  await read(novel, '2027-01-03T23:59:59', 600); await read(novel, '2027-01-11T00:00:00', 900);
  await points(1, '2027-01-04T00:00:00'); await points(2, '2027-01-10T23:59:59'); await points(50, '2027-01-11T00:00:00'); await points(7, '2027-01-03T23:59:59');
  expect(await report()).toMatchObject({ weekStart: WEEK, data: { minutes: 2, points: 3, activeDays: 2, chapters: 2, books: 1 }, previous: { minutes: 10, points: 7 } });
  expect((await report(at('2027-01-18T09:00:00'))).data.minutes).toBe(15);
});

test('the numbers of a seeded week are exact', async () => {
  // Fener has two genres: its 301 seconds are shared equally, and the whole adds up to what was read.
  await read(novel, '2027-01-05T21:00:00', 301); await read(poems, '2027-01-06T21:00:00', 120); await read(poems, '2027-01-08T08:00:00', 60);
  await read(poems, '2027-01-08T09:00:00', 60, await member());
  await read(novel, '2027-01-04T12:00:00', 0); await read(novel, '2027-01-03T12:00:00', 60);
  const friends = [author._id];
  await line('Kimseye', '2027-01-06T10:00:00'); await line('Bir kişiye', '2027-01-05T10:00:00', friends); await line('Geçen hafta', '2027-01-02T10:00:00', [...friends, reader._id]);
  const [low, high, close, far] = await Badge.create([['a', 100], ['b', 500], ['c', 30], ['d', 90]].map(([key, threshold], index) => ({ key, name: `Rozet ${key}`, description: 'x', icon: '⏱️', condition: { stat: index < 2 ? 'minutesRead' : index === 2 ? 'commentsCreated' : 'quotesCreated', threshold } })));
  await UserBadge.create([{ userId: reader._id, badgeId: low._id, earnedAt: at('2027-01-06T10:00:00') }]);
  await UserScore.create({ userId: reader._id, stats: { minutesRead: 420, commentsCreated: 29, quotesCreated: 10 } });
  expect((await report()).data).toEqual({
    minutes: 8, genres: [{ name: 'Şiir', minutes: 5 }, { name: 'Roman', minutes: 3 }], topBooks: [{ bookId: novel.id, minutes: 5, title: 'Fener' }, { bookId: poems.id, minutes: 3, title: 'Kıyı' }],
    books: 2, chapters: 4, finishedBooks: 0, activeDays: 4, streak: 1, longestStreak: 3, points: 0, lines: 2, badges: [{ name: 'Rozet a', icon: '⏱️' }],
    topLine: { text: 'Bir kişiye', bookId: novel.id, bookTitle: 'Fener', people: 1 },
    near: [{ name: 'Rozet c', icon: '⏱️', remaining: 1, unit: 'yorum' }, { name: 'Rozet b', icon: '⏱️', remaining: 80, unit: 'dakika okuma' }],
  });
  expect([high, close, far]).toHaveLength(3);
});

test('streaks count back over the week before, and minutes always add up', () => {
  const day = value => at(`2027-01-${value}T00:00:00`);
  expect(streaks(['01', '02', '03', '04', '05', '07'].map(day), WEEK)).toEqual({ longest: 2, current: 1 });
  expect(streaks(['02', '03', '04', '05'].map(day), WEEK)).toEqual({ longest: 2, current: 4 });
  expect(streaks([], WEEK)).toEqual({ longest: 0, current: 0 });
  expect(wholeMinutes([{ name: 'a', seconds: 50 }, { name: 'b', seconds: 50 }, { name: 'c', seconds: 50 }])).toEqual({ total: 2, rows: [{ name: 'a', minutes: 1 }, { name: 'b', minutes: 1 }, { name: 'c', minutes: 0 }] });
});

describe('the job', () => {
  const mails = () => sendMail.mock.calls.map(([message]) => message);
  test('is due from Monday 09:00, every hour until Wednesday ends, then once more', () => {
    expect(['2027-01-11T08:59:59', '2027-01-11T09:00:00', '2027-01-13T23:59:59', '2027-01-14T00:00:00', '2027-01-17T23:00:00'].map(when => weeklyReportSlot(at(when)))).toEqual([null, '2027-01-11T06', '2027-01-13T20', '2027-01-11-late', '2027-01-11-late']);
  });

  test('run twice, and on two servers at once, makes one record and one e-mail', async () => {
    await read(novel, '2027-01-05T21:00:00', 300);
    await Promise.all([runWeeklyReports({ now: MONDAY }), runWeeklyReports({ now: MONDAY })]);
    await runWeeklyReports({ now: at('2027-01-11T10:00:00') });
    expect(await WeeklyReport.find().lean()).toEqual([expect.objectContaining({ userId: reader._id, weekStart: WEEK, emailState: 'SENT' })]);
    expect(mails()).toHaveLength(1);
    expect(mails()[0]).toMatchObject({ to: reader.email, subject: 'Betik · Haftalık okuma karnen: 5 dakika', headers: { 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
  });

  test('goes through the scheduler', async () => {
    await read(novel, '2027-01-05T21:00:00', 300);
    expect(await runDueJobs({ now: at('2027-01-11T08:00:00'), only: ['weekly-reports'] })).toEqual([]);
    expect(await runDueJobs({ now: MONDAY, only: ['weekly-reports'] })).toEqual(['weekly-reports']);
    expect(await runDueJobs({ now: MONDAY, only: ['weekly-reports'] })).toEqual([]);
    expect(await JobRun.countDocuments()).toBe(1);
  });

  test('no activity means no e-mail; points without reading get the short one', async () => {
    await runWeeklyReports({ now: MONDAY });
    expect(await WeeklyReport.findOne().lean()).toMatchObject({ emailState: 'SKIPPED' });
    expect(mails()).toEqual([]);
    await WeeklyReport.deleteMany({});
    await points(5, '2027-01-06T10:00:00');
    await runWeeklyReports({ now: MONDAY });
    expect(mails()[0].subject).toBe('Betik · Bu haftanın kısa özeti');
    expect(mails()[0].html).not.toContain('<img');
  });

  test('a failed delivery is tried again in the next hour, but not after Wednesday', async () => {
    await read(novel, '2027-01-05T21:00:00', 300);
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    sendMail.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ accepted: [] });
    await runWeeklyReports({ now: MONDAY }); await runWeeklyReports({ now: at('2027-01-11T10:00:00') });
    expect(await WeeklyReport.findOne().lean()).toMatchObject({ emailState: 'PENDING' });
    await runWeeklyReports({ now: at('2027-01-13T10:00:00') });
    expect(await WeeklyReport.findOne().lean()).toMatchObject({ emailState: 'SENT' });
    await WeeklyReport.deleteMany({}); sendMail.mockClear();
    await runWeeklyReports({ now: at('2027-01-14T10:00:00') });
    expect(await WeeklyReport.findOne().lean()).toMatchObject({ emailState: 'SKIPPED', data: expect.objectContaining({ minutes: 5 }) });
    expect(sendMail).not.toHaveBeenCalled();
    quiet.mockRestore();
  });

  test('nobody without the package, with the e-mail switched off or an unconfirmed address is written to', async () => {
    await read(novel, '2027-01-05T21:00:00', 300); await read(novel, '2027-01-05T21:00:00', 300, author);
    await User.updateOne({ _id: reader._id }, { 'notificationSettings.emailWeeklyReport': false });
    await runWeeklyReports({ now: MONDAY });
    expect(await WeeklyReport.distinct('userId')).toEqual([reader._id]);
    await WeeklyReport.deleteMany({}); await User.updateOne({ _id: reader._id }, { 'notificationSettings.emailWeeklyReport': true, isVerified: false });
    await runWeeklyReports({ now: MONDAY });
    process.env.WEEKLY_REPORT_ENABLED = 'false';
    await User.updateOne({ _id: reader._id }, { isVerified: true }); await WeeklyReport.deleteMany({});
    try { await runWeeklyReports({ now: MONDAY }); } finally { process.env.WEEKLY_REPORT_ENABLED = 'true'; }
    expect(await WeeklyReport.countDocuments()).toBe(0);
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe('the page', () => {
  // Through GraphQL the service looks at the real clock.
  const LAST = lastFinishedWeek(new Date()), last = dayName(LAST), before = dayName(new Date(LAST.getTime() - 7 * 86400000));
  const run = (source, user = reader) => graphql({ schema, source, contextValue: { user } });
  const query = week => `{ weeklyReport(week: "${week}") { week minutes genres { name minutes } topBooks { bookId title } hasActivity previous { minutes } imageUrl near { name } } }`;
  test('needs the package for a new week, and shows ready ones afterwards', async () => {
    const refused = await run(query(last), author);
    expect(refused.errors[0].extensions).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'READER_WEEKLY_REPORT', plans: ['READER', 'BUNDLE'] });
    const { data, errors } = await run(query(last));
    expect(errors).toBeUndefined();
    expect(data.weeklyReport).toMatchObject({ week: last, minutes: 0, genres: [], hasActivity: false, previous: { minutes: 0 } });
    await Subscription.updateMany({}, { status: 'EXPIRED', open: false });
    expect((await run(query(last))).errors).toBeUndefined();
    expect((await run(query(before))).errors[0].extensions.code).toBe('ENTITLEMENT_REQUIRED');
    expect((await run('{ weeklyReportWeeks }')).data.weeklyReportWeeks).toEqual([last]);
    expect((await run('{ weeklyReportWeeks }', author)).data.weeklyReportWeeks).toEqual([]);
  });

  test('refuses a day that is not a Monday, an unfinished and a far away week', async () => {
    const message = (week, now = MONDAY) => report(now, week).then(() => null, error => error.message);
    expect(await message('2027-01-05')).toContain('pazartesi');
    expect(await message('bozuk')).toContain('pazartesi');
    expect(await message('2027-01-11')).toContain('hafta bitince');
    expect(await message('2025-01-06')).toContain('13 ay');
  });

  test('a book that is no longer open keeps its title and loses its link', async () => {
    await recordReadingDay({ userId: reader._id, bookId: novel._id, chapterId: novel._id, seconds: 300, now: new Date(LAST.getTime() + 86400000) });
    await Book.updateOne({ _id: novel._id }, { isDeleted: true });
    expect((await run(query(last))).data.weeklyReport.topBooks).toEqual([{ bookId: null, title: 'Fener' }]);
  });
});

test('the picture has a random address and the link in the e-mail switches it off after a click', async () => {
  await read(novel, '2027-01-05T21:00:00', 300);
  const { imageToken, unsubscribeToken } = await report();
  expect(`${imageToken}${unsubscribeToken}`).not.toContain(reader.id);
  const image = await fetch(`${base}/${imageToken}.png`);
  expect([image.status, image.headers.get('content-type'), image.headers.get('x-robots-tag')]).toEqual([200, 'image/png', 'noindex']);
  expect((await fetch(`${base}/${'a'.repeat(32)}.png`)).status).toBe(404);
  expect((await fetch(`${base}/${unsubscribeToken}.png`)).status).toBe(404);
  const wanted = async () => (await User.findById(reader._id).lean()).notificationSettings.emailWeeklyReport;
  expect(await (await fetch(`${base}/unsubscribe?token=${unsubscribeToken}`)).text()).toContain('E-postayı kapat');
  expect(await wanted()).toBe(true);
  expect((await fetch(`${base}/unsubscribe?token=${imageToken}`, { method: 'POST' })).status).toBe(404);
  expect(await wanted()).toBe(true);
  expect((await fetch(`${base}/unsubscribe?token=${unsubscribeToken}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' })).status).toBe(200);
  expect(await wanted()).toBe(false);
});
