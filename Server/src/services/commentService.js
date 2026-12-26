import { heldFilter } from '../utils/moderationVisibility.js';
import { moderate } from './moderation/cases.js';
import { notifyUser } from './notificationService.js';
import { mentionedUsernames, notifyMentions } from './mentionService.js';
import { canReadBook } from '../utils/bookAccess.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import Comment from '../models/comment.js';
import Book from '../models/book.js';
import * as ScoreService from './scoreService.js';
import { visiblePrintedFilter } from '../utils/printedBooks.js';
import { paginate } from '../security/pagination.js';

// --- OKUMA İŞLEMLERİ ---
// Varsayılan olarak silinmiş (isDeleted: true) yorumlar hariç tutulur.
export const findCommentById = async (id, { includeDeleted = false, viewer } = {}) => {
  const query = { _id: id, ...(includeDeleted ? {} : heldFilter(viewer)) };
  if (!includeDeleted) query.isDeleted = false;
  return await Comment.findOne(query);
};

export const findCommentsByBookId = async (bookId, viewer) => {
  return await Comment.find({ bookId, isDeleted: false, ...heldFilter(viewer), userId: { $nin: await inactiveUserIds() } }).sort({ date: -1 });
};

export const findCommentsByUserId = async (userId, viewer) => {
  return await Comment.find({ userId, isDeleted: false, ...heldFilter(viewer) }).sort({ date: -1 });
};

export const findAllComments = async (options = {}, viewer) => {
  return await paginate(Comment.find({ isDeleted: false, ...heldFilter(viewer), userId: { $nin: await inactiveUserIds() } }).sort({ date: -1, _id: -1 }), options);
};

// Bir yoruma gelen yanıtları bulmak için (Nested Comments)
export const findRepliesByParentId = async (parentCommentId) => {
  return await Comment.find({ _id: { $in: parentCommentId.replies }, isDeleted: false, ...heldFilter(), userId: { $nin: await inactiveUserIds() } });
};

// --- YAZMA İŞLEMLERİ ---
export const createComment = async ({ maskPersonalInfo, ...data }) => {
  if (!await Book.exists({ ...visiblePrintedFilter, _id: data.bookId, isDeleted: false })) throw new Error('Kitap bulunamadı veya henüz yayımlanmadı.');
  const check = moderate('COMMENT', { content: data.content }, { maskPersonalInfo });
  const newComment = new Comment({ ...data, ...check.values, ...check.state });
  await check.record(newComment, { bookId: data.bookId, authorId: data.userId });
  const savedComment = await newComment.save();
  // Nobody hears about a comment that is still under review.
  if (check.held) return savedComment;

  await ScoreService.onCommentCreated(data.userId, savedComment._id);
  const book = await Book.findById(data.bookId);
  if (book) {
    const mentioned = await notifyMentions({ actorId: data.userId, content: savedComment.content,
      message: `${book.title} kitabının yorumunda etiketlendin.`, meta: { bookId: String(book._id), commentId: String(savedComment._id) },
      canAccess: recipient => canReadBook(book, recipient) });
    if (!mentioned.has(String(book.authorId))) await notifyUser(book.authorId, 'bookComment', { type: 'COMMENT_RECEIVED', title: 'Kitabına yorum yapıldı', message: book.title + ' kitabına yeni bir yorum geldi.', icon: '💬', meta: { bookId: book._id, commentId: String(savedComment._id) } }, data.userId);
  }

  return await savedComment;
};

// SOFT DELETE — tek bir yorumu işaretler (reply zincirine dokunmaz)
export const deleteComment = async (id) => {
  return await Comment.findOneAndUpdate(
    { _id: id, isDeleted: false },
    { isDeleted: true, deletedAt: new Date() },
    { returnDocument: 'after' }
  );
};

