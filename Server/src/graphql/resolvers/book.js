import { featureEnabled } from '../../config/environment.js';
import { isFinishedAndPublic, setPrintInterest } from '../../services/printInterestService.js';
import { GraphQLError } from 'graphql';
import { validateClassification } from '../../services/classificationService.js';
import { heldFilter } from '../../utils/moderationVisibility.js';
import { moderate } from '../../services/moderation/cases.js';
import { inactiveUserIds } from '../../utils/activeUsers.js';
import { canViewProfile, sameUser } from '../../utils/profileAccess.js';
import * as BookService from '../../services/bookService.js';
import * as UserService from '../../services/userService.js';
import { isPrintedBook } from '../../utils/printedBooks.js';
import { getLoaders, selectedFields } from '../loaders.js';
import { digitalState, updateDigitalStatus, writingState } from '../../services/bookPublicationService.js';
import { onBookPublished } from '../../services/scoreAwards.js';
import { canSeeChapter } from '../../utils/chapterAccess.js';

export default {
  Query: {
    getBookById: async (_, { id }, { user }) => BookService.findBookById(id, { viewer: user, enforceVisibility: true }),

    getBooksByAuthorId: async (_, { authorId }, { user }) => {
      const profile = await UserService.findUserById(authorId);
      if (!canViewProfile(profile, user)) return [];
      const books = await BookService.findBooksByAuthorId(authorId);
      return sameUser(profile, user) || user?.role === 'ADMIN' ? books : books.filter(book => book.status !== 'DRAFT');
    },


    getAllBooks: async (_, args) => BookService.findAllBooks(args),

    getBookByTitle: async (_, { title }) => BookService.findBookByTitle(title),

    searchBooks: async (_, { query }) => BookService.searchBooksInDb(query),
  },

  Mutation: {
    createBook: async (_, args, { user }) => {
    try {
        // Kullanıcı doğrulaması
        if(!user) throw new Error("Giriş yapmalısınız");

        const newBook = await BookService.createBook(args, user._id);
        
        return newBook;
    } catch (error) {
        if (error instanceof GraphQLError) throw error;
        throw new Error(error.message || "Kitap oluşturulurken bir hata meydana geldi.");
    }
},

    updateBook: async (_, { bookId, ...updates }, { user, Book }) => {
        if(!user) throw new Error("Giriş yapmalısınız");

        const book = await BookService.findBookById(bookId);
        if (!book) throw new Error("Kitap bulunamadı"); // Kitap kontrolü eklendi
        if (isPrintedBook(book)) throw new Error('Basılı kitap künyesi genel kitap düzenleme işlemiyle değiştirilemez.');

        if (book.authorId.toString() !== user._id.toString() && user.role !== 'ADMIN') {
             throw new Error("Yetkiniz yok.");
        }

        // Import edilen Book modeli kullanılıyor
        const { classification, maskPersonalInfo, ...metadata } = updates;
        const changed = Object.fromEntries(['title', 'description'].filter(key => typeof metadata[key] === 'string' && metadata[key] !== book[key]).map(key => [key, metadata[key]]));
        const check = moderate('BOOK', changed, { maskPersonalInfo, holdable: false });
        Object.assign(metadata, check.values);
        if (metadata.imageUrl !== undefined && metadata.imageUrl !== null) {
          // A cover is replaced, never removed: books need one to be listed.
          let cover;
          try { cover = new URL(metadata.imageUrl); } catch { cover = null; }
          const local = cover && ['localhost', '127.0.0.1'].includes(cover.hostname);
          if (!cover || metadata.imageUrl.length > 500 || !(cover.protocol === 'https:' || (local && cover.protocol === 'http:'))) {
            throw new GraphQLError('Geçerli bir kapak görseli adresi gerekli.', { extensions: { code: 'BAD_USER_INPUT' } });
          }
        } else delete metadata.imageUrl;
        const validated = classification ? await validateClassification(classification, user._id) : {};
        const saved = await Book.findByIdAndUpdate(bookId, { $set: { ...metadata, ...validated } }, { returnDocument: 'after', runValidators: true });
        await check.record(book, { bookId: book._id, authorId: book.authorId });
        return saved;
    },

    deleteBook: async (_, { id }, { user }) => {
        if(!user) throw new Error("Giriş yapmalısınız");
        
        const book = await BookService.findBookById(id);
        if (!book) throw new Error("Kitap bulunamadı");

        if (isPrintedBook(book) && user.role !== 'ADMIN') throw new Error('Basılı katalog kayıtlarını yalnızca yönetici kaldırabilir.');

         if (String(book.authorId) !== user._id.toString() && user.role !== 'ADMIN') {
             throw new Error("Yetkiniz yok.");
        }
        
        // Soft delete — kitabı ve bağlı chapter/comment'leri isDeleted:true olarak işaretler,
        // hiçbir döküman veritabanından gerçekten silinmez.
        await BookService.softDeleteBook(id);

        return { code: 200, message: "Silindi" };
    },

    incrementBookViews: async (_, { id }) => {
        return BookService.incrementViews(id);
    },

    setPrintInterest: (_, args, context) => setPrintInterest(context, args),

    likeBook: async (_, { bookId }, { user }) => {
        if(!user) throw new Error("Giriş yapmalısınız");
        
        return BookService.toggleLike(bookId, user._id);
    },

    updateBookStatus: async (_, args, context) => {
      const book = await updateDigitalStatus(context, args);
      // Preserve the historical PUBLISHED API alias and its idempotent publication award.
      if (args.status === 'PUBLISHED') await onBookPublished(book.authorId, book.id);
      return book;
    }
  },

  // Field Resolvers
  Book: {
    digitalStatus: digitalState,
    writingStatus: writingState,
    comments: async (parent, args, { Comment, user }) => {
        // Hata önlemek için try-catch
        try {
            return await Comment.find({ bookId: parent.id, isDeleted: false, ...heldFilter(user), userId: { $nin: await inactiveUserIds() } }).sort({ date: -1 });
        } catch (e) { return [] }
    },

    chapters: async (parent, args, context, info) => {
         try {
            getLoaders(context).books.prime(parent.id || parent._id, parent);
            const query = context.Chapter.find({ bookId: parent.id, isDeleted: false, authorId: { $nin: await getLoaders(context).inactiveIds() } }).sort({ createdAt: 1, _id: 1 });
            if (info && !selectedFields(info).has('content')) query.select('-content');
            const chapters = await query.exec();
            return chapters.filter(chapter => canSeeChapter(chapter, parent, context.user));
         } catch (e) { return [] }
    },

    likedByViewer: async (parent, _, context) => {
      const viewer = context.user?._id || context.user?.id;
      if (!viewer) return false;
      return getLoaders(context).viewerLikes.load(`${viewer}:${parent._id || parent.id}`);
    },

    // Null while the feature is off, and for books that cannot be printed yet: clients then show nothing.
    printInterest: async (parent, _, context) => {
      if (!featureEnabled('printInterest')) return null;
      const book = parent.status === undefined ? await getLoaders(context).books.load(parent._id || parent.id) : parent;
      if (!isFinishedAndPublic(book)) return null;
      const bookId = String(book._id), viewer = context.user?._id || context.user?.id, loaders = getLoaders(context);
      const [count, mine] = await Promise.all([loaders.printInterestCounts.load(bookId), viewer ? loaders.viewerPrintInterest.load(`${viewer}:${bookId}`) : false]);
      return { count, mine };
    },

    commentCount: async (parent, args, context) => {
        try {
            return await getLoaders(context).commentCounts.load(parent.id);
        } catch (e) { return 0 }
    },
    
    // --- KRİTİK DÜZELTME BURADA ---
    author: async (parent, args, context) => {
        // 1. authorId var mı?
        if (!parent.authorId) return null;

        try {
            // 2. Kullanıcıyı bul (silinmiş kullanıcıyı yazar olarak göstermeyelim)
            const author = await getLoaders(context).users.load(parent.authorId);
            return author; // Bulamazsa null döner, Schema'daki '!' kalktığı için sorun olmaz.
        } catch (error) {
            // 3. ID formatı bozuksa veya DB hatası varsa null dön, patlatma.
            console.error("Yazar bulunurken hata:", error.message);
            return null;
        }
    },
  }
};
