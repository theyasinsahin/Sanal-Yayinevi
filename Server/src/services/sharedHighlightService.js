import mongoose from 'mongoose';
import sanitizeHtml from 'sanitize-html';
import { GraphQLError } from 'graphql';
import Chapter from '../models/chapter.js';
import User from '../models/user.js';
import SharedHighlight from '../models/sharedHighlight.js';
import HighlightMute from '../models/highlightMute.js';
import { forgetSource } from './notebookService.js';
import { readableChapter } from '../utils/chapterAccess.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import { blockedByUser, usersBlocking, validatePickedPeople, MAX_PICKED_PEOPLE } from './userBlockService.js';

export const MIN_LINE = 3;
export const MAX_LINE = 500;
export const MAX_CONTEXT = 32;
export const MAX_LINES_PER_CHAPTER = 50;
const MAX_MUTES = 500;
const VISIBLE_LIMIT = 500;
const active = { isDeleted: false, isActive: { $ne: false } };
const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });
const ok = message => ({ code: 200, message });
const id = value => {
  if (!mongoose.isObjectIdOrHexString(value)) throw fail('Geçersiz kayıt.');
  return new mongoose.Types.ObjectId(String(value));
};
const person = user => user && ({ id: String(user._id), username: user.username, fullName: user.fullName || '', profilePicture: user.profilePicture || '' });

