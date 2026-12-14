import * as shelves from '../../services/readingShelfService.js';

export default {
  Query: {
    getReadingShelf: (_, args, context) => shelves.getReadingShelf(context, args),
    getBookReaders: (_, args, context) => shelves.getBookReaders(context, args),
  },
  ReadingShelfItem: {
    book: item => ({ ...item.book, id: String(item.book._id) }),
  },
  BookReader: {
    reader: item => item.reader && { ...item.reader, id: String(item.reader._id) },
  },
};
