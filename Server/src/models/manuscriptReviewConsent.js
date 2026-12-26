import mongoose from 'mongoose';

// Proof of what an author agreed to and when. Accepting again after a revocation adds a new record.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  version: { type: String, required: true },
  acceptedAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
});
// At most one consent is in force for a person.
schema.index({ userId: 1 }, { unique: true, partialFilterExpression: { revokedAt: null } });
schema.index({ userId: 1, acceptedAt: -1 });
export default mongoose.model('ManuscriptReviewConsent', schema);
