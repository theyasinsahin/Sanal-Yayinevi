import mongoose from 'mongoose';
import DealSchema from './deal.js';
import { REQUEST_STATUSES } from '../config/publishing.js';

const plain = fields => new mongoose.Schema(fields, { _id: false });
// An author asks one publisher for talks. The dossier is a copy made from a fixed list of fields; it never holds anything about a reader.
const schema = new mongoose.Schema({
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  // Empty once the author's account is gone.
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  publisherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Publisher', required: true },
  specs: plain({ size: String, pages: Number, paper: String, cover: String, innerColor: String, quantity: Number }),
  estimateSnapshot: plain({ priceTableVersion: Number, priceTableDate: Date, validUntil: Date, unitMinor: Number, totalMinor: Number }),
  dossierSnapshot: plain({
    title: String, authorName: String, summary: String, genres: [String], wordCount: Number, chapterCount: Number,
    sampleChapters: [plain({ title: String, text: String })],
    readerCount: Number, completionRate: Number, interestCount: Number, takenAt: Date,
  }),
  consent: plain({ version: { type: String, required: true }, at: { type: Date, required: true } }),
  contactShare: plain({ email: String, phone: String, at: Date }),
  deal: { type: DealSchema, default: undefined },
  status: { type: String, enum: REQUEST_STATUSES, default: 'SENT' },
  open: { type: Boolean, default: true },
  closedAt: { type: Date, default: null },
  statusHistory: [plain({ status: String, at: Date, by: { type: String, enum: ['AUTHOR', 'PUBLISHER', 'SYSTEM'] } })],
}, { timestamps: true });
schema.index({ bookId: 1, publisherId: 1 }, { unique: true, partialFilterExpression: { open: true }, name: 'one_open_request' });
schema.index({ publisherId: 1, status: 1, createdAt: -1 });
schema.index({ authorId: 1, createdAt: -1 });
schema.index({ closedAt: 1 });
export default mongoose.model('OfferRequest', schema);