/** Plain text of a chapter, one paragraph/line per row, so a line can be checked against what readers actually see. */
export function chapterPlainText(content) {
  const rows = String(content || '').replace(/<\/(?:p|div|h[1-4]|li|blockquote|pre)>|<br\s*\/?>/gi, '\n');
  return sanitizeHtml(rows, { allowedTags: [], allowedAttributes: {} }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

function cleanAnchor(anchor) {
  const whole = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
  const { paragraphIndex, start, end, text } = anchor || {};
  if (!whole(paragraphIndex, 20000) || !whole(start, 600000) || !whole(end, 600000) || end <= start || typeof text !== 'string') throw fail('Seçilen satır geçersiz.');
  if (text.length !== end - start) throw fail('Seçilen satır geçersiz.');
  if (text.length > MAX_LINE) throw fail(`En fazla ${MAX_LINE} karakterlik bir satırı çizebilirsiniz.`);
  if (text.trim().length < MIN_LINE || /[\r\n]/.test(text)) throw fail(text.trim().length < MIN_LINE ? `En az ${MIN_LINE} karakterlik bir satır seçin.` : 'Çizgi tek bir paragrafın içinde olmalı.');
  const context = value => String(value ?? '').slice(0, MAX_CONTEXT);
  return { paragraphIndex, start, end, text, prefix: context(anchor.prefix).slice(-MAX_CONTEXT), suffix: context(anchor.suffix) };
}

async function peopleById(ids, hidden = new Set()) {
  const unique = [...new Set(ids.map(String))].filter(value => !hidden.has(value));
  if (!unique.length) return new Map();
  const users = await User.find({ _id: { $in: unique }, ...active }).select('username fullName profilePicture').lean();
  return new Map(users.map(user => [String(user._id), person(user)]));
}

function view(line, viewerId, people) {
  const mine = String(line.ownerId) === String(viewerId);
  return {
    id: String(line._id), chapterId: String(line.chapterId), anchor: line.anchor, createdAt: line.createdAt.toISOString(), mine,
    owner: people.get(String(line.ownerId)) || null,
    recipients: mine ? line.recipients.map(recipient => people.get(String(recipient))).filter(Boolean) : [],
  };
}

/** `personal` allows a line that is shown to nobody else. The caller checks the package for both kinds. */
export async function createSharedHighlight(userId, { chapterId, anchor, recipientIds, personal = false }) {
  const owner = await User.findOne({ _id: userId, ...active }).select('_id').lean();
  if (!owner) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  const chapter = await readableChapter(chapterId, await User.findById(userId));
  if (!chapter) throw fail('Bu bölümün içeriğine erişiminiz yok.', 'FORBIDDEN');
  const clean = cleanAnchor(anchor);
  const recipients = await validatePickedPeople(userId, recipientIds, { max: MAX_PICKED_PEOPLE });
  if (!recipients.length && !personal) throw fail('Çizgiyi paylaşmak için en az bir kişi seçin.');
  const { content } = await Chapter.findById(chapter._id).select('content').lean();
  if (!chapterPlainText(content).includes(clean.text)) throw fail('Seçtiğiniz metin bölümde bulunamadı. Sayfayı yenileyip yeniden deneyin.');
  const same = { chapterId: chapter._id, ownerId: userId, 'anchor.paragraphIndex': clean.paragraphIndex, 'anchor.start': clean.start, 'anchor.end': clean.end, 'anchor.text': clean.text };
  let line = await SharedHighlight.findOne(same);
  if (line) {
    const merged = [...new Set([...line.recipients, ...recipients].map(String))];
    if (merged.length > MAX_PICKED_PEOPLE) throw fail(`Bir çizgiyi en fazla ${MAX_PICKED_PEOPLE} kişiyle paylaşabilirsiniz.`);
    line.recipients = merged.map(value => new mongoose.Types.ObjectId(value));
    line.hiddenBy = line.hiddenBy.filter(hidden => !recipients.some(recipient => String(recipient) === String(hidden)));
    await line.save();
  } else {
    if (await SharedHighlight.countDocuments({ chapterId: chapter._id, ownerId: userId }) >= MAX_LINES_PER_CHAPTER) {
      throw fail(`Bir bölümde en fazla ${MAX_LINES_PER_CHAPTER} çizgi paylaşabilirsiniz. Eskilerini silin.`);
    }
    line = await SharedHighlight.create({ chapterId: chapter._id, bookId: chapter.bookId, ownerId: userId, recipients,
      anchor: { ...clean, chapterRevision: new Date(chapter.updatedAt).getTime() } });
  }
  const people = await peopleById([userId, ...line.recipients]);
  return view(line, userId, people);
}

/** Lines the reader may see in a chapter: their own, plus those shared with them unless hidden, muted, blocked or switched off. */
export async function getSharedHighlights(chapterId, viewer) {
  if (!viewer || !mongoose.isObjectIdOrHexString(chapterId)) return [];
  const viewerId = viewer._id;
  const chapter = await readableChapter(chapterId, viewer);
  if (!chapter) return [];
  const [me, blockedOut, blockedIn, mutes, inactive] = await Promise.all([
    User.findOne({ _id: viewerId, ...active }).select('privacySettings').lean(),
    blockedByUser(viewerId), usersBlocking(viewerId),
    HighlightMute.find({ userId: viewerId }).select('mutedUserId').lean(), inactiveUserIds(),
  ]);
  if (!me) return [];
  const refused = new Set([...blockedOut, ...blockedIn, ...mutes.map(mute => String(mute.mutedUserId)), ...inactive.map(String)]);
  const showFriends = me.privacySettings?.showFriendHighlights !== false;
  const lines = await SharedHighlight.find({
    chapterId: chapter._id,
    $or: [{ ownerId: viewerId }, ...(showFriends ? [{ recipients: viewerId, hiddenBy: { $ne: viewerId }, ownerId: { $nin: [...refused] } }] : [])],
  }).sort({ createdAt: 1, _id: 1 }).limit(VISIBLE_LIMIT).lean();
  const people = await peopleById(lines.flatMap(line => [line.ownerId, ...(String(line.ownerId) === String(viewerId) ? line.recipients : [])]),
    new Set([...blockedOut, ...blockedIn, ...inactive.map(String)]));
  return lines.map(line => view(line, viewerId, people)).filter(line => line.mine || line.owner);
}

export async function deleteSharedHighlight(userId, lineId) {
  const { deletedCount } = await SharedHighlight.deleteOne({ _id: id(lineId), ownerId: userId });
  if (!deletedCount) throw fail('Çizgi bulunamadı.', 'NOT_FOUND');
  await forgetSource(userId, 'LINE', lineId);
  return ok('Çizgi silindi.');
}

/** A recipient hides one line for themselves only. */
export async function hideSharedHighlight(userId, lineId) {
  const { matchedCount } = await SharedHighlight.updateOne({ _id: id(lineId), recipients: userId }, { $addToSet: { hiddenBy: userId } });
  if (!matchedCount) throw fail('Çizgi bulunamadı.', 'NOT_FOUND');
  return ok('Çizgi gizlendi.');
}

export async function muteHighlightSender(userId, senderId) {
  const target = id(senderId);
  if (String(target) === String(userId)) throw fail('Kendinizi sessize alamazsınız.');
  if (!await User.exists({ _id: target, ...active })) throw fail('Kullanıcı bulunamadı.', 'NOT_FOUND');
  if (!await HighlightMute.exists({ userId, mutedUserId: target }) && await HighlightMute.countDocuments({ userId }) >= MAX_MUTES) {
    throw fail(`En fazla ${MAX_MUTES} kişiyi sessize alabilirsiniz.`);
  }
  await HighlightMute.updateOne({ userId, mutedUserId: target }, { $setOnInsert: { userId, mutedUserId: target } }, { upsert: true });
  return ok('Bu kişinin çizgileri artık görünmeyecek.');
}

export async function unmuteHighlightSender(userId, senderId) {
  await HighlightMute.deleteOne({ userId, mutedUserId: id(senderId) });
  return ok('Sessize alma kaldırıldı.');
}

export async function getMutedHighlightSenders(userId) {
  const mutes = await HighlightMute.find({ userId }).sort({ createdAt: -1, _id: -1 }).limit(MAX_MUTES).lean();
  const users = await User.find({ _id: { $in: mutes.map(mute => mute.mutedUserId) } }).select('username fullName profilePicture isDeleted').lean();
  const byId = new Map(users.map(user => [String(user._id), user]));
  return mutes.map(mute => {
    const user = byId.get(String(mute.mutedUserId));
    return user && !user.isDeleted ? person(user) : { id: String(mute.mutedUserId), username: 'silinmiş-hesap', fullName: '', profilePicture: '' };
  });
}
