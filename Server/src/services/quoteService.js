import { hiddenChapterIds } from '../utils/chapterAccess.js';
// src/services/quoteService.js
import { notifyUser } from './notificationService.js';
import { notifyMentions } from './mentionService.js';
import User from '../models/user.js';
import { canViewProfile } from '../utils/profileAccess.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import Quote from '../models/quote.js';
import QuoteComment from '../models/quoteComment.js';
import { forgetSource } from './notebookService.js';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import { isPrintedBook } from '../utils/printedBooks.js';
import * as ScoreService from './scoreService.js';
import { publicQuoteFilter, quoteVisibilityFilter, requireQuote } from '../utils/quoteAccess.js';
import { heldFilter } from '../utils/moderationVisibility.js';
import { moderate } from './moderation/cases.js';
import { literalSearch } from '../security/search.js';
import { canReadBook } from '../utils/bookAccess.js';
import mongoose from 'mongoose';

async function readableQuoteBooks(quotes, viewer) {
  const ids = [...new Set(quotes.map(quote => String(quote.bookId?._id || quote.bookId?.id || quote.bookId)).filter(id => /^[a-f0-9]{24}$/i.test(id)))];
  const [books, inactive] = await Promise.all([Book.find({ _id: { $in: ids } }).lean(), inactiveUserIds()]);
  const hiddenAuthors = new Set(inactive.map(String));
  const visible = new Set(books.filter(book => canReadBook(book, viewer) && !hiddenAuthors.has(String(book.authorId))).map(book => String(book._id)));
  return quotes.filter(quote => visible.has(String(quote.bookId?._id || quote.bookId?.id || quote.bookId)));
}

// Metni normalize et: başını/sonunu temizle, noktalama kaldır, küçük harfe çevir
export const normalizeText = (text) => {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\w\s]/g, '') // noktalama işaretlerini kaldır
    .replace(/\s+/g, ' ')    // çoklu boşlukları tek boşluğa indir
    .trim();
};

const populateQuote = (query) => {
  return query
    .populate('userId', 'username fullName profilePicture')
    .populate('bookId', 'title imageUrl kind authorId publicationStatus printedAuthor publisher publicationYear isbn')
    .populate({
      path: 'originalQuoteId',
      match: { isDeleted: { $ne: true }, ...publicQuoteFilter() },
      populate: [
        { path: 'userId', select: 'username fullName profilePicture' },
        { path: 'bookId', select: 'title imageUrl kind authorId publicationStatus printedAuthor publisher publicationYear isbn' },
      ]
    });
};

function duplicateFilter(normalizedText, bookId, userId, visibility) {
  return { normalizedText, bookId, isRepost: false, isDeleted: { $ne: true },
    ...(visibility === 'PRIVATE' ? { visibility: 'PRIVATE', userId } : publicQuoteFilter()) };
}

export const checkQuoteExists = async (text, bookId, viewer, visibility = 'PUBLIC') => {
  const userId = viewer?._id || viewer?.id;
  if (visibility === 'PRIVATE' && !userId) return { exists: false, quote: null };
  const normalized = normalizeText(text);
  const existing = await populateQuote(
    Quote.findOne({ chapterId: { $nin: await hiddenChapterIds() }, ...duplicateFilter(normalized, bookId, userId, visibility), userId: visibility === 'PRIVATE' ? userId : { $nin: await inactiveUserIds() } })
  );
  const visible = existing && (await readableQuoteBooks([existing], viewer)).length;
  return { exists: !!visible, quote: visible ? existing : null };
};

