import { graphql } from 'graphql';
import express from 'express';
import { once } from 'node:events';
import schema from '../src/graphql/schema.js';
import Badge from '../src/models/badge.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Genre from '../src/models/genre.js';
import JobRun from '../src/models/jobRun.js';
import Notification from '../src/models/notification.js';
import PointEvent from '../src/models/pointEvent.js';
import Quote from '../src/models/quote.js';
import ReadingProgress from '../src/models/readingProgress.js';
import SharedHighlight from '../src/models/sharedHighlight.js';
import User from '../src/models/user.js';
import UserBadge from '../src/models/userBadge.js';
import YearInReview from '../src/models/yearInReview.js';
import reportRoutes from '../src/routes/reportRoutes.js';
import '../src/services/readerJobs.js';
import { removeSampleYear, seedSampleYear } from '../src/scripts/seedYearInReview.js';
import { recordReadingDay } from '../src/services/readingDays.js';
import { runDueJobs } from '../src/services/scheduler.js';
import { eraseLinkedRecords } from '../src/services/userService.js';
import { editionOf, latestYear, runYearInReviews, yearInReview, yearInReviewSlot } from '../src/services/yearInReviewService.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';

const at = value => new Date(`${value}+03:00`), DECEMBER = at('2027-12-26T00:00:00'), JANUARY = at('2028-01-01T00:00:00');
const flags = ['YEAR_IN_REVIEW_ENABLED', 'READING_HISTORY_ENABLED'];
let reader, author, novel, server, base;
beforeAll(async () => {
  for (const flag of flags) process.env[flag] = 'true';
  await connect();
  server = express().use('/api/reports', reportRoutes).listen(0, '127.0.0.1'); await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/reports/yil`;
}, 60000);
afterAll(async () => { for (const flag of flags) delete process.env[flag]; server.close(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => {
  [reader, author] = [await member(), await member()];
  const roman = await Genre.create({ name: 'Roman', slug: 'roman' });
  novel = await Book.create({ title: 'Fener', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', genreIds: [roman._id] });
});
let chapter = 0;
const read = (when, seconds, user = reader, book = novel) => recordReadingDay({ userId: user._id, bookId: book._id, chapterId: `${++chapter}`.padStart(24, 'c'), seconds, now: at(when) });
const summary = (now, year, user = reader) => yearInReview({ user }, { year }, { now });
const refusal = promise => promise.then(() => null, error => error.extensions.code);
const quote = (text, when, extra = {}) => Quote.collection.insertOne({ text, normalizedText: text, userId: reader._id, bookId: novel._id, likedBy: [], isDeleted: false, isRepost: false, visibility: 'PUBLIC', createdAt: at(when), ...extra });

test('the year is counted in Istanbul: its first and last second belong to it', async () => {
  await read('2026-12-31T23:59:59', 600); await read('2027-01-01T00:00:00', 60); await read('2027-12-31T23:59:59', 120); await read('2028-01-01T00:00:00', 900);
  expect(await summary(JANUARY)).toMatchObject({ year: 2027, final: true, through: JANUARY, data: { minutes: 3, activeDays: 2, longestStreak: 1 } });
});

test('it opens on 26 December and not a second earlier; the first year is 2027', async () => {
  const before = new Date(DECEMBER - 1000);
  expect([latestYear(before), latestYear(DECEMBER), latestYear(JANUARY)]).toEqual([2026, 2027, 2027]);
  expect([editionOf(2026, at('2026-12-28T12:00:00')), editionOf(2027, before)]).toEqual([null, null]);
  expect(await refusal(summary(before))).toBe('NOT_FOUND'); expect(await refusal(summary(before, 2027))).toBe('NOT_FOUND');
  expect((await summary(DECEMBER)).final).toBe(false);
  expect(await refusal(summary(DECEMBER, 1900))).toBe('BAD_USER_INPUT');
});

test('the December edition is made again once when the year ends, with the same picture address', async () => {
  await read('2027-03-01T12:00:00', 600);
  const first = await summary(DECEMBER); await read('2027-12-27T12:00:00', 300);
  expect((await summary(at('2027-12-30T12:00:00'))).data.minutes).toBe(10);
  const last = await summary(JANUARY); expect(last).toMatchObject({ final: true, imageToken: first.imageToken, data: { minutes: 15 } });
  await read('2027-12-28T12:00:00', 600);
  expect((await summary(at('2028-02-01T12:00:00'))).data.minutes).toBe(15);
  // Later the reading days expire: the stored summary stays, a new one is not made from what is left.
  expect((await summary(at('2028-06-01T12:00:00'))).data.minutes).toBe(15);
  expect(await refusal(summary(at('2028-06-01T12:00:00'), 2027, author))).toBe('NOT_FOUND');
  expect(await YearInReview.countDocuments()).toBe(1);
});

test('the numbers of a seeded year are exact', async () => {
  for (const day of ['02-10', '02-11', '02-12', '07-01']) await read(`2027-${day}T20:00:00`, 1800);
  await PointEvent.collection.insertOne({ userId: reader._id, points: 40, action: 'readMinute', createdAt: at('2027-02-10T20:00:00') });
  await ReadingProgress.create({ userId: reader._id, bookId: novel._id, isCompleted: true, completedAt: at('2027-07-01T21:00:00'), completedChapters: [] });
  const badge = await Badge.create({ key: 'a', name: 'Rozet', description: 'x', icon: '⏱️', condition: { stat: 'minutesRead', threshold: 100 } });
  await UserBadge.create({ userId: reader._id, badgeId: badge._id, earnedAt: at('2027-07-01T21:00:00') });
  await SharedHighlight.collection.insertOne({ ownerId: reader._id, bookId: novel._id, chapterId: novel._id, recipients: [author._id], createdAt: at('2027-02-10T20:00:00'), anchor: { text: 'Çizdiğim satır' } });
  await quote('Az beğenilen', '2027-05-01T10:00:00'); await quote('Çok beğenilen', '2027-04-01T10:00:00', { likedBy: [author._id] }); await quote('Özel alıntım', '2027-06-01T10:00:00', { visibility: 'PRIVATE' });
  await quote('Dördüncü', '2027-01-05T10:00:00'); await quote('Geçen yıl', '2026-04-01T10:00:00', { likedBy: [author._id, reader._id] }); await quote('Silinen', '2027-04-01T10:00:00', { isDeleted: true, likedBy: [author._id] }); await quote('Paylaşım', '2027-04-01T10:00:00', { isRepost: true, likedBy: [author._id] });
  expect((await summary(JANUARY)).data).toMatchObject({
    minutes: 120, genres: [{ name: 'Roman', minutes: 120 }], topBooks: [{ bookId: novel.id, title: 'Fener', minutes: 120 }], books: 1, chapters: 4, finishedBooks: 1, activeDays: 4, longestStreak: 3, points: 40,
    badges: [{ name: 'Rozet', icon: '⏱️' }], topLine: { text: 'Çizdiğim satır', people: 1 }, author: null,
    quotes: [{ text: 'Çok beğenilen', likes: 1, bookId: novel.id, bookTitle: 'Fener' }, { text: 'Özel alıntım', likes: 0 }, { text: 'Az beğenilen', likes: 0 }],
  });
});

describe('an author', () => {
  test('sees how many people read them only from five readers on', async () => {
    await Chapter.create({ title: 'Bir', bookId: novel._id, authorId: author._id, content: '<p>x</p>', createdAt: at('2027-02-02T10:00:00') });
    const people = await Promise.all(Array.from({ length: 5 }, () => member()));
    for (const person of people.slice(0, 4)) await read('2027-05-05T10:00:00', 60, person);
    await read('2027-05-05T10:00:00', 60, author); // Their own reading does not count.
    expect((await summary(DECEMBER, 2027, author)).data.author).toEqual({ chapters: 1, readers: null, finished: null });
    await ReadingProgress.create({ userId: people[4]._id, bookId: novel._id, lastReadAt: at('2027-12-30T10:00:00'), isCompleted: true, completedAt: at('2027-12-30T10:00:00'), completedChapters: [] });
    expect((await summary(JANUARY, 2027, author)).data.author).toEqual({ chapters: 1, readers: 5, finished: 1 });
  });
  test('closed accounts are not counted', async () => {
    const people = await Promise.all(Array.from({ length: 5 }, () => member()));
    for (const person of people) await read('2027-05-05T10:00:00', 60, person);
    await User.updateOne({ _id: people[0]._id }, { isActive: false });
    expect((await summary(JANUARY, 2027, author)).data.author).toEqual({ chapters: 0, readers: null, finished: null });
  });
});

describe('the job', () => {
  test('prepares both editions once each, for readers and for authors who were read', async () => {
    await read('2027-05-05T10:00:00', 600); await member();
    for (const now of [at('2027-12-25T23:59:00'), DECEMBER, at('2027-12-28T10:00:00')]) await runDueJobs({ now, only: ['year-in-review'] });
    expect((await YearInReview.find().sort({ userId: 1 })).map(row => [String(row.userId), row.final]).sort()).toEqual([[reader.id, false], [author.id, false]].sort());
    await Promise.all([runDueJobs({ now: JANUARY, only: ['year-in-review'] }), runDueJobs({ now: JANUARY, only: ['year-in-review'] })]); await runYearInReviews({ now: at('2028-01-05T10:00:00') });
    expect(await YearInReview.countDocuments({ final: true })).toBe(2); expect(await YearInReview.countDocuments()).toBe(2);
    expect((await JobRun.find({ name: 'year-in-review' })).map(run => run.key).sort()).toEqual(['2027-december', '2027-final']);
  });
  test('tells each member once, on 26 December, and nobody without anything to show', async () => {
    const idle = await member(); await read('2027-05-05T10:00:00', 600);
    await runYearInReviews({ now: DECEMBER }); await runYearInReviews({ now: DECEMBER }); await runYearInReviews({ now: JANUARY });
    const sent = await Notification.find({ type: 'YEAR_IN_REVIEW' });
    expect(sent.map(row => String(row.userId)).sort()).toEqual([reader.id, author.id].sort()); expect(sent.some(row => String(row.userId) === idle.id)).toBe(false);
    expect(sent[0]).toMatchObject({ title: 'Sana bir sürprizimiz var', meta: { year: 2027 } });
  });
  test('while it is early only members with early access are told', () => onSale(async () => {
    delete process.env.YEAR_IN_REVIEW_ENABLED; process.env.EARLY_ACCESS_FEATURES = 'yearInReview';
    try {
      await subscription(reader, 'BUNDLE'); await read('2027-05-05T10:00:00', 600); await runYearInReviews({ now: DECEMBER });
      expect((await Notification.find({ type: 'YEAR_IN_REVIEW' })).map(row => String(row.userId))).toEqual([reader.id]);
    } finally { process.env.YEAR_IN_REVIEW_ENABLED = 'true'; delete process.env.EARLY_ACCESS_FEATURES; }
  }));
  test('takes no slot while the feature is closed, so opening it later still prepares everyone', async () => {
    delete process.env.YEAR_IN_REVIEW_ENABLED;
    try { expect(yearInReviewSlot(DECEMBER)).toBeNull(); await runYearInReviews({ now: DECEMBER }); } finally { process.env.YEAR_IN_REVIEW_ENABLED = 'true'; }
    expect(yearInReviewSlot(at('2027-12-29T10:00:00'))).toBe('2027-december'); expect(yearInReviewSlot(at('2028-03-01T00:00:00'))).toBeNull();
  });
});

describe('who sees what', () => {
  const FIELDS = 'year final hasActivity minutes topBooks { bookId title } quotes { text bookId } topLine { text } author { readers } imageUrl authorImageUrl';
  const ask = async user => graphql({ schema, source: `{ yearInReview(year: 2027) { ${FIELDS} } yearInReviewYears }`, contextValue: { user, User } });

  test('the page is the member’s own; a book that was withdrawn is not linked', async () => {
    await read('2027-05-05T10:00:00', 600); await quote('Özel alıntım', '2027-06-01T10:00:00', { visibility: 'PRIVATE' }); await summary(JANUARY); await summary(JANUARY, 2027, author);
    const mine = (await ask(reader)).data; expect(mine.yearInReviewYears).toEqual([2027]);
    expect(mine.yearInReview).toMatchObject({ hasActivity: true, minutes: 10, topBooks: [{ bookId: novel.id }], quotes: [{ text: 'Özel alıntım' }], authorImageUrl: null });
    expect(JSON.stringify((await ask(author)).data)).not.toContain('Özel');
    await novel.updateOne({ isDeleted: true });
    expect((await ask(reader)).data.yearInReview).toMatchObject({ topBooks: [{ bookId: null, title: 'Fener' }], quotes: [{ bookId: null }] });
    expect((await ask(null)).errors[0].extensions.code).toBe('UNAUTHENTICATED');
  });
  test('closed for everybody by default; early for Yerli members when it is listed', () => onSale(async () => {
    const yerli = await member(); await subscription(yerli, 'BUNDLE', { currentPeriodEnd: at('2099-01-01T00:00:00') });
    delete process.env.YEAR_IN_REVIEW_ENABLED;
    try {
      expect(await refusal(summary(JANUARY, 2027, yerli))).toBe('FEATURE_DISABLED');
      process.env.EARLY_ACCESS_FEATURES = 'yearInReview';
      expect(await refusal(summary(JANUARY))).toBe('ENTITLEMENT_REQUIRED'); expect((await summary(JANUARY, 2027, yerli)).year).toBe(2027);
    } finally { process.env.YEAR_IN_REVIEW_ENABLED = 'true'; delete process.env.EARLY_ACCESS_FEATURES; }
  }));
  test('the pictures open by their random address only, and the summary goes with the account', async () => {
    await read('2027-05-05T10:00:00', 600); const { imageToken } = await summary(JANUARY);
    const picture = await fetch(`${base}/${imageToken}/okur.png`);
    expect([picture.status, picture.headers.get('content-type'), picture.headers.get('x-robots-tag')]).toEqual([200, 'image/png', 'noindex']);
    for (const path of [`${imageToken}/yazar.png`, `${imageToken}/constructor.png`, `${'a'.repeat(32)}/okur.png`, 'x/okur.png']) expect((await fetch(`${base}/${path}`)).status).toBe(404);
    await eraseLinkedRecords(reader._id);
    expect(await YearInReview.countDocuments()).toBe(0); expect((await fetch(`${base}/${imageToken}/okur.png`)).status).toBe(404);
  });
});

test('the development sample makes the same full year every time and removes it', async () => {
  const first = await seedSampleYear(reader.username), again = await seedSampleYear(reader.username);
  expect(first.data.minutes).toBeGreaterThan(3000); expect(again.data).toEqual(first.data); expect(again).toMatchObject({ year: 2027, final: true });
  await removeSampleYear(reader.username); expect(await YearInReview.countDocuments()).toBe(0);
});
