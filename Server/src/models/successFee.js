import mongoose from 'mongoose';
import { DEAL_TYPES, FEE_STATUSES } from '../config/publishing.js';

// What a partner owes Betik for a signed deal. A record for the books only: Betik takes no payment here. TODO(MUHASEBE): how long to keep it.
const schema = new mongoose.Schema({
  publisherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Publisher', required: true },
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  sourceType: { type: String, enum: ['REQUEST', 'OFFER'], required: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  dealType: { type: String, enum: Object.keys(DEAL_TYPES), required: true },
  reportedAt: { type: Date, required: true },
  confirmedAt: { type: Date, required: true },
  amountMinor: { type: Number, required: true, min: 0 },
  // The rule as it was, so that a later change does not rewrite old amounts.
  rule: { type: mongoose.Schema.Types.Mixed, required: true },
  status: { type: String, enum: FEE_STATUSES, required: true },
  note: { type: String, default: '', maxlength: 500 },
}, { timestamps: true });
schema.index({ sourceType: 1, sourceId: 1 }, { unique: true });
schema.index({ status: 1, createdAt: -1 });
export default mongoose.model('SuccessFee', schema);