export const createQuote = async (userId, { maskPersonalInfo, ...data }) => {
  const visibility = data.visibility ?? 'PUBLIC';
  if (!['PUBLIC', 'PRIVATE'].includes(visibility)) throw new Error('Geçerli bir alıntı görünürlüğü seçin.');
  const book = await Book.findOne({ _id: data.bookId, isDeleted: false });
  if (!book) throw new Error('Kitap bulunamadı.');
  if (!isPrintedBook(book) && (!canReadBook(book, await User.findById(userId)) || book.status === 'DRAFT')) throw new Error('Yayımlanmış bir kitap gerekli.');
  const chapterExists = data.chapterId && await Chapter.exists({ _id: data.chapterId, bookId: book._id, isDeleted: false, isHidden: { $ne: true } });
  if (isPrintedBook(book)) {
    if (book.publicationStatus !== 'APPROVED') throw new Error('Kitap henüz kataloğa alınmadı.');
    if (!data.text || data.text.trim().length < 10 || data.text.length > 1000) throw new Error('Alıntı 10–1000 karakter olmalıdır.');
    if (data.note && data.note.length > 1000) throw new Error('Alıntı notu en fazla 1000 karakter olabilir.');
    if (data.chapterId && !chapterExists) throw new Error('Bu kitaba ait bir bölüm seçin.');
    if ((!data.chapterId || data.pageNumber != null) && (!Number.isInteger(data.pageNumber) || data.pageNumber < 1 || data.pageNumber > book.pageCount)) throw new Error('Kitaptaki geçerli bir sayfa numarasını girin.');
    if (!data.chapterId) data = { ...data, chapterTitle: '', chapterIndex: undefined, location: undefined };
  } else {
    if (!chapterExists) throw new Error('Bu kitaba ait bir bölüm seçin.');
  }
  // Private quotes are notes to oneself, so they are not screened.
  const check = visibility === 'PUBLIC' ? moderate('QUOTE', { text: data.text, note: data.note }, { maskPersonalInfo }) : null;
  data = { ...data, ...check?.values };
  const normalized = normalizeText(data.text);

  // Çakışma kontrolü
  const existing = await Quote.findOne(duplicateFilter(normalized, data.bookId, userId, visibility));
  if (existing) throw new Error('QUOTE_EXISTS:' + existing._id.toString());

  const quote = new Quote({ 
    userId, 
    ...data,
    visibility,
    normalizedText: normalized,
    ...check?.state,
  });
  await check?.record(quote, { bookId: data.bookId, authorId: userId });
  const saved = await quote.save();
  if (check?.held) return await populateQuote(Quote.findById(saved._id));

  if (visibility === 'PUBLIC') await ScoreService.onQuoteCreated(userId, saved._id);
  if (visibility === 'PUBLIC') await notifyMentions({ actorId: userId, content: saved.note, type: 'QUOTE_MENTION',
    message: 'Bir alıntının notunda etiketlendin.', meta: { quoteId: String(saved._id) }, canAccess: recipient => canReadBook(book, recipient) });

  return await populateQuote(Quote.findById(saved._id));
};

export const repostQuote = async (userId, originalQuoteId, repostComment, isSpoiler, { maskPersonalInfo } = {}) => {
  const original = await requireQuote(originalQuoteId, { _id: userId }, { publicOnly: true });

  // Aynı kullanıcı zaten repost etmiş mi?
  if (original.repostedBy.includes(userId)) {
    throw new Error('Bu alıntıyı zaten yeniden paylaştınız.');
  }

  // The quoted text was screened when it was first shared; only the new comment is checked.
  const check = moderate('QUOTE', { repostComment }, { maskPersonalInfo });
  repostComment = check.values.repostComment;

  // Repost kaydını oluştur
  const repost = new Quote({
    text: original.text,
    normalizedText: original.normalizedText,
    note: original.note,
    userId,
    visibility: 'PUBLIC',
    bookId: original.bookId,
    chapterId: original.chapterId,
    pageNumber: original.pageNumber,
    chapterTitle: original.chapterTitle,
    chapterIndex: original.chapterIndex,
    location: original.location,
    isRepost: true,
    originalQuoteId,
    repostComment: repostComment || '',
    isSpoiler: isSpoiler !== undefined ? isSpoiler : original.isSpoiler,
    ...check.state,
  });
  await check.record(repost, { bookId: original.bookId, authorId: userId });
  await repost.save();

  if (!check.held) await ScoreService.onRepostCreated(userId, originalQuoteId);

  // Orijinal alıntıya repostlayanı ekle
  await Quote.findByIdAndUpdate(originalQuoteId, {
    $push: { repostedBy: userId }
  });

  if (!check.held) await notifyMentions({ actorId: userId, content: repostComment || '', type: 'QUOTE_MENTION',
    message: 'Bir alıntı paylaşımında etiketlendin.', meta: { quoteId: String(repost._id) } });

  return await populateQuote(Quote.findById(repost._id));
};

