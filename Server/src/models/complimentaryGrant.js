import mongoose from 'mongoose';
import { PLAN_CODES } from '../config/plans.js';

// A package an administrator gave for free (testers, prizes). AdminAudit keeps who did it and why.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  plan: { type: String, enum: PLAN_CODES, required: true },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  reason: { type: String, required: true, maxlength: 500 },
  grantedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ userId: 1, endsAt: 1 });
schema.index({ createdAt: -1, _id: -1 });
export default mongoose.model('ComplimentaryGrant', schema);
