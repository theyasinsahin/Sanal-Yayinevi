import mongoose from 'mongoose';

const { ObjectId, Mixed } = mongoose.Schema.Types;
export const RUBRIC = ['PLOT', 'CHARACTER', 'LANGUAGE', 'ORIGINALITY', 'MARKET'];

// One pre-assessment of one exact text. The text itself is not copied here. Whether it is still running is read
// from its job, so the two can never disagree.
const schema = new mongoose.Schema({
  bookId: { type: ObjectId, ref: 'Book', required: true },
  authorId: { type: ObjectId, ref: 'User', required: true },
  // Set when the locked text of a print application was read instead of the current chapters.
  // Set only on older reports that assessed the locked text of a print application.
  versionId: ObjectId,
  // Hash of the text. The same text never has a second review.
  contentHash: { type: String, required: true },
  // How often the author started it; a failed review may be started again a few times.
  tries: { type: Number, default: 1 },
  // One job per start, the current one last.
  jobIds: { type: [{ type: ObjectId, ref: 'AiJob' }], default: [] },
  consentId: { type: ObjectId, ref: 'ManuscriptReviewConsent', required: true },
  estimateUsd: { type: Number, required: true, min: 0 },
  metrics: { type: Mixed, required: true },
  // Notes per part of the text, kept as they arrive so a second start only pays for the missing ones.
  notes: { type: [{ _id: false, part: Number, items: Mixed }], default: [] },
  report: Mixed,
  promptVersion: { type: String, default: '' },
  finishedAt: Date,
  sharedWithPublishers: { type: Boolean, default: false },
  sharedAt: Date,
}, { timestamps: true });
schema.index({ bookId: 1, contentHash: 1 }, { unique: true });
schema.index({ bookId: 1, createdAt: -1 });
schema.index({ authorId: 1, createdAt: -1 });
export default mongoose.model('ManuscriptReview', schema);
