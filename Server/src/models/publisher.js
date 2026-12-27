import mongoose from 'mongoose';
import { DEAL_TYPES, PUBLISHER_LIMITS } from '../config/publishing.js';

const DealTemplateSchema = new mongoose.Schema({
  type: { type: String, enum: Object.keys(DEAL_TYPES), required: true },
  title: { type: String, required: true, maxlength: 80 },
  summary: { type: String, default: '', maxlength: 600 },
  royaltyPercent: { type: Number, required: true, min: 0, max: 100 },
  // The author's part of the printing cost: none in TRADITIONAL, all or a part in the others.
  authorCostPercent: { type: Number, required: true, min: 0, max: 100 },
});
// How much a signed deal owes Betik. Empty until an administrator enters the agreed rule.
const SuccessFeeRuleSchema = new mongoose.Schema({
  kind: { type: String, enum: ['FIXED', 'PERCENT_OF_FIRST_PRINT'], required: true },
  amountMinor: { type: Number, min: 0 },
  percent: { type: Number, min: 0, max: 100 },
  chargeAuthorFunded: { type: Boolean, default: false },
}, { _id: false });

// A partner publisher. Switched off, never deleted: requests and price tables point at it.
const schema = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 120 },
  shortName: { type: String, required: true, maxlength: 40 },
  shortNameKey: { type: String, required: true, unique: true },
  logoUrl: { type: String, default: '' },
  intro: { type: String, default: '', maxlength: 1500 },
  genreIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Genre' }],
  interestThreshold: { type: Number, default: PUBLISHER_LIMITS.defaultThreshold, min: PUBLISHER_LIMITS.threshold[0], max: PUBLISHER_LIMITS.threshold[1] },
  responseDays: { type: Number, default: PUBLISHER_LIMITS.defaultResponseDays, min: 1 },
  isPartner: { type: Boolean, default: false },
  contractVersion: { type: String, default: '', maxlength: 40 },
  memberIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isActive: { type: Boolean, default: true },
  dealTemplates: [DealTemplateSchema],
  successFeeRule: { type: SuccessFeeRuleSchema, default: null },
}, { timestamps: true, optimisticConcurrency: true });
// One person belongs to one publisher. Partial, because an empty list would otherwise count as a shared value.
schema.index({ memberIds: 1 }, { unique: true, partialFilterExpression: { 'memberIds.0': { $exists: true } } });
schema.index({ isActive: 1, isPartner: 1, name: 1 });
export default mongoose.model('Publisher', schema);
