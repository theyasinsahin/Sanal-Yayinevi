import mongoose from 'mongoose';
import DealSchema from './deal.js';
import { DEAL_TYPES, OFFER_STATUSES } from '../config/publishing.js';

const plain = fields => new mongoose.Schema(fields, { _id: false });
// A publisher invites an author to talks. Accepting opens the talk; nothing here is a contract.
const schema = new mongoose.Schema({
  publisherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Publisher', required: true },
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  // Empty once the author's account is gone.
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  bookTitle: String,
  dealType: { type: String, enum: Object.keys(DEAL_TYPES), required: true },
  terms: plain({ royaltyPercent: Number, advance: Boolean, printRun: Number, rightsYears: Number, ebookRights: Boolean, notes: { type: String, maxlength: 2000 } }),
  validUntil: { type: Date, required: true },
  contactShare: plain({ email: String, phone: String, at: Date }),
  deal: { type: DealSchema, default: undefined },
  status: { type: String, enum: OFFER_STATUSES, default: 'SENT' },
  open: { type: Boolean, default: true },
  closedAt: { type: Date, default: null },
  statusHistory: [plain({ status: String, at: Date, by: { type: String, enum: ['AUTHOR', 'PUBLISHER', 'SYSTEM'] } })],
}, { timestamps: true });
schema.index({ publisherId: 1, bookId: 1 }, { unique: true, partialFilterExpression: { open: true }, name: 'one_open_offer' });
schema.index({ authorId: 1, createdAt: -1 });
schema.index({ publisherId: 1, createdAt: -1 });
schema.index({ open: 1, validUntil: 1 });
schema.index({ closedAt: 1 });
export default mongoose.model('PublisherOffer', schema);
