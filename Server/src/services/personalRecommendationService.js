// Personal order of the simple recommendations, in the Reader package. The model sees numbered books with genres and tags
// and the shares of what was read: no name, e-mail, id, title or text. Whatever stops it, the simple list is shown.
import AiJob from '../models/aiJob.js';
import Book from '../models/book.js';
import ClassificationTerm from '../models/classificationTerm.js';
import Genre from '../models/genre.js';
import PersonalRecommendation from '../models/personalRecommendation.js';
import ReadingDay from '../models/readingDay.js';
import ReadingProgress from '../models/readingProgress.js';
import User from '../models/user.js';
import { aiFeatureEnabled } from '../config/aiAndModeration.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import { canReadBook } from '../utils/bookAccess.js';
import { getPeriodStart } from '../utils/scorePeriod.js';
import { actor, int } from '../utils/serviceGuards.js';
import { defineAiJob, enqueueAiJob } from './ai/jobs.js';
import { hashInput } from './ai/llmClient.js';
import { recommendationPrompt as prompt } from './ai/prompts/recommendations.js';
import { birthDateNeeded, isAdult, requireAdult } from './birthDateService.js';
import * as entitlements from './entitlementService.js';
import { getRecommendations } from './recommendationService.js';
import { blockedByUser, usersBlocking } from './userBlockService.js';

const KEY = 'READER_AI_RECOMMENDATIONS', TYPE = 'PERSONAL_RECOMMENDATIONS', CANDIDATES = 30, HISTORY_DAYS = 120;
const allowed = user => aiFeatureEnabled('RECOMMENDATIONS') && user.personalRecommendations === true && !birthDateNeeded(user) && isAdult(user);

/** Books the member may open now. A stored list can be a week old: an author may have left, hidden or blocked since. */
async function openBooks(user, ids) {
  const [books, inactive, blocked, blocking] = await Promise.all([Book.find({ _id: { $in: ids }, isDeleted: false, kind: { $ne: 'PRINTED' }, authorId: { $ne: user._id } }), inactiveUserIds(), blockedByUser(user._id), usersBlocking(user._id)]);
  const closed = new Set([...inactive, ...blocked, ...blocking].map(String));
  // As any reader sees it: an administrator is not shown drafts here.
  return new Map(books.filter(book => canReadBook(book, null) && !closed.has(String(book.authorId))).map(book => [String(book._id), book]));
}

async function simple(user, limit) {
  const rows = await getRecommendations(user._id, { limit: limit + 10 }), open = await openBooks(user, rows.map(row => row.book._id));
  return rows.filter(row => open.has(String(row.book._id))).slice(0, limit).map(row => ({ book: open.get(String(row.book._id)), reason: '', kind: row.reason }));
}

function closedState(user) {
  if (!aiFeatureEnabled('RECOMMENDATIONS')) return 'CLOSED';
  if (!birthDateNeeded(user) && !isAdult(user)) return 'UNDER_AGE';
  return 'SWITCHED_OFF';
}

export async function personalRecommendations(context, { limit = 10 } = {}, { now = new Date() } = {}) {
  const user = await actor(context);
  await entitlements.require(context, KEY);
  int(limit, 'Öneri sayısı', 1, 10);
  if (!allowed(user)) return { state: closedState(user), items: await simple(user, limit) };
  const weekStart = getPeriodStart('weekly', now), stored = await PersonalRecommendation.findOne({ userId: user._id, weekStart }).lean();
  if (stored?.items.length) {
    const open = await openBooks(user, stored.items.map(item => item.bookId));
    const items = stored.items.filter(item => open.has(String(item.bookId))).slice(0, limit).map(item => ({ book: open.get(String(item.bookId)), reason: item.reason, kind: null }));
    if (items.length) return { state: 'PERSONAL', items };
  }
  // The week is the input: one job a week, whatever happens on the page.
  const job = stored ? null : await enqueueAiJob({ type: TYPE, targetType: 'USER', targetId: user._id, inputHash: hashInput([prompt.version, weekStart.toISOString()]) });
  return { state: job && ['PENDING', 'RUNNING'].includes(job.state) ? 'PREPARING' : 'UNAVAILABLE', items: await simple(user, limit) };
}

