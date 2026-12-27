import mongoose from 'mongoose';

// One week's order of books for one member, with a reason for each. Erased as soon as the member switches it off.
// TODO(KVKK): profiling purpose, consent and storage go into the privacy text before the feature is switched on.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  weekStart: { type: Date, required: true },
  items: { type: [{ _id: false, bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true }, reason: { type: String, maxlength: 300, default: '' } }], default: [] },
  inputHash: { type: String, default: '' },
}, { timestamps: true });
schema.index({ userId: 1, weekStart: 1 }, { unique: true });
schema.index({ weekStart: 1 }, { expireAfterSeconds: 35 * 86400 });
export default mongoose.model('PersonalRecommendation', schema);
