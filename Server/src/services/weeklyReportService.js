// The weekly reading report of the Reader package: one record per member and week, a page, a picture and an e-mail.
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import Book from '../models/book.js';
import User from '../models/user.js';
import WeeklyReport from '../models/weeklyReport.js';
import transporter from '../config/smtp.js';
import { featureEnabled } from '../config/environment.js';
import { weeklyReportEmail } from '../emails/weeklyReport.js';
import { getPeriodStart } from '../utils/scorePeriod.js';
import { clientUrl, serverUrl } from '../utils/serverUrl.js';
import { fail } from '../utils/serviceGuards.js';
import * as entitlements from './entitlementService.js';
import { badgesNear, recap, shiftDay } from './readingRecap.js';
import { getRecommendations } from './recommendationService.js';

const KEY = 'READER_WEEKLY_REPORT', HOUR = 3600000;
/** A calendar day in Istanbul as YYYY-MM-DD. */
export const dayName = date => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
export const lastFinishedWeek = now => shiftDay(getPeriodStart('weekly', now), -7);
/** Monday 09:00 until the end of Wednesday: the hours in which last week's e-mail still makes sense. */
export function mailingHours(now) {
  const since = now - getPeriodStart('weekly', now);
  return since >= 9 * HOUR && since < 72 * HOUR;
}
export const hasActivity = data => data.minutes > 0 || data.points > 0 || data.badges.length > 0 || data.lines > 0;

/** The member's report of a week that is over. Made once; asking again returns the same record. */
async function ensure(userId, weekStart) {
  await WeeklyReport.init();
  const key = { userId, weekStart }, earlier = await WeeklyReport.findOne(key).lean();
  if (earlier) return earlier;
  const before = shiftDay(weekStart, -7);
  const [data, past, near] = await Promise.all([recap(userId, weekStart, shiftDay(weekStart, 7)), recap(userId, before, weekStart), badgesNear(userId)]);
  const previous = { minutes: past.minutes, chapters: past.chapters, activeDays: past.activeDays, points: past.points };
  const fresh = { data: { ...data, near }, previous, imageToken: randomBytes(24).toString('base64url'), unsubscribeToken: randomBytes(24).toString('base64url') };
  try { return await WeeklyReport.findOneAndUpdate(key, { $setOnInsert: fresh }, { upsert: true, returnDocument: 'after' }).lean(); }
  catch (error) { if (error.code !== 11000) throw error; return WeeklyReport.findOne(key).lean(); }
}

export const reportImageUrl = report => serverUrl(`/api/reports/${report.imageToken}.png`);

function weekFrom(value, now) {
  const latest = lastFinishedWeek(now);
  if (value === undefined || value === null) return latest;
  const date = /^\d{4}-\d{2}-\d{2}$/u.test(value) ? new Date(`${value}T12:00:00Z`) : null;
  const start = date && !Number.isNaN(date.getTime()) && getPeriodStart('weekly', date);
  if (!start || dayName(start) !== value) throw fail('Karne haftası pazartesi gününün tarihiyle açılır.');
  if (start > latest) throw fail('Bu haftanın karnesi hafta bitince hazırlanır.', 'NOT_FOUND');
  if (latest - start > 390 * entitlements.DAY_MS) throw fail('Karneler 13 ay saklanır.', 'NOT_FOUND');
  return start;
}

/** Stored reports stay readable after the package ends; a new one needs it. */
export async function weeklyReport(context, { week } = {}, { now = new Date() } = {}) {
  const userId = context.user?._id || context.user?.id;
  if (!userId) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  if (!featureEnabled('weeklyReport')) throw fail('Haftalık karne şu anda kapalı.', 'NOT_FOUND');
  const weekStart = weekFrom(week, now), stored = await WeeklyReport.findOne({ userId, weekStart }).lean();
  if (stored) return stored;
  await entitlements.require(context, KEY);
  return ensure(userId, weekStart);
}

export async function weeklyReportWeeks({ user }) {
  if (!user) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  return (await WeeklyReport.find({ userId: user._id }).select('weekStart').sort({ weekStart: -1 }).limit(60).lean()).map(report => dayName(report.weekStart));
}

export const reportByImageToken = token => WeeklyReport.findOne({ imageToken: String(token) }).select('data weekStart').lean();

