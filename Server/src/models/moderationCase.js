import mongoose from 'mongoose';

export const TARGET_TYPES = ['COMMENT', 'PARAGRAPH_COMMENT', 'QUOTE', 'QUOTE_COMMENT', 'SESSION_ENTRY', 'PRINTED_READING', 'CHAPTER', 'BOOK', 'SESSION', 'PROFILE', 'MESSAGE'];

const schema = new mongoose.Schema({
  targetType: { type: String, enum: TARGET_TYPES, required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book' },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // What started the case. Reports that arrive later are counted in reportCount.
  source: { type: String, enum: ['AUTO_LEXICON', 'AUTO_PII', 'AUTO_LLM', 'USER_REPORT'], required: true },
  categories: { type: [String], default: [] },
  // The changed fields of a profile, book or room; empty for single texts.
  fields: { type: [String], default: [] },
  decision: { type: String, enum: ['ALLOW', 'ALLOW_WITH_WARNING', 'HOLD_FOR_REVIEW', 'BLOCK'], required: true },
  priority: { type: Number, default: 1, min: 1, max: 3 },
  state: { type: String, enum: ['OPEN', 'RESOLVED', 'APPEALED', 'APPEAL_RESOLVED'], default: 'OPEN' },
  reportCount: { type: Number, default: 0 },
  contentHash: { type: String, required: true },
  reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resolution: { type: String, enum: ['APPROVED', 'REMOVED', 'RESTORED'] },
  resolutionNote: { type: String, maxlength: 500 },
  resolvedAt: Date,
  appeal: {
    text: { type: String, maxlength: 1000 },
    createdAt: Date,
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    accepted: Boolean,
    note: { type: String, maxlength: 500 },
    resolvedAt: Date,
    // True when the only administrator had to review their own decision.
    sameReviewer: Boolean,
  },
}, { timestamps: true });
// Two simultaneous reports of one text must end up in one case.
schema.index({ targetType: 1, targetId: 1 }, { unique: true, partialFilterExpression: { state: 'OPEN' }, name: 'one_open_case' });
schema.index({ targetType: 1, targetId: 1, createdAt: -1 });
schema.index({ state: 1, priority: -1, createdAt: 1 });
schema.index({ authorId: 1, createdAt: -1 });
export default mongoose.model('ModerationCase', schema);