export const getQuotesByUser = async (userId, viewer) => {
  if (!canViewProfile(await User.findById(userId), viewer)) return [];
  const quotes = await populateQuote(Quote.find({ userId, isDeleted: false, chapterId: { $nin: await hiddenChapterIds() }, $and: [quoteVisibilityFilter(viewer)] }).sort({ createdAt: -1 }));
  return readableQuoteBooks(quotes.filter(quote => !quote.isRepost || quote.originalQuoteId), viewer);
};

export const getQuotesByBook = async (bookId, viewer) => {
  const quotes = await populateQuote(
    Quote.find({ bookId, chapterId: { $nin: await hiddenChapterIds() }, isRepost: false, isDeleted: { $ne: true }, userId: { $nin: await inactiveUserIds() }, $and: [quoteVisibilityFilter(viewer)] }).sort({ createdAt: -1 })
  );
  return readableQuoteBooks(quotes, viewer);
};


// Public quotes of one book, most liked first (or newest), in pages. The book page shows the
// top three without spoilers and links to the full list.
export const BOOK_QUOTES_MAX = 50;
export const getBookQuotes = async (bookId, viewer, { limit = 20, offset = 0, sortBy = 'popular', excludeSpoilers = false } = {}) => {
  const empty = { items: [], total: 0 };
  if (!mongoose.isObjectIdOrHexString(bookId)) return empty;
  const [book, inactive] = await Promise.all([Book.findById(bookId).lean(), inactiveUserIds()]);
  if (!book || !canReadBook(book, viewer) || inactive.some(id => String(id) === String(book.authorId))) return empty;
  const match = { bookId: book._id, chapterId: { $nin: await hiddenChapterIds() }, isRepost: false, isDeleted: { $ne: true },
    userId: { $nin: inactive }, ...publicQuoteFilter(), ...(excludeSpoilers ? { isSpoiler: { $ne: true } } : {}) };
  const size = Math.min(BOOK_QUOTES_MAX, Math.max(0, Number.parseInt(limit, 10) || 0));
  const skip = Math.max(0, Number.parseInt(offset, 10) || 0);
  const total = await Quote.countDocuments(match);
  if (!size || skip >= total) return { items: [], total };
  const ordered = await Quote.aggregate([
    { $match: match },
    { $addFields: { likesCount: { $size: { $ifNull: ['$likedBy', []] } } } },
    { $sort: sortBy === 'newest' ? { createdAt: -1, _id: -1 } : { likesCount: -1, createdAt: -1, _id: -1 } },
    { $skip: skip }, { $limit: size }, { $project: { _id: 1 } },
  ]);
  const ids = ordered.map(entry => String(entry._id));
  const quotes = await populateQuote(Quote.find({ _id: { $in: ids } }));
  const byId = new Map(quotes.map(quote => [String(quote._id), quote]));
  return { items: ids.map(id => byId.get(id)).filter(Boolean), total };
};