/** Turns the e-mail off for the owner of the link. Returns false for an unknown link. */
export async function unsubscribe(token) {
  const report = typeof token === 'string' && /^[\w-]{32}$/u.test(token) && await WeeklyReport.findOne({ unsubscribeToken: token }).select('userId').lean();
  if (!report) return false;
  await User.updateOne({ _id: report.userId, isDeleted: false }, { $set: { 'notificationSettings.emailWeeklyReport': false } });
  return true;
}
export const isUnsubscribeToken = async token => typeof token === 'string' && Boolean(await WeeklyReport.exists({ unsubscribeToken: token }));

/** Free suggestions only: books the site already recommends without any package. */
async function suggestions(userId) {
  try {
    const books = (await getRecommendations(userId, { limit: 3 })).map(row => row.book);
    const authors = new Map((await User.find({ _id: { $in: books.map(book => book.authorId) } }).select('fullName username').lean()).map(user => [String(user._id), user.fullName || user.username]));
    return books.map(book => ({ title: book.title, author: authors.get(String(book.authorId)) || '', url: clientUrl(`/book-detail/${book.id || book._id}`) }));
  } catch { return []; } // The report is worth sending without them.
}

async function send(report, user) {
  // A picture made by an earlier attempt or by the page is the same one.
  const week = dayName(report.weekStart), leave = serverUrl(`/api/reports/unsubscribe?token=${report.unsubscribeToken}`);
  const delivery = await transporter.sendMail({ from: { name: 'Betik', address: process.env.EMAIL_USER }, to: user.email,
    headers: { 'List-Unsubscribe': `<${leave}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    ...weeklyReportEmail({ weekStart: report.weekStart, data: report.data, previous: report.previous, suggestions: await suggestions(user._id), imageUrl: reportImageUrl(report), reportUrl: clientUrl(`/karne/${week}`), unsubscribeUrl: leave, baseUrl: process.env.CLIENT_URL }) });
  if (!delivery.accepted?.length) throw new Error('not accepted');
}

async function deliver(report) {
  const mine = await WeeklyReport.findOneAndUpdate({ _id: report._id, emailState: 'PENDING' }, { $set: { emailState: 'SENDING' } }, { returnDocument: 'after' }).lean();
  if (!mine) return;
  const finish = emailState => WeeklyReport.updateOne({ _id: mine._id }, { $set: { emailState } });
  const user = await User.findOne({ _id: mine.userId, isDeleted: false, isActive: { $ne: false } }).select('email isVerified notificationSettings').lean();
  if (!user?.isVerified || user.notificationSettings?.emailWeeklyReport === false || !hasActivity(mine.data)) { await finish('SKIPPED'); return; }
  // Tried again in the next hour. An attempt cut off by a restart is not repeated: one missing e-mail is better than two.
  try { await send(mine, user); await finish('SENT'); }
  catch { console.error('WEEKLY_REPORT_EMAIL_FAILED'); await finish('PENDING'); }
}

/** Makes last week's reports of everyone who has the right, and sends the e-mails that are still wanted. */
export async function runWeeklyReports({ now = new Date() } = {}) {
  if (!featureEnabled('weeklyReport')) return;
  const weekStart = lastFinishedWeek(now), mailing = mailingHours(now);
  for await (const userId of entitlements.membersWith(KEY, { now })) {
    try {
      const report = await ensure(userId, weekStart);
      if (mailing && report.emailState === 'PENDING') await deliver(report);
    } catch (error) { console.error('Weekly report failed:', error.name); }
  }
  if (!mailing) await WeeklyReport.updateMany({ weekStart, emailState: 'PENDING' }, { $set: { emailState: 'SKIPPED' } });
}
/** One slot each hour while e-mails may go out, and one afterwards for a server that slept through all of them. */
export function weeklyReportSlot(now) {
  const week = getPeriodStart('weekly', now);
  if (now - week < 9 * HOUR) return null;
  return mailingHours(now) ? now.toISOString().slice(0, 13) : `${dayName(week)}-late`;
}

/** A book's title may have been withdrawn since the report was made; links are only offered while it can be opened. */
export const openBookIds = async ids => new Set((await Book.find({ _id: { $in: ids.filter(mongoose.isObjectIdOrHexString) }, isDeleted: false, digitalStatus: { $ne: 'DRAFT' }, status: { $ne: 'DRAFT' } }).select('_id').lean()).map(book => String(book._id)));
