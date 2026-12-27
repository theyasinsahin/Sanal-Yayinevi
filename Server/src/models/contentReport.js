import mongoose from 'mongoose';

export const REPORT_REASONS = ['SPAM', 'HARASSMENT', 'HATE', 'SEXUAL', 'VIOLENCE', 'PERSONAL_INFO', 'MINOR_SAFETY', 'COPYRIGHT', 'OTHER'];

// One report per person and target, for good: repeating it neither counts twice nor hides anything.
const schema = new mongoose.Schema({
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  targetType: { type: String, required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  caseId: { type: mongoose.Schema.Types.ObjectId, ref: 'ModerationCase' },
  reason: { type: String, enum: REPORT_REASONS, required: true },
  note: { type: String, default: '', maxlength: 500 },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ reporterId: 1, targetType: 1, targetId: 1 }, { unique: true });
schema.index({ caseId: 1, createdAt: 1 });
export default mongoose.model('ContentReport', schema);
