import mongoose from 'mongoose';
import ReadingDay from '../models/readingDay.js';
import ReadingGoal from '../models/readingGoal.js';
import ReadingProgress from '../models/readingProgress.js';
import { featureEnabled } from '../config/environment.js';
import { getPeriodStart } from '../utils/scorePeriod.js';
import { fail, id, int } from '../utils/serviceGuards.js';
import * as entitlements from './entitlementService.js';
import { shiftDay } from './readingRecap.js';

const KEY = 'READER_GOALS', PAST = 6;
const MOST = { MINUTES: { WEEKLY: 10080, MONTHLY: 44640 }, BOOKS: { WEEKLY: 50, MONTHLY: 200 } };
const start = (period, now) => getPeriodStart(period.toLowerCase(), now);
const ownerOf = ({ user }) => { if (!user) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED'); return new mongoose.Types.ObjectId(String(user._id)); };

/** The running period first, then the ones before it, no further back than the goal. */
function periods(goal, now) {
  const rows = [];
  for (let from = start(goal.period, now), to = null; rows.length <= PAST; to = from, from = start(goal.period, new Date(from.getTime() - 1))) {
    rows.push({ from, to: to || start(goal.period, new Date(from.getTime() + (goal.period === 'WEEKLY' ? 7.5 : 32) * entitlements.DAY_MS)) });
    if (from <= goal.startsAt) break;
  }
  return rows;
}
async function reached(userId, kind, { from, to }) {
  if (kind === 'BOOKS') return ReadingProgress.countDocuments({ userId, isCompleted: true, completedAt: { $gte: from, $lt: to } });
  const [sum] = await ReadingDay.aggregate([{ $match: { userId, day: { $gte: from, $lt: to } } }, { $group: { _id: null, seconds: { $sum: '$seconds' } } }]);
  return Math.floor((sum?.seconds || 0) / 60);
}

/** Goals with their progress. They stay visible after the package ends; setting one needs it. */
export async function readingGoals(context, _args = {}, { now = new Date() } = {}) {
  const userId = ownerOf(context);
  // A challenge whose last day is over is closed when somebody looks; no job is needed for it.
  await ReadingGoal.updateMany({ userId, active: true, endsAt: { $ne: null, $lte: now } }, { $set: { active: false } });
  const goals = await ReadingGoal.find({ userId, active: true }).sort({ period: 1, kind: 1 }).lean();
  return Promise.all(goals.map(async goal => {
    const [current, ...past] = await Promise.all(periods(goal, now).map(async range => ({ ...range, value: await reached(userId, goal.kind, range) })));
    return { ...goal, value: current.value, periodEndsAt: current.to, measurable: goal.kind === 'BOOKS' || featureEnabled('readingHistory'), past: past.map(({ from, value }) => ({ startsAt: from, value, reached: value >= goal.target })) };
  }));
}

/** Replaces the goal of the same kind and period; the old one is kept as finished. */
export async function setReadingGoal(context, { period, kind, target, days }, { now = new Date() } = {}) {
  const userId = ownerOf(context);
  await entitlements.require(context, KEY);
  int(target, 'Hedef', 1, MOST[kind][period]);
  if (days !== undefined && days !== null) int(days, 'Gün sayısı', 7, 366);
  await ReadingGoal.init();
  // The day named by the member is the last one that counts.
  const endsAt = days ? shiftDay(getPeriodStart('daily', now), days) : null;
  try {
    const goal = await mongoose.connection.transaction(async session => {
      await ReadingGoal.updateMany({ userId, period, kind, active: true }, { $set: { active: false } }, { session });
      return (await ReadingGoal.create([{ userId, period, kind, target, startsAt: start(period, now), endsAt }], { session }))[0];
    });
    return (await readingGoals(context, {}, { now })).find(row => String(row._id) === goal.id);
  } catch (error) { if (error.code === 11000) throw fail('Hedefin başka bir pencerede değişti. Sayfayı yenile.', 'CONFLICT'); throw error; }
}

export async function removeReadingGoal(context, { id: goalId }) {
  const { matchedCount } = await ReadingGoal.updateOne({ _id: id(goalId), userId: ownerOf(context), active: true }, { $set: { active: false } });
  if (!matchedCount) throw fail('Hedef bulunamadı.', 'NOT_FOUND');
  return { code: 200, message: 'Hedef kaldırıldı.' };
}
