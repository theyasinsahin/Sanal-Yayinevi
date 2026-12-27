import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import Comment from '../../models/comment.js';
import ParagraphComment from '../../models/paragraphComment.js';
import QuoteComment from '../../models/quoteComment.js';
import Quote from '../../models/quote.js';
import SessionEntry from '../../models/sessionEntry.js';
import PrintedBookReading from '../../models/printedBookReading.js';
import Chapter from '../../models/chapter.js';
import Book from '../../models/book.js';
import Session from '../../models/session.js';
import User from '../../models/user.js';
import Message from '../../models/message.js';
import ModerationCase from '../../models/moderationCase.js';
import Conversation from '../../models/conversation.js';
import { canReadBook } from '../../utils/bookAccess.js';
import { readableChapter } from '../../utils/chapterAccess.js';
import { canViewLibrary } from '../../utils/profileAccess.js';
import { requireQuote } from '../../utils/quoteAccess.js';
import { HELD, heldFilter } from '../../utils/moderationVisibility.js';
import { notifyAuthor } from './cases.js';
import { commentVisibility } from '../paragraphCommentService.js';
import { plainSummary } from '../socialShareService.js';

export const targetMissing = () => new GraphQLError('İçerik bulunamadı veya erişiminiz yok.', { extensions: { code: 'NOT_FOUND' } });
const sameId = (a, b) => Boolean(a && b) && String(a) === String(b);
const live = { isDeleted: { $ne: true } };

async function readableRoom(sessionId, viewer) {
  const room = await Session.findOne({ _id: sessionId, isDeleted: false }).lean();
  if (!room || sameId(room.createdBy, viewer._id) || room.type === 'OPEN') return room;
  if (room.type === 'FOLLOWERS_ONLY') return await User.exists({ _id: room.createdBy, followers: viewer._id }) ? room : null;
  // Private rooms are entered with a code that is not kept; people who wrote there have shown that they know it.
  return await SessionEntry.exists({ sessionId, userId: viewer._id }) ? room : null;
}
const bookIsReadable = async (id, viewer) => canReadBook(await Book.findById(id).lean(), viewer);

const TEXT_HOLD = { held: { moderationState: HELD }, open: { moderationState: 'VISIBLE' } };
const CHAPTER_HOLD = { held: { isHidden: true, heldByReview: true, publishAt: null, scheduleState: null }, open: { isHidden: false, heldByReview: false } };

/**
 * What can be reported and moderated. `resource` is the name in the admin data screen, whose audited writes carry out
 * every removal. `readable(record, viewer)` keeps a report from revealing something the reporter may not see.
 */
