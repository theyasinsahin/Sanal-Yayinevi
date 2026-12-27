import { GraphQLError } from 'graphql';
import { chapterWordCount } from '../utils/chapterLength.js';
import { recordWriting } from './writingService.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import Chapter from '../models/chapter.js';
import Book from '../models/book.js'; // Sayfa sayısı güncellemek için lazım
import * as ScoreService from './scoreService.js';
import { cleanRichText } from '../security/richText.js';
import { digitalState } from './bookPublicationService.js';
import { screenChapter } from './moderation/screening.js';
import { recordChapter } from './moderation/cases.js';
import { NOT_WAITING } from '../utils/chapterAccess.js';
import { announceOnce } from './chapterAnnouncements.js';
import { paginate } from '../security/pagination.js';

// --- OKUMA İŞLEMLERİ ---
// Varsayılan olarak silinmiş (isDeleted: true) bölümler hariç tutulur.
export const findChapterById = async (id, { includeDeleted = false } = {}) => {
  const query = { _id: id };
  if (!includeDeleted) { query.isDeleted = false; query.authorId = { $nin: await inactiveUserIds() }; }
  return await Chapter.findOne(query);
};

export const findChaptersByBookId = async (bookId) => {
  // Bölüm numarasına veya oluşturulma tarihine göre sıralamak mantıklıdır
  return await Chapter.find({ bookId, isDeleted: false, authorId: { $nin: await inactiveUserIds() } }).sort({ createdAt: 1, _id: 1 });
};

export const findChaptersByAuthorId = async (authorId) => {
  return await Chapter.find({ authorId, isDeleted: false }).sort({ createdAt: 1, _id: 1 });
};

export const findAllChapters = async (options = {}) => {
  return await paginate(Chapter.find({ isDeleted: false, authorId: { $nin: await inactiveUserIds() } }).sort({ createdAt: 1, _id: 1 }), options);
};

// Helper: Kitabın toplam sayfa sayısını güncelle (silinmemiş bölümler üzerinden)
export const updateBookTotalPageCount = async (bookId) => {
  // Bekleyen bölümler okurlara sayfa sayısından da belli olmaz.
  const chapters = await Chapter.find({ bookId, isDeleted: false, ...NOT_WAITING, authorId: { $nin: await inactiveUserIds() } });
  const totalPages = chapters.reduce((sum, ch) => sum + (ch.pageCount || 0), 0);
  await Book.findOneAndUpdate({ _id: bookId, kind: { $ne: 'PRINTED' } }, { pageCount: totalPages });
};

// Only text that readers can open is screened; drafts and hidden chapters are checked when they go public.
const screenPublished = (book, chapter) => (book && digitalState(book) === 'PUBLISHED' && !chapter.isHidden ? screenChapter(chapter) : null);

// CREATE
export const createChapter = async (data) => {
  data = { ...data, content: cleanRichText(data.content) };
  const book = await Book.findById(data.bookId), screened = screenPublished(book, data);
  const newChapter = await Chapter.create({ ...data, ...(data.isHidden && { announcePending: true }) });
  if (screened) await recordChapter(newChapter, book, screened);
  await recordWriting(data.authorId, newChapter._id, '', data.content);

  // Kitaba bölüm ID'sini ekle
  await Book.findByIdAndUpdate(data.bookId, { $push: { chapters: newChapter._id } });

  await ScoreService.onChapterAdded(data.authorId, newChapter._id);

  // Sayfa sayısını güncelle
  await updateBookTotalPageCount(data.bookId);

  return newChapter;
};

// UPDATE
export const updateChapter = async (chapterId, data) => {
  if (typeof data.content === 'string') data = { ...data, content: cleanRichText(data.content) };
  const previous = await Chapter.findOne({ _id: chapterId, isDeleted: false });
  if (previous?.heldByReview && data.isHidden === false) throw new GraphQLError('Bu bölüm incelemede. Karar çıkınca yeniden okurlara açılabilir.', { extensions: { code: 'CONTENT_UNDER_REVIEW' } });
  const book = previous && await Book.findById(previous.bookId);
  const changed = previous && ['title', 'content', 'isHidden'].some(key => key in data && data[key] !== previous[key]);
  const screened = changed ? screenPublished(book, { title: previous.title, content: previous.content, isHidden: previous.isHidden, ...data }) : null;
  const updatedChapter = await Chapter.findOneAndUpdate(
    { _id: chapterId, isDeleted: false },
    { ...data, ...(data.isHidden === false && { $unset: { publishAt: 1, scheduleState: 1 } }), ...(typeof data.content === 'string' ? { wordCount: chapterWordCount(data.content) } : previous?.wordCount == null ? { wordCount: chapterWordCount(previous?.content) } : {}) },
    { returnDocument: 'after', runValidators: true }
  );
  if (updatedChapter) {
    if (screened) await recordChapter(updatedChapter, book, screened);
    await recordWriting(updatedChapter.authorId, chapterId, previous?.content, updatedChapter.content);
    await updateBookTotalPageCount(updatedChapter.bookId);
    if (!updatedChapter.isHidden && updatedChapter.announcePending) await announceOnce(updatedChapter, book);
  }
  return updatedChapter;
};

// DELETE (SOFT DELETE)
export const deleteChapter = async (id) => {
  const chapter = await Chapter.findOne({ _id: id, isDeleted: false });
  if (!chapter) throw new Error("Bölüm bulunamadı.");

  chapter.isDeleted = true;
  chapter.deletedAt = new Date();
  await chapter.save();

  // Kitabın chapters referans listesinden çıkar (döküman hâlâ var, sadece görünürlükten kaldırılıyor)
  await Book.findByIdAndUpdate(chapter.bookId, { $pull: { chapters: id } });

  // Sayfa sayısını güncelle
  await updateBookTotalPageCount(chapter.bookId);

  // Bölüm için verilen puan geri alınır: bölüm ekleyip silerek puan toplanamaz.
  await ScoreService.onChapterDeleted(chapter.authorId, chapter._id);

  return { code: 200, message: "Bölüm başarıyla silindi." };
};

// Bir kitap soft-delete edildiğinde tüm bölümlerini soft-delete etmek için
// bookService.softDeleteBook() tarafından çağrılır.
export const softDeleteChaptersByBookId = async (bookId) => {
  await Chapter.updateMany(
    { bookId, isDeleted: false },
    { isDeleted: true, deletedAt: new Date() }
  );
};
