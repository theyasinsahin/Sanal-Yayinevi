import mongoose from 'mongoose';

// Copies of the moderated text live apart from the case, so they expire while the decision history stays.
const schema = new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'ModerationCase' },
  snapshot: { type: String, default: '', maxlength: 2000 },
  // What the classifier found and why; for administrators only.
  assessment: { type: new mongoose.Schema({ rationale: { type: String, default: '' },
    findings: [new mongoose.Schema({ category: String, severity: String, confidence: Number, spans: [String] }, { _id: false })] }, { _id: false }) },
  // Profile and room fields cleared by a moderator, kept so that the decision can be undone.
  removedValues: { type: mongoose.Schema.Types.Mixed },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('ModerationEvidence', schema);
