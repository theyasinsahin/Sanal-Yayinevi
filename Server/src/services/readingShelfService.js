import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import ReadingProgress from '../models/readingProgress.js';
import PrintedBookReading from '../models/printedBookReading.js';
import Book from '../models/book.js';
import User from '../models/user.js';
import { canViewLibrary } from '../utils/profileAccess.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import * as entitlements from './entitlementService.js';

const SHELF_PAGE = 12;
const READERS_PAGE = 20;
const active = { isDeleted: false, isActive: { $ne: false } };
const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });
const objectId = (value, message) => {
  if (!mongoose.isObjectIdOrHexString(value)) throw fail(message);
  return new mongoose.Types.ObjectId(String(value));
};
const pageNumber = page => {
  if (!Number.isInteger(page) || page < 1 || page > 10000) throw fail('Geçerli bir sayfa seçin.');
  return page;
};
async function viewerFor(context) {
  const id = context.user?._id || context.user?.id;
  return id ? User.findOne({ _id: id, ...active }).exec() : null;
}

/**
 * Books a person has started or finished. Digital reading progress and printed "okudum" records
 * share one shelf: started = digital books in progress, finished = completed digital + printed books.
 */
export async function getReadingShelf(context, { userId, shelf, page = 1 }) {
  const id = objectId(userId, 'Geçerli bir kullanıcı seçin.');
  pageNumber(page);
  if (!['STARTED', 'FINISHED'].includes(shelf)) throw fail('Geçerli bir raf seçin.');
  const [profile, viewer] = [await User.findOne({ _id: id, ...active }).exec(), await viewerFor(context)];
  if (!profile || !canViewLibrary(profile, viewer)) return { items: [], total: 0, totalPages: 0, page, canView: false };
  const hidden = await inactiveUserIds();
  const visibleBook = { $or: [
    { kind: 'PRINTED', publicationStatus: 'APPROVED' },
    { kind: { $ne: 'PRINTED' }, authorId: { $nin: hidden }, $or: [{ digitalStatus: 'PUBLISHED' }, { digitalStatus: { $exists: false }, status: { $ne: 'DRAFT' } }] },
  ], isDeleted: false };
  const finished = shelf === 'FINISHED';
  const pipeline = [
    { $match: { userId: id, isCompleted: finished } },
    { $project: { _id: 0, bookId: 1, at: '$lastReadAt', source: { $literal: 'DIGITAL' } } },
  ];
  if (finished) pipeline.push({ $unionWith: { coll: PrintedBookReading.collection.name, pipeline: [
    { $match: { userId: id, isDeleted: false } },
    { $project: { _id: 0, bookId: 1, at: '$readAt', source: { $literal: 'PRINTED' } } },
  ] } });
  pipeline.push(
    { $lookup: { from: Book.collection.name, localField: 'bookId', foreignField: '_id', pipeline: [{ $match: visibleBook }], as: 'book' } },
    { $unwind: '$book' },
    { $sort: { at: -1, bookId: -1 } },
    { $facet: { items: [{ $skip: (page - 1) * SHELF_PAGE }, { $limit: SHELF_PAGE }], count: [{ $count: 'total' }] } },
  );
  const [result] = await ReadingProgress.aggregate(pipeline).exec();
  const total = result?.count[0]?.total || 0;
  return { items: result?.items || [], total, totalPages: Math.ceil(total / SHELF_PAGE), page, canView: true };
}

/** The book, for its author and admins, and the readers that count: not the author, not closed accounts. */
async function readersOf(context, bookId) {
  const id = objectId(bookId, 'Geçerli bir kitap seçin.');
  const viewer = await viewerFor(context);
  if (!viewer) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  const book = await Book.findOne({ _id: id, isDeleted: false, kind: { $ne: 'PRINTED' } }).select('authorId').lean().exec();
  if (!book) throw fail('Kitap bulunamadı.', 'NOT_FOUND');
  if (viewer.role !== 'ADMIN' && String(book.authorId) !== String(viewer._id)) throw fail('Okurları yalnızca kitabın yazarı görebilir.', 'FORBIDDEN');
  return { bookId: id, userId: { $nin: [...await inactiveUserIds(), book.authorId] } };
}
const countReaders = async match => {
  const [total, finished] = await Promise.all([ReadingProgress.countDocuments(match).exec(), ReadingProgress.countDocuments({ ...match, isCompleted: true }).exec()]);
  return { total, finished };
};

/** The same totals for work that has already checked who asks. */
export const readerTotals = async (bookId, authorId) => countReaders({ bookId, userId: { $nin: [...await inactiveUserIds(), authorId] } });

/** How many people read and finished a book. Free for every author. */
export const bookReaderTotals = async (context, { bookId }) => countReaders(await readersOf(context, bookId));

/**
 * Who reads a book, for its author (and admins). Readers who switched "Yazar beni görebilsin" off
 * are still counted and listed, without any identity.
 */
export async function getBookReaders(context, { bookId, page = 1 }) {
  pageNumber(page);
  const match = await readersOf(context, bookId);
  await entitlements.require(context, 'AUTHOR_NAMED_READERS');
  const [rows, { total, finished }] = await Promise.all([
    ReadingProgress.find(match).sort({ lastReadAt: -1, _id: -1 }).skip((page - 1) * READERS_PAGE).limit(READERS_PAGE).lean().exec(), countReaders(match),
  ]);
  const users = await User.find({ _id: { $in: rows.map(row => row.userId) } }).select('username fullName profilePicture privacySettings').lean().exec();
  const byId = new Map(users.map(user => [String(user._id), user]));
  const items = rows.map(row => {
    const reader = byId.get(String(row.userId));
    const visible = reader && reader.privacySettings?.authorCanSeeReading !== false;
    return { id: String(row._id), hidden: !visible, reader: visible ? reader : null,
      isCompleted: Boolean(row.isCompleted), completedChapterCount: row.completedChapters?.length || 0, lastReadAt: row.lastReadAt };
  });
  return { items, total, finished, totalPages: Math.ceil(total / READERS_PAGE), page };
}
