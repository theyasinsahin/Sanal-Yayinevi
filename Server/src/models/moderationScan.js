import mongoose from 'mongoose';

// A public text waiting for the classifier. Holds no text: the current one is read when the scan runs, so an edited,
// hidden or deleted text is never sent in an older form.
const schema = new mongoose.Schema({
  targetType: { type: String, required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // Moves forward with every change, so a chapter that is being written is checked once, after the writing stops.
  dueAt: { type: Date, required: true },
  // Short texts are sent together. The answer waits here until it has been applied, so a restart never asks twice.
  batchId: { type: mongoose.Schema.Types.ObjectId },
  result: { type: new mongoose.Schema({ contentHash: String, findings: [mongoose.Schema.Types.Mixed], rationale: String }, { _id: false }) },
}, { timestamps: true });
schema.index({ targetType: 1, targetId: 1 }, { unique: true });
schema.index({ batchId: 1 });
schema.index({ authorId: 1 });
// Leftovers of a batch that failed for good.
schema.index({ dueAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });
export default mongoose.model('ModerationScan', schema);