export const toggleLike = async (commentId, userId) => {
  const comment = await Comment.findOne({ _id: commentId, isDeleted: false, ...heldFilter(userId) });
  if (!comment) throw new Error("Yorum bulunamadı.");

  const index = comment.likedBy.indexOf(userId);
  if (index === -1) {
    comment.likedBy.push(userId); // Beğen
  } else {
    comment.likedBy.splice(index, 1); // Beğeniyi çek
  }
  return await comment.save();
};

// REPLY OLUŞTURMA
export const createReply = async (user, bookId, content, parentCommentId, { maskPersonalInfo } = {}) => {
  if (!await Book.exists({ ...visiblePrintedFilter, _id: bookId, isDeleted: false })) throw new Error('Kitap bulunamadı veya henüz yayımlanmadı.');
  const targetComment = await Comment.findOne({ _id: parentCommentId, isDeleted: false, ...heldFilter(user) }).populate('userId', 'username isDeleted isActive');
  if (!targetComment) throw new Error("Hedef yorum bulunamadı.");
  if (String(targetComment.bookId) !== String(bookId)) throw new Error('Yorum bu kitaba ait değil.');

  // Keep the flattened reply tree, but mention the actual target's author.
  const rootCommentId = targetComment.parentId || parentCommentId;
  const recipient = targetComment.userId;
  const username = recipient && !recipient.isDeleted && recipient.isActive !== false ? recipient.username : null;
  const check = moderate('COMMENT', { content: content.trim() }, { maskPersonalInfo });
  const text = check.values.content;
  if (!text || (username && text === `@${username}`)) throw new Error('Yanıt metni boş olamaz.');
  const finalContent = username && !mentionedUsernames(text).includes(username) ? `@${username} ${text}` : text;

  const newReply = new Comment({
    userId: user._id,
    bookId,
    content: finalContent,
    parentId: rootCommentId,
    date: new Date().toISOString(),
    ...check.state,
  });
  await check.record(newReply, { bookId, authorId: user._id });

  const savedReply = await newReply.save();

  // Ana yoruma reply referansını ekle
  await Comment.findByIdAndUpdate(rootCommentId, { $push: { replies: savedReply._id } });
  if (check.held) return savedReply;

  const book = await Book.findById(bookId);
  await notifyMentions({ actorId: user._id, content: savedReply.content,
    message: `${book.title} kitabının yorum yanıtında etiketlendin.`, meta: { bookId: String(bookId), commentId: String(savedReply._id) },
    canAccess: recipient => canReadBook(book, recipient) });

  return savedReply;
};

// YORUM SİLME (SOFT DELETE — kendisi ve tüm yanıtları)
export const deleteCommentRecursive = async (commentId) => {
  const comment = await Comment.findOne({ _id: commentId, isDeleted: false });
  if (!comment) throw new Error("Yorum bulunamadı.");

  const now = new Date();

  // 1. Alt yanıtları soft-delete et
  const replyIds = comment.replies || [];
  if (replyIds.length > 0) {
    await Comment.updateMany(
      { _id: { $in: replyIds } },
      { isDeleted: true, deletedAt: now }
    );
  }

  // 2. Eğer bu bir yanıtsa, ana yorumdan referansı sil (döküman hâlâ duruyor, sadece liste temizleniyor)
  if (comment.parentId) {
    await Comment.findByIdAndUpdate(comment.parentId, { $pull: { replies: commentId } });
  }

  // 3. Kitabın comments referans listesinden çıkar
  await Book.findByIdAndUpdate(comment.bookId, { $pull: { comments: commentId } });

  // 4. Kendisini soft-delete et
  comment.isDeleted = true;
  comment.deletedAt = now;
  await comment.save();

  return { code: 200, message: "Yorum ve yanıtları silindi." };
};

// Bir kitap soft-delete edildiğinde tüm yorumlarını soft-delete etmek için
// bookService.softDeleteBook() tarafından çağrılır.
export const softDeleteCommentsByBookId = async (bookId) => {
  await Comment.updateMany(
    { bookId, isDeleted: false },
    { isDeleted: true, deletedAt: new Date() }
  );
};
