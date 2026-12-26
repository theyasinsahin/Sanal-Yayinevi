import mongoose from 'mongoose';

// What one member read on one day in Istanbul. Private to the member: it feeds only their own weekly
// report and year in review, and is never shown to authors, publishers or administrators.
// TODO(KVKK): purpose and 14-month retention go into the privacy text before READING_HISTORY_ENABLED is on.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  day: { type: Date, required: true },
  seconds: { type: Number, default: 0, min: 0 },
  chapterIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
});
schema.index({ userId: 1, bookId: 1, day: 1 }, { unique: true });
schema.index({ userId: 1, day: 1 });
schema.index({ day: 1 }, { expireAfterSeconds: 426 * 86400 });
export default mongoose.model('ReadingDay', schema);
