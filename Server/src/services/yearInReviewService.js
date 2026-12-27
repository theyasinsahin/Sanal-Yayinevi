// The year in review: free for everybody, made from the member's own records and shown to nobody else.
// It opens on 26 December with the days so far and is made once more, for good, after the year ends.
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import PointEvent from '../models/pointEvent.js';
import Quote from '../models/quote.js';
import ReadingDay from '../models/readingDay.js';
import ReadingProgress from '../models/readingProgress.js';
import User from '../models/user.js';
import YearInReview from '../models/yearInReview.js';
import { MIN_READERS_FOR_RATE } from '../config/publishing.js';
import { earlyFeatureNames, featureEnabled } from '../config/environment.js';
import { serverUrl } from '../utils/serverUrl.js';
import { fail, int } from '../utils/serviceGuards.js';
import { featureOpenFor, requireFeature } from './bundleService.js';
import { notifyUser } from './notificationService.js';
import { recap } from './readingRecap.js';

const FEATURE = 'yearInReview';
/** The first year with a whole reading history. */
export const FIRST_YEAR = 2027;
const istanbul = (year, monthDay) => new Date(`${year}-${monthDay}T00:00:00+03:00`);
const istanbulYear = now => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', year: 'numeric' }).format(now));

/** What can be made of a year now, or null. After February the reading days of that year begin to expire, so nothing new is made of it. */
export function editionOf(year, now) {
  if (year < FIRST_YEAR || now < istanbul(year, '12-26') || now >= istanbul(year + 1, '03-01')) return null;
  const over = now >= istanbul(year + 1, '01-01');
  return { through: over ? istanbul(year + 1, '01-01') : istanbul(year, '12-26'), final: over };
}
/** The year whose summary is the newest one now. */
export const latestYear = now => { const year = istanbulYear(now); return now >= istanbul(year, '12-26') ? year : year - 1; };

/** What the member's own readers did, in numbers only. Fewer than five readers are not counted out loud. */
async function authorYear(owner, from, to) {
  const books = await Book.find({ authorId: owner, isDeleted: false, kind: { $ne: 'PRINTED' } }).distinct('_id');
  if (!books.length) return null;
  const range = { $gte: from, $lt: to }, others = { bookId: { $in: books }, userId: { $ne: owner } };
  const [days, progress, finished, chapters] = await Promise.all([
    ReadingDay.distinct('userId', { ...others, day: range }), ReadingProgress.distinct('userId', { ...others, lastReadAt: range }),
    ReadingProgress.countDocuments({ ...others, isCompleted: true, completedAt: range }),
    Chapter.countDocuments({ authorId: owner, bookId: { $in: books }, isDeleted: false, isHidden: { $ne: true }, createdAt: range }),
  ]);
  const people = await User.countDocuments({ _id: { $in: [...days, ...progress] }, isDeleted: false, isActive: { $ne: false } });
  const enough = people >= MIN_READERS_FOR_RATE;
  return people || chapters ? { chapters, readers: enough ? people : null, finished: enough ? finished : null } : null;
}

/** The member's own quotes of the year, the most liked first. Their private ones too: only they see this page. */
const quotesOf = (owner, from, to) => Quote.aggregate([
  { $match: { userId: owner, isDeleted: false, isRepost: { $ne: true }, createdAt: { $gte: from, $lt: to } } },
  { $project: { text: 1, bookId: 1, createdAt: 1, likes: { $size: { $ifNull: ['$likedBy', []] } } } },
  { $sort: { likes: -1, createdAt: -1, _id: 1 } }, { $limit: 3 },
  { $lookup: { from: Book.collection.name, localField: 'bookId', foreignField: '_id', as: 'book', pipeline: [{ $project: { title: 1 } }] } },
  { $project: { _id: 0, text: 1, likes: 1, bookId: { $toString: '$bookId' }, bookTitle: { $ifNull: [{ $first: '$book.title' }, ''] } } },
]);

async function compute(userId, year, through) {
  const owner = new mongoose.Types.ObjectId(String(userId)), from = istanbul(year, '01-01');
  const [data, quotes, author] = await Promise.all([recap(owner, from, through), quotesOf(owner, from, through), authorYear(owner, from, through)]);
  return { ...data, quotes, author };
}
export const hasActivity = data => data.minutes > 0 || data.points > 0 || data.badges.length > 0 || data.lines > 0 || data.quotes.length > 0 || data.finishedBooks > 0 || Boolean(data.author);