export const targets = {
  COMMENT: { model: Comment, resource: 'Comment', label: 'yorumun', holdable: true, author: record => record.userId, book: record => record.bookId, text: record => record.content,
    readable: (record, viewer) => bookIsReadable(record.bookId, viewer) },
  PARAGRAPH_COMMENT: { model: ParagraphComment, resource: 'ParagraphComment', label: 'paragraf yorumun', holdable: true, author: record => record.userId, book: record => record.bookId, text: record => record.content,
    place: record => ({ chapterId: String(record.chapterId), paragraphIndex: record.paragraphIndex }),
    readable: async (record, viewer) => await ParagraphComment.exists({ _id: record._id, ...await commentVisibility(viewer) }) && await readableChapter(record.chapterId, viewer) },
  QUOTE: { model: Quote, resource: 'Quote', label: 'alıntın', holdable: true, author: record => record.userId, book: record => record.bookId,
    text: record => [record.text, record.isRepost ? '' : record.note, record.repostComment].filter(Boolean).join('\n\n'),
    readable: (record, viewer) => requireQuote(String(record._id), viewer).catch(() => null) },
  QUOTE_COMMENT: { model: QuoteComment, resource: 'QuoteComment', label: 'alıntı yorumun', holdable: true, author: record => record.userId, text: record => record.content,
    place: record => ({ quoteId: String(record.quoteId) }), readable: (record, viewer) => requireQuote(String(record.quoteId), viewer).catch(() => null) },
  SESSION_ENTRY: { model: SessionEntry, resource: 'SessionEntry', label: 'oda yazın', holdable: true, author: record => record.userId, text: record => record.content,
    place: record => ({ sessionId: String(record.sessionId) }), readable: (record, viewer) => readableRoom(record.sessionId, viewer) },
  PRINTED_READING: { model: PrintedBookReading, resource: 'PrintedBookReading', label: 'kitap değerlendirmen', holdable: true, author: record => record.userId, book: record => record.bookId, text: record => record.review,
    readable: async (record, viewer) => canViewLibrary(await User.findById(record.userId), viewer) },
  // Only the classifier's most serious finding hides a chapter; reports never do.
  CHAPTER: { model: Chapter, resource: 'Chapter', label: 'bölümün', hold: CHAPTER_HOLD, author: record => record.authorId, book: record => record.bookId, text: record => `${record.title}\n\n${plainSummary(record.content, 1500)}`,
    readable: (record, viewer) => readableChapter(record._id, viewer) },
  BOOK: { model: Book, resource: 'Book', label: 'kitabın', author: record => record.authorId || record.submittedBy, book: record => record._id, text: record => `${record.title}\n\n${record.description || ''}`,
    readable: (record, viewer) => canReadBook(record, viewer) },
  // Rooms and profiles have no archive of their own: a moderator closes the room or clears the profile text.
  SESSION: { model: Session, resource: 'Session', label: 'odan', author: record => record.createdBy, text: record => `${record.title}\n\n${record.description || ''}${record.rules ? `\n\n${record.rules}` : ''}`,
    readable: (record, viewer) => readableRoom(record._id, viewer), removal: () => ({ isActive: false }) },
  PROFILE: { model: User, resource: 'User', label: 'profil metnin', author: record => record._id, text: record => `${record.fullName || record.username}\n\n${record.bio || ''}`,
    readable: record => record.isActive !== false,
    removal: (record, fields) => ({ ...(record.bio && (!fields.length || fields.includes('bio')) ? { bio: '' } : {}), ...(fields.includes('fullName') && record.fullName !== record.username ? { fullName: record.username } : {}) }) },
  // A private message is only ever looked at when someone in that conversation reports it.
  MESSAGE: { model: Message, resource: 'Message', label: 'mesajın', author: record => record.senderId, text: record => record.content,
    readable: (record, viewer) => Conversation.exists({ _id: record.conversationId, participants: viewer._id }) },
};

const holdOf = target => (target.holdable ? TEXT_HOLD : target.hold);
export const isHeld = (target, record) => (target.hold ? record.heldByReview === true : record.moderationState === HELD);

/** Hides the target of an open case until an administrator decides, and tells its author once. */
export async function holdTarget(target, record, cause) {
  const { held } = holdOf(target);
  const { modifiedCount } = await target.model.updateOne({ _id: record.targetId, isDeleted: { $ne: true }, $nor: [held] }, { $set: held }, { timestamps: false });
  if (!modifiedCount) return false;
  await ModerationCase.updateOne({ _id: record._id }, { $set: { decision: 'HOLD_FOR_REVIEW' } });
  await notifyAuthor(record, 'İçeriğin incelemede', `Bir ${target.label} ${cause} incelemeye alındı. Sonuçlanana kadar yalnız sen görürsün.`);
  return true;
}
/** Shows a held target again. Returns whether it was held. */
export async function releaseTarget(target, targetId, session = null) {
  const hold = holdOf(target);
  return Boolean(hold && (await target.model.updateOne({ _id: targetId, ...hold.held }, { $set: hold.open }, { session, timestamps: false })).modifiedCount);
}

export async function findTarget(targetType, targetId, viewer) {
  const target = targets[targetType];
  if (!target || !mongoose.isObjectIdOrHexString(targetId)) throw targetMissing();
  const record = await target.model.findOne({ _id: targetId, ...live, ...(target.holdable ? heldFilter(viewer) : {}) });
  if (!record || !await target.readable(record, viewer)) throw targetMissing();
  return { target, record };
}
