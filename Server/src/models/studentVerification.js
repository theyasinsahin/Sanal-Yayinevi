import mongoose from 'mongoose';

// The school address is never stored in plain text: only a keyed hash, so one address serves one account.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  emailHash: { type: String },
  // The address a code was just sent to; replaces emailHash once the code is confirmed.
  pendingHash: { type: String },
  codeHash: { type: String },
  codeExpiresAt: { type: Date },
  attempts: { type: Number, default: 0 },
  verifiedAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ emailHash: 1 }, { unique: true, partialFilterExpression: { verifiedAt: { $type: 'date' } } });
export default mongoose.model('StudentVerification', schema);