/** Makes the member's summary once per edition; asking again returns the same record. */
export async function ensureYear(userId, year, now = new Date()) {
  await YearInReview.init();
  const key = { userId, year }, edition = editionOf(year, now), earlier = await YearInReview.findOne(key).lean();
  if (!edition || earlier?.final || (earlier && !edition.final)) return earlier;
  const fresh = { data: await compute(userId, year, edition.through), ...edition, computedAt: now };
  // A final record is never overwritten, whoever finishes last. The address of the pictures stays the same.
  try { return await YearInReview.findOneAndUpdate({ ...key, final: false }, { $set: fresh, $setOnInsert: { imageToken: randomBytes(24).toString('base64url') } }, { upsert: true, returnDocument: 'after' }).lean(); }
  catch (error) { if (error.code !== 11000) throw error; return YearInReview.findOne(key).lean(); }
}

const signedIn = context => { const id = context.user?._id || context.user?.id; if (!id) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED'); return id; };
const CLOSED = 'Yılın özeti henüz açık değil.';

export async function yearInReview(context, { year } = {}, { now = new Date() } = {}) {
  const userId = signedIn(context);
  await requireFeature(context, FEATURE, CLOSED);
  const wanted = int(year ?? latestYear(now), 'Yıl', 2000, 2200), record = await ensureYear(userId, wanted, now);
  if (record) return record;
  if (wanted < FIRST_YEAR) throw fail(`İlk özet ${FIRST_YEAR} yılı için, 26 Aralık ${FIRST_YEAR}’de açılır.`, 'NOT_FOUND');
  throw fail(wanted > latestYear(now) ? 'Bu yılın özeti 26 Aralık’ta açılır.' : 'Bu yıl için bir özetin yok.', 'NOT_FOUND');
}

export async function yearInReviewYears(context) {
  const userId = signedIn(context);
  await requireFeature(context, FEATURE, CLOSED);
  return (await YearInReview.find({ userId }).select('year').sort({ year: -1 }).lean()).map(record => record.year);
}

export const yearByImageToken = token => YearInReview.findOne({ imageToken: String(token) }).select('data year').lean();
export const yearImageUrl = (record, card) => serverUrl(`/api/reports/yil/${record.imageToken}/${card}.png`);

const open = () => featureEnabled(FEATURE) || earlyFeatureNames().includes(FEATURE);
/** One slot for each edition; none while the feature is closed, so that opening it late still finds its work. */
export function yearInReviewSlot(now) {
  const year = latestYear(now), edition = open() && editionOf(year, now);
  return edition ? `${year}-${edition.final ? 'final' : 'december'}` : null;
}

/** The summary is a surprise: nothing on the site mentions it before this notification, which each member gets once a year. */
async function announce(userId, record) {
  if (!hasActivity(record.data) || !await featureOpenFor({ user: { _id: userId } }, FEATURE)) return;
  try {
    await notifyUser(userId, null, { type: 'YEAR_IN_REVIEW', icon: '🎁', title: 'Sana bir sürprizimiz var', message: `${record.year} yılındaki okumalarından senin için bir şey hazırladık. Betik’in web sitesinde seni bekliyor.`,
      meta: { year: record.year }, dedupKey: `year-in-review:${userId}:${record.year}` });
  } catch (error) { if (error.code !== 11000) throw error; }
}

/** Prepares the summary of everyone who read, earned points or was read this year, and tells them. Others get theirs when they open the page. */
export async function runYearInReviews({ now = new Date() } = {}) {
  const year = latestYear(now), edition = open() && editionOf(year, now);
  if (!edition) return;
  const range = { $gte: istanbul(year, '01-01'), $lt: edition.through }, seen = new Set();
  const people = [ReadingDay.aggregate([{ $match: { day: range } }, { $group: { _id: '$userId' } }]), PointEvent.aggregate([{ $match: { createdAt: range } }, { $group: { _id: '$userId' } }]),
    ReadingDay.aggregate([{ $match: { day: range } }, { $group: { _id: '$bookId' } }, { $lookup: { from: Book.collection.name, localField: '_id', foreignField: '_id', as: 'book', pipeline: [{ $project: { authorId: 1 } }] } }, { $group: { _id: { $first: '$book.authorId' } } }])];
  for (const group of people) for await (const { _id } of group.cursor()) {
    const id = _id && String(_id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    try {
      if (!await User.exists({ _id: id, isDeleted: false, isActive: { $ne: false } })) continue;
      const record = await ensureYear(id, year, now);
      if (record) await announce(id, record);
    }
    catch (error) { console.error('Year in review failed:', error.name); }
  }
}