export const getQuotesFeed = async (limit = 20, offset = 0, sortBy = 'popular') => {
  const sortOption = sortBy === 'popular'
    ? { likesCount: -1, createdAt: -1 }
    : { createdAt: -1 };

  const results = await Quote.aggregate([
    { $match: { chapterId: { $nin: await hiddenChapterIds() }, isRepost: false, isDeleted: { $ne: true }, userId: { $nin: await inactiveUserIds() }, ...publicQuoteFilter() } },
    { $addFields: { likesCount: { $size: { $ifNull: ['$likedBy', []] } } } },
    { $sort: sortOption },
    { $skip: offset },
    { $limit: limit },
    {
      $lookup: {
        from: 'users', localField: 'userId', foreignField: '_id', as: 'userId',
        pipeline: [{ $project: { username: 1, fullName: 1, profilePicture: 1 } }]
      }
    },
    {
      $lookup: {
        from: 'books', localField: 'bookId', foreignField: '_id', as: 'bookId',
        pipeline: [{ $project: { title: 1, imageUrl: 1 } }]
      }
    },
    {
      $lookup: {
        from: 'quotes', localField: 'originalQuoteId', foreignField: '_id', as: 'originalQuoteId',
        pipeline: [
          { $match: heldFilter() },
          { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'userId',
            pipeline: [{ $project: { username: 1, fullName: 1, profilePicture: 1 } }] } },
          { $lookup: { from: 'books', localField: 'bookId', foreignField: '_id', as: 'bookId',
            pipeline: [{ $project: { title: 1, imageUrl: 1 } }] } },
          { $unwind: { path: '$userId', preserveNullAndEmptyArrays: true } },
          { $unwind: { path: '$bookId', preserveNullAndEmptyArrays: true } },
        ]
      }
    },
    { $unwind: { path: '$userId', preserveNullAndEmptyArrays: true } },
    { $unwind: { path: '$bookId', preserveNullAndEmptyArrays: true } },
    { $unwind: { path: '$originalQuoteId', preserveNullAndEmptyArrays: true } },
  ]);

  return readableQuoteBooks(results.map(q => ({
    ...q,
    id: q._id.toString(),
    userId: q.userId ? { ...q.userId, id: q.userId._id.toString() } : null,
    bookId: q.bookId ? { ...q.bookId, id: q.bookId._id.toString() } : null,
    originalQuoteId: q.originalQuoteId ? {
      ...q.originalQuoteId,
      id: q.originalQuoteId._id.toString(),
      userId: q.originalQuoteId.userId ? { ...q.originalQuoteId.userId, id: q.originalQuoteId.userId._id.toString() } : null,
      bookId: q.originalQuoteId.bookId ? { ...q.originalQuoteId.bookId, id: q.originalQuoteId.bookId._id.toString() } : null,
    } : null,
  })));
};

export const searchQuotes = async (query, limit = 20, offset = 0) => {
  query = literalSearch(query);
  // Kitap ve yazar aramak için önce eşleşen kitapları bul
  const matchingBooks = await Book.find({
    title: { $regex: query, $options: 'i' }
  }).select('_id');

  const bookIds = matchingBooks.map(b => b._id);

  const results = await Quote.find({
    chapterId: { $nin: await hiddenChapterIds() },
    $and: [publicQuoteFilter()],
    isDeleted: { $ne: true }, userId: { $nin: await inactiveUserIds() },
    $or: [
      { text: { $regex: query, $options: 'i' } },
      { bookId: { $in: bookIds } },
    ],
    isRepost: false,
  })
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit);

  // Populate
  return readableQuoteBooks(await populateQuote(Quote.find({ _id: { $in: results.map(r => r._id) } })));
};

export const deleteQuote = async (id, userId) => {
  const quote = await Quote.findById(id);
  if (!quote) throw new Error('Alıntı bulunamadı.');
  if (quote.userId.toString() !== userId.toString()) throw new Error('Yetkisiz işlem.');
  
  // Repostsa orijinalden kaldır
  if (quote.isRepost && quote.originalQuoteId) {
    await Quote.findByIdAndUpdate(quote.originalQuoteId, {
      $pull: { repostedBy: userId }
    });
  }
  
  // Değilse tüm repostları da sil
  if (!quote.isRepost) {
    await Quote.deleteMany({ originalQuoteId: id });
    await QuoteComment.deleteMany({ quoteId: id });
  }

  await Quote.findByIdAndDelete(id);
  await forgetSource(quote.userId, 'QUOTE', quote._id);
  return { code: 200, message: 'Alıntı silindi.' };
};

