import mongoose from 'mongoose';

// One finished week of one member. `data` is what services/readingRecap.js returned for it; the member's own numbers only.
// TODO(KVKK): the purpose of the weekly report and its 13 months of storage go into the privacy text.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Monday 00:00 in Istanbul.
  weekStart: { type: Date, required: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
  previous: { type: mongoose.Schema.Types.Mixed, default: null },
  // Random addresses: nothing about the member can be read from them.
  imageToken: { type: String, required: true },
  unsubscribeToken: { type: String, required: true },
  emailState: { type: String, enum: ['PENDING', 'SENDING', 'SENT', 'SKIPPED'], default: 'PENDING' },
}, { timestamps: true });
schema.index({ userId: 1, weekStart: -1 }, { unique: true });
schema.index({ imageToken: 1 }, { unique: true });
schema.index({ unsubscribeToken: 1 }, { unique: true });
schema.index({ weekStart: 1, emailState: 1 });
schema.index({ weekStart: 1 }, { name: 'retention', expireAfterSeconds: 396 * 86400 });
export default mongoose.model('WeeklyReport', schema);