/** Switching on needs a real birth date and 18 years. Switching off erases what was made. */
export async function setPersonalRecommendations(context, { enabled }) {
  const user = await actor(context);
  if (enabled) { await entitlements.require(context, KEY); requireAdult(user, 'Kişisel öneri 18 yaşından büyükler içindir.'); }
  await User.updateOne({ _id: user._id }, { $set: { personalRecommendations: enabled } });
  if (!enabled) await erasePersonalRecommendations(user._id);
  return User.findById(user._id);
}
export const erasePersonalRecommendations = userId => Promise.all([PersonalRecommendation.deleteMany({ userId }), AiJob.deleteMany({ type: TYPE, targetId: userId })]);

const names = async (Model, books, field) => new Map((await Model.find({ _id: { $in: books.flatMap(book => book[field] || []) } }).select('name').lean()).map(row => [String(row._id), row.name]));
/** Shares of the reading time in whole percent, the largest first. Without reading times every opened book counts the same. */
function shares(books, weights, labels, field) {
  const totals = new Map();
  for (const book of books) for (const term of book[field] || []) {
    const name = labels.get(String(term));
    if (name) totals.set(name, (totals.get(name) || 0) + (weights.get(String(book._id)) || 0) / book[field].length);
  }
  const sum = [...totals.values()].reduce((all, value) => all + value, 0);
  return [...totals].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, value]) => ({ name, share: Math.round(100 * value / sum) }));
}

async function run(job, ask) {
  const user = await User.findOne({ _id: job.targetId, isDeleted: false, isActive: { $ne: false } }).lean();
  // The member may have switched it off, or the package may have ended, while the job waited.
  if (!user || !allowed(user) || !await entitlements.has(user._id, KEY)) return;
  const [rows, read, opened] = await Promise.all([getRecommendations(user._id, { limit: CANDIDATES }),
    ReadingDay.aggregate([{ $match: { userId: user._id, day: { $gte: new Date(Date.now() - HISTORY_DAYS * entitlements.DAY_MS) } } }, { $group: { _id: '$bookId', seconds: { $sum: '$seconds' } } }]),
    ReadingProgress.find({ userId: user._id }).sort({ lastReadAt: -1 }).limit(100).select('bookId').lean()]);
  const open = await openBooks(user, rows.map(row => row.book._id)), candidates = rows.map(row => open.get(String(row.book._id))).filter(Boolean);
  const weights = new Map(read.length ? read.map(row => [String(row._id), row.seconds]) : opened.map(row => [String(row.bookId), 1]));
  const weekStart = getPeriodStart('weekly', job.createdAt), save = items => PersonalRecommendation.updateOne({ userId: user._id, weekStart }, { $set: { items, inputHash: job.inputHash } }, { upsert: true });
  if (!candidates.length || !weights.size) return void await save([]);
  const history = await Book.find({ _id: { $in: [...weights.keys()] } }).select('genreIds tagIds').lean(), all = [...history, ...candidates];
  const [genres, tags] = await Promise.all([names(Genre, all, 'genreIds'), names(ClassificationTerm, all, 'tagIds')]);
  const labelsOf = (book, field, labels) => (book[field] || []).map(term => labels.get(String(term))).filter(Boolean);
  const answer = await ask({ prompt, data: {
    reader: { genres: shares(history, weights, genres, 'genreIds'), tags: shares(history, weights, tags, 'tagIds') },
    candidates: candidates.map((book, index) => ({ no: index + 1, genres: labelsOf(book, 'genreIds', genres), tags: labelsOf(book, 'tagIds', tags).slice(0, 10) })),
  } });
  const items = new Map();
  for (const { no, reason } of answer.books) { const book = candidates[no - 1]; if (book && !items.has(no)) items.set(no, { bookId: book._id, reason: reason.trim().slice(0, 300) }); }
  // Switched off while the model was answering: nothing is stored.
  if (await User.exists({ _id: user._id, personalRecommendations: true, isDeleted: false })) await save([...items.values()]);
}
defineAiJob(TYPE, { feature: 'RECOMMENDATIONS', run });
