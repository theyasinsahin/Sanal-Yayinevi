import mongoose from 'mongoose';

// Totals per finished, public book, so that publishers can sort without counting every reader. Rebuilt every hour; holds no person.
const schema = new mongoose.Schema({
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true, unique: true },
  genreIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Genre' }],
  publishedAt: { type: Date, default: null },
  interestCount: { type: Number, default: 0 },
  readerCount: { type: Number, default: 0 },
  // -1 while there are too few readers for a rate, which also sorts these books last.
  completionRate: { type: Number, default: -1 },
  refreshedAt: { type: Date, required: true },
});
schema.index({ interestCount: -1, bookId: 1 });
schema.index({ completionRate: -1, bookId: 1 });
schema.index({ publishedAt: -1, bookId: 1 });
export default mongoose.model('BookDiscoveryStat', schema);
