import mongoose from 'mongoose';
import { DEAL_TYPES } from '../config/publishing.js';

// "We signed": reported by the publisher, true only once the author has agreed. The contract itself never reaches Betik.
export default new mongoose.Schema({
  type: { type: String, enum: Object.keys(DEAL_TYPES), required: true },
  firstPrintMinor: { type: Number, default: null },
  state: { type: String, enum: ['REPORTED', 'CONFIRMED', 'REJECTED'], default: 'REPORTED' },
  reportedAt: { type: Date, required: true },
  answeredAt: { type: Date, default: null },
}, { _id: false });
