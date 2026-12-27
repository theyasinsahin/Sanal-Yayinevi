import { getBookFeed } from '../../services/bookCatalogService.js';
import { findBookById } from '../../services/bookService.js';
import Chapter from '../../models/chapter.js';
import { canSeeChapter } from '../../utils/chapterAccess.js';
import { inactiveUserIds } from '../../utils/activeUsers.js';

export default { Query: {
  getBookFeed: async (_, args) => getBookFeed(args),
  getReadingChapter: async (_, { bookId, chapterId }, { user }) => {
    const book = await findBookById(bookId, { viewer: user });
    if (!book || (book.status === 'DRAFT' && String(book.authorId) !== String(user?._id) && user?.role !== 'ADMIN')) return null;
    const chapter = await Chapter.findOne({ _id: chapterId, bookId, isDeleted: false, authorId: { $nin: await inactiveUserIds() } }).exec();
    return canSeeChapter(chapter, book, user) ? chapter : null;
  },
} };
