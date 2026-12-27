// Copies of a book for the mobile app. The device keeps at most ten and erases them when it has not been able to check in
// for 30 days, when the package ends and when the member signs out. Offline time earns no points: nothing is reported back.
import Chapter from '../models/chapter.js';
import User from '../models/user.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import { chapterAccessStatus } from '../utils/chapterAccess.js';
import { fail, id } from '../utils/serviceGuards.js';
import * as entitlements from './entitlementService.js';
import { findBookById } from './bookService.js';

const KEY = 'READER_OFFLINE';
export const OFFLINE_BOOKS = 10, OFFLINE_DAYS = 30;

/** Chapters every reader may open: hidden and scheduled ones never go to a device, not even to the author's. */
const published = bookId => ({ bookId, isDeleted: false, isHidden: { $ne: true }, scheduleState: null });
async function readable(user, bookIds) {
  const inactive = new Set((await inactiveUserIds()).map(String));
  const books = await Promise.all(bookIds.map(bookId => findBookById(bookId, { viewer: user })));
  return books.filter(book => book && book.kind !== 'PRINTED' && book.status !== 'DRAFT' && book.digitalStatus !== 'DRAFT' && !inactive.has(String(book.authorId?._id || book.authorId)));
}
async function versions(bookIds) {
  const rows = await Chapter.aggregate([{ $match: { ...published(undefined), bookId: { $in: bookIds } } }, { $group: { _id: '$bookId', count: { $sum: 1 }, latest: { $max: '$updatedAt' } } }]);
  return new Map(rows.map(row => [String(row._id), `${row.count}-${row.latest?.getTime() || 0}`]));
}
const until = now => new Date(now.getTime() + OFFLINE_DAYS * entitlements.DAY_MS);

export async function offlineBook(context, { bookId }, { now = new Date() } = {}) {
  if (!context.user) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  await entitlements.require(context, KEY);
  const [book] = await readable(context.user, [id(bookId)]);
  if (!book) throw fail('Bu kitap çevrimdışı okunamıyor.', 'NOT_FOUND');
  const chapters = await Chapter.find(published(book._id)).select('title content updatedAt isHidden isDeleted').sort({ createdAt: 1, _id: 1 }).lean();
  const open = chapters.filter(chapter => chapterAccessStatus(chapter, book, context.user, chapters[0]._id) === 'READABLE');
  if (!open.length) throw fail('Bu kitapta indirilecek bölüm yok.', 'NOT_FOUND');
  const author = await User.findById(book.authorId?._id || book.authorId).select('fullName username').lean();
  return { bookId: String(book._id), title: book.title, authorName: author?.fullName || author?.username || '', imageUrl: book.imageUrl || null, version: (await versions([book._id])).get(String(book._id)), expiresAt: until(now),
    chapters: open.map(chapter => ({ id: String(chapter._id), title: chapter.title || '', content: chapter.content || '' })) };
}

/** The device asks about what it holds. A book that is missing from the answer is erased there; a new version is fetched again. */
export async function offlineCheckIn(context, { bookIds }, { now = new Date() } = {}) {
  if (!context.user) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  await entitlements.require(context, KEY);
  if (bookIds.length > OFFLINE_BOOKS) throw fail(`En fazla ${OFFLINE_BOOKS} kitap indirilebilir.`);
  const books = await readable(context.user, [...new Set(bookIds.map(value => id(value)))]), known = await versions(books.map(book => book._id));
  return { expiresAt: until(now), books: books.filter(book => known.has(String(book._id))).map(book => ({ bookId: String(book._id), version: known.get(String(book._id)) })) };
}
