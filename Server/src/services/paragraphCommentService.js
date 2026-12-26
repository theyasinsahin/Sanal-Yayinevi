import { readableChapter } from '../utils/chapterAccess.js';
import { notifyMentions } from './mentionService.js';
import { heldFilter } from '../utils/moderationVisibility.js';
import { moderate } from './moderation/cases.js';
import User from '../models/user.js';
// src/services/paragraphCommentService.js
import { inactiveUserIds } from '../utils/activeUsers.js';
import mongoose from 'mongoose';
import ParagraphComment from '../models/paragraphComment.js';
import { blockedByUser, isBlockedBetween, usersBlocking, validatePickedPeople } from './userBlockService.js';

const populate = (query) =>
  query.populate('userId', 'username fullName profilePicture');

/**
 * What a reader may see: every public comment, their own, and private ones shared with them (unless a block lies between
 * them and the author), except texts of others that are under review. Listings AND counters use this, so a private comment never shows up even as a number.
 */
export async function commentVisibility(viewer) {
  const open = { visibility: { $ne: 'PRIVATE' } };
  if (!viewer?._id) return { ...open, ...heldFilter() };
  const refused = [...await blockedByUser(viewer._id), ...await usersBlocking(viewer._id)].map(id => new mongoose.Types.ObjectId(id));
  return { $or: [open, { userId: viewer._id }, { visibleTo: viewer._id, userId: { $nin: refused } }], ...heldFilter(viewer) };
}

export const getParagraphComments = async (chapterId, paragraphIndex, viewer) => {
  if (!await readableChapter(chapterId, viewer)) return [];
  return await populate(
    ParagraphComment.find({ chapterId, paragraphIndex, isDeleted: { $ne: true }, userId: { $nin: await inactiveUserIds() }, ...await commentVisibility(viewer) }).sort({ createdAt: 1 })
  );
};

export const getParagraphCommentCounts = async (chapterId, viewer) => {
  if (!await readableChapter(chapterId, viewer)) return [];
  const results = await ParagraphComment.aggregate([
    { $match: { isDeleted: { $ne: true }, userId: { $nin: await inactiveUserIds() }, chapterId: new mongoose.Types.ObjectId(chapterId), ...await commentVisibility(viewer) } },
    { $group: { _id: '$paragraphIndex', count: { $sum: 1 } } },
    { $project: { paragraphIndex: '$_id', count: 1, _id: 0 } },
  ]);
  return results;
};

// Only the reader's own comments are counted, so this reveals nothing about other people.
export const getMyCommentedChapters = async (bookId, viewer) => {
  if (!viewer?._id || !mongoose.isValidObjectId(bookId)) return [];
  const results = await ParagraphComment.aggregate([
    { $match: { userId: viewer._id, bookId: new mongoose.Types.ObjectId(String(bookId)), isDeleted: { $ne: true } } },
    { $group: { _id: '$chapterId', count: { $sum: 1 } } },
  ]);
  return results.map(({ _id, count }) => ({ chapterId: String(_id), count }));
};

export const addParagraphComment = async (userId, { bookId, chapterId, paragraphIndex, content, visibility = 'PUBLIC', recipientIds = [], isSpoiler = false, maskPersonalInfo }) => {
  if (!await readableChapter(chapterId, await User.findById(userId), bookId)) throw new Error('Bu bölümün içeriğine erişiminiz yok.');
  const isPrivate = visibility === 'PRIVATE';
  // Only the author and the chosen people see a private comment; an empty list is a note to oneself.
  const visibleTo = isPrivate ? await validatePickedPeople(userId, recipientIds) : [];
  // Private comments are correspondence, so they are not screened.
  const check = isPrivate ? null : moderate('PARAGRAPH_COMMENT', { content }, { maskPersonalInfo });
  if (check) content = check.values.content;
  const comment = new ParagraphComment({ userId, bookId, chapterId, paragraphIndex, content, ...check?.state, visibility: isPrivate ? 'PRIVATE' : 'PUBLIC', visibleTo, isSpoiler: Boolean(isSpoiler) });
  await check?.record(comment, { bookId, authorId: userId });
  const saved = await comment.save();
  if (check?.held) return await populate(ParagraphComment.findById(saved._id));
  // A private comment only tags people who can see it, so a tag never reveals it to anyone else.
  await notifyMentions({ actorId: userId, content, type: 'PARAGRAPH_MENTION', message: 'Bir paragraf yorumunda etiketlendin.',
    meta: { bookId: String(bookId), chapterId: String(chapterId), paragraphIndex, commentId: String(saved._id) },
    canAccess: async recipient => {
      if (isPrivate && (!visibleTo.some(id => String(id) === String(recipient._id)) || await isBlockedBetween(userId, recipient._id))) return false;
      return readableChapter(chapterId, recipient, bookId);
    } });
  return await populate(ParagraphComment.findById(saved._id));
};

export const deleteParagraphComment = async (id, userId) => {
  const comment = await ParagraphComment.findById(id);
  if (!comment) throw new Error('Yorum bulunamadı.');
  if (comment.userId.toString() !== userId.toString()) throw new Error('Yetkisiz işlem.');
  await ParagraphComment.findByIdAndDelete(id);
  return { code: 200, message: 'Yorum silindi.' };
};

export const toggleParagraphCommentLike = async (id, userId) => {
  const viewer = await User.findById(userId);
  const comment = await ParagraphComment.findOne({ _id: id, ...await commentVisibility(viewer) });
  if (!comment) throw new Error('Yorum bulunamadı.');
  if (!await readableChapter(comment.chapterId, viewer)) throw new Error('Bu bölüme erişiminiz yok.');
  comment.likedBy.includes(userId)
    ? comment.likedBy.pull(userId)
    : comment.likedBy.push(userId);
  await comment.save();
  return await populate(ParagraphComment.findById(id));
};