export const toggleQuoteLike = async (id, userId) => {
  const quote = await requireQuote(id, { _id: userId }, { publicOnly: true });
  const alreadyLiked = quote.likedBy.includes(userId);
  alreadyLiked ? quote.likedBy.pull(userId) : quote.likedBy.push(userId);
  await quote.save();
  if (!alreadyLiked) await notifyUser(quote.userId, 'quoteLike', {
    type: 'QUOTE_LIKED', title: 'Alıntın beğenildi', message: 'Paylaştığın alıntı yeni bir beğeni aldı.',
    icon: '❤️', meta: { quoteId: quote._id },
  }, userId);
  return await populateQuote(Quote.findById(id));
};

// --- YORUM FONKSİYONLARI ---
export const addQuoteComment = async (userId, quoteId, content, { maskPersonalInfo } = {}) => {
  const quote = await requireQuote(quoteId, { _id: userId }, { publicOnly: true });
  const check = moderate('QUOTE_COMMENT', { content }, { maskPersonalInfo });
  content = check.values.content;
  const comment = new QuoteComment({ userId, quoteId, content, ...check.state });
  await check.record(comment, { bookId: quote.bookId, authorId: userId });
  const saved = await comment.save();
  if (!check.held) await notifyMentions({ actorId: userId, content, type: 'QUOTE_MENTION', message: 'Bir alıntı yorumunda etiketlendin.',
    meta: { quoteId: String(quoteId), commentId: String(saved._id) } });
  return await QuoteComment.findById(saved._id)
    .populate('userId', 'username fullName profilePicture');
};

export const getQuoteComments = async (quoteId, viewer) => {
  await requireQuote(quoteId, viewer);
  return await QuoteComment.find({ quoteId, isDeleted: { $ne: true }, ...heldFilter(viewer), userId: { $nin: await inactiveUserIds() } })
    .populate('userId', 'username fullName profilePicture')
    .sort({ createdAt: -1 });
};

export const deleteQuoteComment = async (id, userId) => {
  const comment = await QuoteComment.findById(id);
  if (!comment) throw new Error('Yorum bulunamadı.');
  await requireQuote(comment.quoteId, { _id: userId });
  if (comment.userId.toString() !== userId.toString()) throw new Error('Yetkisiz işlem.');
  await QuoteComment.findByIdAndDelete(id);
  return { code: 200, message: 'Yorum silindi.' };
};

export const toggleQuoteCommentLike = async (id, userId) => {
  const comment = await QuoteComment.findOne({ _id: id, isDeleted: { $ne: true }, ...heldFilter(userId) });
  if (!comment) throw new Error('Yorum bulunamadı.');
  await requireQuote(comment.quoteId, { _id: userId }, { publicOnly: true });
  const alreadyLiked = comment.likedBy.includes(userId);
  alreadyLiked ? comment.likedBy.pull(userId) : comment.likedBy.push(userId);
  await comment.save();
  return await QuoteComment.findById(id)
    .populate('userId', 'username fullName profilePicture');
};

export const unrepostQuote = async (userId, originalQuoteId) => {
  // Kullanıcının bu alıntıya ait repostunu bul
  const repost = await Quote.findOne({
    userId,
    originalQuoteId,
    isRepost: true,
  });
  if (!repost) throw new Error('Yeniden paylaşım bulunamadı.');

  await Quote.findByIdAndDelete(repost._id);

  // Orijinal alıntıdan kullanıcıyı çıkar
  await Quote.findByIdAndUpdate(originalQuoteId, {
    $pull: { repostedBy: userId },
  });

  return true;
};
