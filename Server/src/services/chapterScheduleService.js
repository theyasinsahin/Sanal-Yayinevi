// Chapters that open by themselves. Until then a chapter is hidden and readers cannot tell that it exists.
import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import Notification from '../models/notification.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import { chapterWordCount } from '../utils/chapterLength.js';
import { assertContentAccess } from '../utils/printedBooks.js';
import { digitalState } from './bookPublicationService.js';
import { announceOnce } from './chapterAnnouncements.js';
import { updateBookTotalPageCount } from './chapterService.js';
import * as entitlements from './entitlementService.js';
import { recordChapter } from './moderation/cases.js';
import { screenChapter } from './moderation/screening.js';

const MOST_DAYS = 365, BATCH = 100;
const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

async function ownChapter(user, chapterId) {
  if (!user) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  const chapter = mongoose.isObjectIdOrHexString(chapterId) && await Chapter.findOne({ _id: chapterId, isDeleted: false });
  const book = chapter && await Book.findOne({ _id: chapter.bookId, isDeleted: false });
  // A stranger must not learn from the answer that a waiting chapter exists.
  if (!book || (user.role !== 'ADMIN' && String(book.authorId) !== String(user._id || user.id))) throw fail('Bölüm bulunamadı.', 'NOT_FOUND');
  assertContentAccess(book, user);
  return { chapter, book };
}

/** Sets or moves the time at which a hidden chapter opens. */
export async function scheduleChapter(context, { chapterId, publishAt }, { now = new Date() } = {}) {
  const { chapter, book } = await ownChapter(context.user, chapterId);
  await entitlements.require(context, 'AUTHOR_SCHEDULED_CHAPTERS');
  const time = new Date(publishAt);
  if (!(time > now)) throw fail('Yayın zamanı ileri bir tarih olmalı.');
  if (time - now > MOST_DAYS * entitlements.DAY_MS) throw fail('Yayın zamanı en fazla bir yıl sonrası olabilir.');
  if (digitalState(book) !== 'PUBLISHED') throw fail('Bölüm planlamak için önce kitabı yayınla.', 'CONFLICT');
  if (chapter.heldByReview) throw fail('Bu bölüm incelemede. Karar çıkınca planlayabilirsin.', 'CONTENT_UNDER_REVIEW');
  screenChapter(chapter); // Refuses now what would be refused then; the text is checked again when it opens.
  const scheduled = await Chapter.findOneAndUpdate({ _id: chapter._id, isDeleted: false, isHidden: true, heldByReview: { $ne: true } },
    { $set: { publishAt: time, scheduleState: 'SCHEDULED', announcePending: true } }, { returnDocument: 'after' });
  if (!scheduled) throw fail('Bu bölüm okurlara açık. Planlamak için önce gizle.', 'CONFLICT');
  await updateBookTotalPageCount(book._id);
  return scheduled;
}

export async function cancelChapterSchedule(context, { chapterId }) {
  const { chapter, book } = await ownChapter(context.user, chapterId);
  await Chapter.updateOne({ _id: chapter._id, scheduleState: { $ne: null } }, { $unset: { publishAt: 1, scheduleState: 1 } });
  await updateBookTotalPageCount(book._id);
  return Chapter.findById(chapter._id);
}

async function block(chapter, book, reason) {
  const { modifiedCount } = await Chapter.updateOne({ _id: chapter._id, scheduleState: 'SCHEDULED', updatedAt: chapter.updatedAt }, { $set: { scheduleState: 'BLOCKED' } });
  if (!modifiedCount) return;
  await Notification.create({ userId: book.authorId, type: 'MODERATION', title: 'Planladığın bölüm yayımlanmadı', message: `"${chapter.title}": ${reason}`, icon: '🗓️',
    meta: { bookId: String(chapter.bookId), chapterId: String(chapter._id) } });
}

/** Opens one chapter whose time has come. Only the run whose write succeeds tells the followers. */
async function publish(chapter) {
  const book = await Book.findOne({ _id: chapter.bookId, isDeleted: false });
  if (!book) return false;
  if (digitalState(book) !== 'PUBLISHED') { await block(chapter, book, 'kitabın taslakta. Kitabı yayınlayıp bölümü yeniden planlayabilirsin.'); return false; }
  if (!chapterWordCount(chapter.content) && !/<img\b/iu.test(chapter.content || '')) { await block(chapter, book, 'bölümde metin yok.'); return false; }
  let screened;
  try { screened = screenChapter(chapter); }
  catch (error) {
    if (error.extensions?.code !== 'CONTENT_BLOCKED') throw error;
    await block(chapter, book, error.message);
    return false;
  }
  // updatedAt: a text saved after the check above is looked at in the next round instead.
  const { modifiedCount } = await Chapter.updateOne({ _id: chapter._id, scheduleState: 'SCHEDULED', publishAt: chapter.publishAt, updatedAt: chapter.updatedAt, isDeleted: false, heldByReview: { $ne: true } },
    { $set: { isHidden: false }, $unset: { publishAt: 1, scheduleState: 1 } });
  if (!modifiedCount) return false;
  await recordChapter(chapter, book, screened);
  await updateBookTotalPageCount(book._id);
  await announceOnce(chapter, book);
  return true;
}

/** Returns how many chapters were opened. A server that was asleep catches up here. */
export async function publishDueChapters({ now = new Date() } = {}) {
  const due = await Chapter.find({ scheduleState: 'SCHEDULED', publishAt: { $lte: now }, isDeleted: false, heldByReview: { $ne: true }, authorId: { $nin: await inactiveUserIds() } })
    .sort({ publishAt: 1, _id: 1 }).limit(BATCH);
  let opened = 0;
  for (const chapter of due) {
    try { if (await publish(chapter)) opened++; } catch (error) { console.error('Scheduled chapter failed:', String(chapter._id), error.name); }
  }
  return opened;
}
