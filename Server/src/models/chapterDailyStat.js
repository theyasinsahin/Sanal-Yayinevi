import mongoose from 'mongoose';

// Measured reading per chapter and Istanbul calendar day. Holds no reader identity.
const schema = new mongoose.Schema({
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', required: true },
  day: { type: Date, required: true },
  seconds: { type: Number, default: 0, min: 0 },
  readerCount: { type: Number, default: 0, min: 0 },
});
schema.index({ chapterId: 1, day: 1 }, { unique: true });
schema.index({ bookId: 1, day: 1 });
export default mongoose.model('ChapterDailyStat', schema);
