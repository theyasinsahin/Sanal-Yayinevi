import mongoose from 'mongoose';
import { COVERS, INNER_COLORS, PAPERS, TRIM_SIZES } from '../config/publishing.js';

const choice = values => ({ type: String, enum: Object.keys(values), required: true });
// One version per save. Old versions stay, because estimates name the version they were made with. Prices are kuruş, VAT included.
const schema = new mongoose.Schema({
  publisherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Publisher', required: true },
  version: { type: Number, required: true, min: 1 },
  validUntil: { type: Date, required: true },
  savedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rows: [new mongoose.Schema({
    size: choice(TRIM_SIZES), pagesMin: { type: Number, required: true }, pagesMax: { type: Number, required: true },
    paper: choice(PAPERS), cover: choice(COVERS), innerColor: choice(INNER_COLORS),
    tiers: [new mongoose.Schema({ quantity: { type: Number, required: true }, unitMinor: { type: Number, required: true }, totalMinor: { type: Number, required: true } }, { _id: false })],
  }, { _id: false })],
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ publisherId: 1, version: 1 }, { unique: true });
export default mongoose.model('PublisherPriceTable', schema);
