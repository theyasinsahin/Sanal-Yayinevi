import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import AuthorSubscription from '../models/authorSubscription.js';
import Notification from '../models/notification.js';
import Book from '../models/book.js';
import User from '../models/user.js';
import { canViewProfile } from '../utils/profileAccess.js';

const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });
const objectId = value => mongoose.isValidObjectId(value) ? new mongoose.Types.ObjectId(String(value)) : null;
const MAX_SELECTED_BOOKS = 200;

const view = record => {
  if (!record) return null;
  const populated = record.authorId?._id ? record.authorId : null;
  return {
    id: String(record._id), authorId: String(populated?._id ?? record.authorId),
    author: populated ? { ...populated, id: String(populated._id) } : null,
    newBook: record.events.newBook, newChapter: record.events.newChapter, campaign: record.events.campaign, publicRoom: record.events.publicRoom,
    chapterBookIds: (record.chapterBookIds || []).map(String),
  };
};

async function requireSignedIn(viewer) {
  if (!viewer?._id) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  return viewer;
}

export async function getAuthorSubscription(viewer, authorId) {
  if (!viewer?._id || !objectId(authorId)) return null;
  return view(await AuthorSubscription.findOne({ subscriberId: viewer._id, authorId }).lean());
}

/** Subscriptions of the signed-in reader, newest first, for the notification settings screen. */
export async function getMyAuthorSubscriptions(viewer) {
  await requireSignedIn(viewer);
  const records = await AuthorSubscription.find({ subscriberId: viewer._id }).sort({ createdAt: -1 }).limit(200)
    .populate('authorId', 'username fullName profilePicture isActive isDeleted').lean();
  return records.filter(record => record.authorId && record.authorId.isActive !== false && !record.authorId.isDeleted).map(view);
}

/** Published books of an author, so the reader can pick which books' new chapters to hear about. */
export async function getSubscribableBooks(authorId) {
  if (!objectId(authorId)) return [];
  return Book.find({ authorId, isDeleted: false, kind: { $ne: 'PRINTED' }, $or: [{ digitalStatus: 'PUBLISHED' }, { digitalStatus: { $exists: false }, status: { $ne: 'DRAFT' } }] })
    .select('title').sort({ createdAt: -1 }).limit(MAX_SELECTED_BOOKS).lean().then(books => books.map(book => ({ id: String(book._id), title: book.title })));
}

export async function subscribeToAuthor(viewer, authorId) {
  await requireSignedIn(viewer);
  if (!objectId(authorId)) throw fail('Yazar bulunamadı.');
  if (String(viewer._id) === String(authorId)) throw fail('Kendi hesabın için zil kurulamaz.');
  const author = await User.findOne({ _id: authorId, isDeleted: false, isActive: { $ne: false } }).select('privacySettings followers isActive isDeleted');
  // A private profile can only be watched by approved followers; otherwise the bell would leak its activity.
  if (!author || !canViewProfile(author, viewer)) throw fail('Bu yazar için zil kurulamadı.');
  const record = await AuthorSubscription.findOneAndUpdate({ subscriberId: viewer._id, authorId },
    { $setOnInsert: { subscriberId: viewer._id, authorId } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).lean();
  return view(record);
}

export async function updateAuthorSubscription(viewer, authorId, input) {
  await requireSignedIn(viewer);
  const record = await AuthorSubscription.findOne({ subscriberId: viewer._id, authorId });
  if (!record) throw fail('Önce yazarın zilini aç.');
  for (const key of ['newBook', 'campaign', 'publicRoom']) if (typeof input[key] === 'boolean') record.events[key] = input[key];
  if (input.newChapter) record.events.newChapter = input.newChapter;
  if (input.chapterBookIds) {
    if (input.chapterBookIds.length > MAX_SELECTED_BOOKS) throw fail('Çok fazla kitap seçildi.');
    const requested = [...new Set(input.chapterBookIds.map(String))].map(objectId).filter(Boolean);
    // Only this author's own books can be selected.
    const owned = await Book.find({ _id: { $in: requested }, authorId, isDeleted: false }).select('_id').lean();
    record.chapterBookIds = owned.map(book => book._id);
  }
  await record.save();
  return view(record);
}

export async function unsubscribeFromAuthor(viewer, authorId) {
  await requireSignedIn(viewer);
  await AuthorSubscription.deleteOne({ subscriberId: viewer._id, authorId });
  return true;
}

const EVENTS = {
  newBook: { type: 'AUTHOR_NEW_BOOK', icon: '📚', enabled: record => record.events.newBook },
  newChapter: { type: 'AUTHOR_NEW_CHAPTER', icon: '📖',
    enabled: (record, subject) => record.events.newChapter === 'ALL' ||
      (record.events.newChapter === 'SELECTED' && (record.chapterBookIds || []).some(id => String(id) === String(subject.bookId))) },
  campaign: { type: 'AUTHOR_CAMPAIGN', icon: '📦', enabled: record => record.events.campaign },
  publicRoom: { type: 'AUTHOR_ROOM', icon: '🕯️', enabled: record => record.events.publicRoom },
};

/**
 * Tells everyone who rang the bell for an author about one event. `subject` carries the ids the
 * notification links to (`subjectId` makes the notice unique per event and reader) and `message`.
 * `skipUserIds` are readers who already get this event another way, such as following the book.
 */
export async function notifyAuthorSubscribers(authorId, event, { subjectId, bookId, title, message, meta = {}, skipUserIds = [] }) {
  const definition = EVENTS[event];
  if (!definition || !objectId(authorId)) return 0;
  const author = await User.findOne({ _id: authorId, isDeleted: false, isActive: { $ne: false } }).select('privacySettings followers username fullName');
  if (!author) return 0;
  const records = await AuthorSubscription.find({ authorId }).lean();
  const wanted = records.filter(record => definition.enabled(record, { bookId }));
  if (!wanted.length) return 0;
  const skipped = new Set(skipUserIds.map(String));
  const privateProfile = author.privacySettings?.isProfilePublic === false;
  const followers = new Set((author.followers || []).map(String));
  const subscriberIds = wanted.map(record => record.subscriberId).filter(id => !skipped.has(String(id)) && (!privateProfile || followers.has(String(id))));
  const active = await User.find({ _id: { $in: subscriberIds }, isDeleted: false, isActive: { $ne: false } }).select('_id').lean();
  const notices = active.map(({ _id }) => ({
    userId: _id, type: definition.type, title, message, icon: definition.icon,
    meta: { ...meta, authorId: String(authorId), ...(bookId ? { bookId: String(bookId) } : {}) },
    dedupKey: `bell:${event}:${subjectId}:${_id}`,
  }));
  if (!notices.length) return 0;
  let inserted = notices.length;
  try { await Notification.insertMany(notices, { ordered: false }); } catch (error) {
    // A repeat of the same event (for example publishing twice) must not duplicate the notice.
    if (!error.writeErrors?.every(item => item.err?.code === 11000) && error.code !== 11000) throw error;
    // Only what was really written counts: skipped duplicates were never delivered.
    inserted = error.writeErrors ? Math.max(0, notices.length - error.writeErrors.length) : 0;
  }
  return inserted;
}

export const authorName = author => author?.fullName || author?.username || 'Bir yazar';
