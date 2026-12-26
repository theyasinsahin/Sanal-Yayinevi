import sanitizeHtml from 'sanitize-html';
import AdminAudit from '../models/adminAudit.js';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import User from '../models/user.js';
import { actor, fail, id, transact } from '../utils/serviceGuards.js';
import { notifyAuthorSubscribers } from './authorSubscriptionService.js';
import { screenBookChapters } from './moderation/cases.js';
import { requestScan } from './moderation/scans.js';

// Books written before the two separate fields existed only carry `status`. FUNDING and FUNDED are
// values of the removed print funding system that older records can still hold.
export const digitalState = book => book.digitalStatus || (book.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED');
export const writingState = book => book.writingStatus || (['COMPLETED', 'FUNDING', 'FUNDED', 'PUBLISHED'].includes(book.status) ? 'COMPLETED' : 'WRITING');

/** Publishes a book, marks its writing as completed, or takes it back to draft. */
export async function updateDigitalStatus(context, { bookId, status }) {
  if (!['DRAFT', 'WRITING', 'COMPLETED', 'PUBLISHED'].includes(status)) throw fail('Geçerli bir kitap durumu seçin.');
  let firstPublication = false;
  const chapters = status === 'DRAFT' ? null : await screenBookChapters(bookId, context.user);
  const updated = await transact(async session => {
    firstPublication = false;
    const user = await actor(context, session);
    const book = await Book.findOne({ _id: id(bookId), isDeleted: false }).session(session);
    if (!book) throw fail('Dijital kitap bulunamadı.');
    if (book.kind === 'PRINTED') throw fail('Basılı kitaplar yayın ve taslak akışına alınamaz.');
    const own = String(book.authorId) === String(user._id);
    if (!own && user.role !== 'ADMIN') throw fail('Yetkiniz yok.', 'FORBIDDEN');
    const from = `${digitalState(book)}/${writingState(book)}`;
    book.digitalStatus = digitalState(book); book.writingStatus = writingState(book);
    if (status !== 'DRAFT') {
      const chapters = await Chapter.find({ bookId, isDeleted: false }).session(session).lean();
      const hasContent = chapters.some(chapter => sanitizeHtml(chapter.content || '', { allowedTags: [], allowedAttributes: {} })
        .replace(/&nbsp;/gi, ' ').replace(/[\s\u200B-\u200D\uFEFF]/gu, ''));
      if (!hasContent) throw fail('Kitabı yayınlamak veya tamamlamak için en az bir bölüme metin ekleyin.');
    }
    if (status === 'COMPLETED') {
      book.writingStatus = 'COMPLETED'; book.completedAt = new Date();
    } else if (status === 'DRAFT') book.digitalStatus = 'DRAFT';
    else book.digitalStatus = 'PUBLISHED';
    // Keep readers of the older single field working.
    book.status = book.digitalStatus === 'DRAFT' ? 'DRAFT' : book.writingStatus === 'COMPLETED' ? 'COMPLETED' : 'WRITING';
    // Readers who rang the bell hear about a book when it first goes from draft to published.
    firstPublication = from.startsWith('DRAFT/') && book.digitalStatus === 'PUBLISHED';
    await book.save({ session });
    if (!own) {
      await AdminAudit.create([{ actorId: user._id, resource: 'Book', recordId: book.id, action: 'UPDATE_STATUS',
        reason: `Kitap durumu: ${from} → ${book.digitalStatus}/${book.writingStatus}`, fields: ['status', 'digitalStatus', 'writingStatus'] }], { session });
    }
    return book;
  });
  await chapters?.record();
  if (firstPublication) {
    await requestScan('BOOK', updated._id, updated.authorId);
    const author = await User.findById(updated.authorId).select('username fullName').lean();
    notifyAuthorSubscribers(updated.authorId, 'newBook', { subjectId: updated.id, bookId: updated.id, title: `${author?.fullName || author?.username || 'Bir yazar'} yeni bir kitap yayınladı`,
      message: `"${updated.title}" artık okunabilir.`, meta: { bookTitle: updated.title } })
      .catch(error => console.error('Yazar zili bildirimi gönderilemedi:', error.message));
  }
  return updated;
}
