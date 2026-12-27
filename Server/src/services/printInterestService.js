// "Basılmasını istiyorum": how many people would buy a finished book if it were printed. Free, never a purchase promise,
// and never rewarded with points or badges, so nobody has a reason to inflate the number.
import mongoose from 'mongoose';
import Book from '../models/book.js';
import Notification from '../models/notification.js';
import PrintInterest from '../models/printInterest.js';
import User from '../models/user.js';
import { featureEnabled } from '../config/environment.js';
import { actor, fail, id } from '../utils/serviceGuards.js';
import { digitalState, writingState } from './bookPublicationService.js';
import { notifyUser } from './notificationService.js';

export const INTEREST_MILESTONES = [50, 100, 200];

/** Finished, public, digital. */
export const isFinishedAndPublic = book => Boolean(book) && !book.isDeleted && book.kind !== 'PRINTED' && digitalState(book) === 'PUBLISHED' && writingState(book) === 'COMPLETED';
/** The same rule as a query, for lists. */
export const finishedAndPublicFilter = { isDeleted: false, kind: { $ne: 'PRINTED' }, $and: [
  { $or: [{ digitalStatus: 'PUBLISHED' }, { digitalStatus: null, status: { $in: ['COMPLETED', 'FUNDING', 'FUNDED', 'PUBLISHED'] } }] },
  { $or: [{ writingStatus: 'COMPLETED' }, { writingStatus: null, status: { $in: ['COMPLETED', 'FUNDING', 'FUNDED', 'PUBLISHED'] } }] },
] };

/** Interest per book id. Counts verified, open accounts only, and never the author. */
export async function interestCounts(bookIds, { session = null } = {}) {
  const rows = await PrintInterest.aggregate([
    { $match: { bookId: { $in: bookIds.map(value => new mongoose.Types.ObjectId(String(value))) } } },
    { $lookup: { from: User.collection.name, localField: 'userId', foreignField: '_id', as: 'user',
      pipeline: [{ $match: { isVerified: true, isDeleted: false, isActive: { $ne: false } } }, { $project: { _id: 1 } }] } },
    { $match: { 'user.0': { $exists: true } } },
    { $lookup: { from: Book.collection.name, localField: 'bookId', foreignField: '_id', as: 'book', pipeline: [{ $project: { authorId: 1 } }] } },
    { $match: { $expr: { $not: [{ $in: ['$userId', '$book.authorId'] }] } } },
    { $group: { _id: '$bookId', count: { $sum: 1 } } },
  ]).session(session).exec();
  return new Map(rows.map(row => [String(row._id), row.count]));
}
export const interestCount = async (bookId, options) => (await interestCounts([bookId], options)).get(String(bookId)) || 0;

/** Tells the author about the highest milestone reached. Each one is told once, even if the number falls and rises again. */
async function tellAuthor(book, count) {
  const reached = INTEREST_MILESTONES.filter(value => count >= value).at(-1);
  if (!reached) return;
  const key = value => `print-interest:${book.id}:${value}`;
  if (await Notification.exists({ dedupKey: { $in: INTEREST_MILESTONES.filter(value => value >= reached).map(key) } })) return;
  try {
    await notifyUser(book.authorId, 'publishingOffer', { type: 'PRINT_INTEREST', icon: '📖', title: `${reached} okur kitabını basılı istiyor`,
      message: `"${book.title}" için ${reached} okur "Basılmasını istiyorum" dedi. Bu bağlayıcı olmayan bir ilgidir, satış değildir.`,
      meta: { bookId: book.id, milestone: reached }, dedupKey: key(reached) });
  } catch (error) { if (error.code !== 11000) throw error; }
}

export async function setPrintInterest(context, { bookId, interested }) {
  if (!featureEnabled('printInterest')) throw fail('"Basılmasını istiyorum" listesi henüz açık değil.', 'FEATURE_DISABLED');
  const user = await actor(context);
  const book = await Book.findOne({ _id: id(bookId), isDeleted: false });
  if (!book) throw fail('Kitap bulunamadı.', 'NOT_FOUND');
  // Taking it back always works, whatever has happened to the book or the account since.
  if (!interested) await PrintInterest.deleteOne({ bookId: book._id, userId: user._id });
  else {
    if (!isFinishedAndPublic(book) || !await User.exists({ _id: book.authorId, isDeleted: false, isActive: { $ne: false } })) throw fail('Yalnızca tamamlanmış ve yayımlanmış kitaplar için "Basılmasını istiyorum" diyebilirsin.', 'CONFLICT');
    if (String(book.authorId) === String(user._id)) throw fail('Kendi kitabın için "Basılmasını istiyorum" diyemezsin.', 'FORBIDDEN');
    if (!user.isVerified) throw fail('Bunun için önce e-posta adresini doğrulaman gerekiyor.', 'EMAIL_NOT_VERIFIED');
    await PrintInterest.init();
    try { await PrintInterest.updateOne({ bookId: book._id, userId: user._id }, { $setOnInsert: { bookId: book._id, userId: user._id } }, { upsert: true }); }
    catch (error) { if (error.code !== 11000) throw error; }
    await tellAuthor(book, await interestCount(book._id));
  }
  return book;
}
