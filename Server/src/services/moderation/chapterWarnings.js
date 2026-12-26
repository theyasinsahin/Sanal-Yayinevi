import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import Book from '../../models/book.js';
import Chapter from '../../models/chapter.js';
import ClassificationTerm from '../../models/classificationTerm.js';
import { assertBookEditable } from '../bookEditLock.js';

const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

async function ownBook(user, bookId) {
  if (!user || user.isDeleted || user.isActive === false) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  const book = mongoose.isObjectIdOrHexString(bookId) && await Book.findOne({ _id: bookId, isDeleted: false, kind: { $ne: 'PRINTED' } });
  if (!book) throw fail('Kitap bulunamadı.', 'NOT_FOUND');
  if (user.role !== 'ADMIN' && String(book.authorId) !== String(user._id || user.id)) throw fail('Bu kitabın uyarı önerilerini yalnızca yazarı görebilir.', 'FORBIDDEN');
  return book;
}

/** Open suggestions of the dictionary and the classifier, one entry per warning with the chapters it comes from. */
async function suggestionsFor(book) {
  const chapters = await Chapter.find({ bookId: book._id, isDeleted: false, isHidden: { $ne: true }, $or: [{ 'warningSuggestions.0': { $exists: true } }, { 'aiWarnings.0': { $exists: true } }] })
    .sort({ createdAt: 1, _id: 1 }).select('title warningSuggestions aiWarnings dismissedWarnings').lean();
  const bySlug = new Map();
  for (const { _id, title, warningSuggestions = [], aiWarnings = [], dismissedWarnings = [] } of chapters) {
    const reasons = new Map([...warningSuggestions.map(slug => [slug, null]), ...aiWarnings.map(item => [item.slug, item.reason])]);
    for (const [slug, reason] of reasons) {
      if (!dismissedWarnings.includes(slug)) bySlug.set(slug, [...(bySlug.get(slug) || []), { chapterId: String(_id), title: title || '', reason }]);
    }
  }
  if (!bySlug.size) return [];
  const terms = await ClassificationTerm.find({ kind: 'WARNING', slug: { $in: [...bySlug.keys()] }, isActive: true, _id: { $nin: book.contentWarningIds || [] } }).sort({ sortOrder: 1, _id: 1 });
  return terms.map(warning => ({ warning, chapters: bySlug.get(warning.slug) }));
}

export const chapterWarningSuggestions = async ({ user }, { bookId }) => suggestionsFor(await ownBook(user, bookId));

/** Accepting adds the warning to the book. Declining keeps it from being suggested again for these chapters. */
export async function respondChapterWarningSuggestion({ user }, { bookId, warningId, accept }) {
  const book = await ownBook(user, bookId);
  const suggestion = (await suggestionsFor(book)).find(item => String(item.warning._id) === String(warningId));
  if (!suggestion) throw fail('Bu öneri artık geçerli değil. Sayfayı yenileyin.', 'CONFLICT');
  if (accept) {
    await assertBookEditable(book._id);
    return Book.findOneAndUpdate({ _id: book._id, isDeleted: false }, { $addToSet: { contentWarningIds: suggestion.warning._id } }, { returnDocument: 'after' });
  }
  await Chapter.updateMany({ _id: { $in: suggestion.chapters.map(chapter => chapter.chapterId) } }, { $addToSet: { dismissedWarnings: suggestion.warning.slug } }, { timestamps: false });
  return book;
}
