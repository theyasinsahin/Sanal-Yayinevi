import mongoose from 'mongoose';

// One reader's time in one chapter. Kept only so distinct readers can be counted and averaged;
// no API may return a single reader's record to an author.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', required: true },
  // Measured times only; absent on records that exist solely because of the backfill.
  firstReadAt: { type: Date },
  lastReadAt: { type: Date },
  seconds: { type: Number, default: 0, min: 0 },
  // True until the first measured second: the chapter was derived from old reading progress,
  // where earlier chapters may have been ticked automatically without being read.
  estimated: { type: Boolean, default: false },
});
schema.index({ userId: 1, chapterId: 1 }, { unique: true });
schema.index({ bookId: 1, chapterId: 1 });
export default mongoose.model('ChapterReaderStat', schema);
