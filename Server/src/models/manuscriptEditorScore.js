import mongoose from 'mongoose';
import { RUBRIC } from './manuscriptReview.js';

const score = { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger };
// A person's scores on the same scale as the report, to measure how far the two agree.
const schema = new mongoose.Schema({
  reviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'ManuscriptReview', required: true },
  editorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  scores: { type: new mongoose.Schema(Object.fromEntries(RUBRIC.map(key => [key, score])), { _id: false }), required: true },
  note: { type: String, default: '', maxlength: 2000 },
}, { timestamps: true });
schema.index({ reviewId: 1, editorId: 1 }, { unique: true });
export default mongoose.model('ManuscriptEditorScore', schema);
