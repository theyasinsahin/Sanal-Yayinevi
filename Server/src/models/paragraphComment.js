// src/models/paragraphComment.js
import mongoose from 'mongoose';
import { moderationStateField } from '../utils/moderationVisibility.js';

const ParagraphCommentSchema = new mongoose.Schema({
  bookId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Book',    required: true },
  chapterId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', required: true },
  userId:         { type: mongoose.Schema.Types.ObjectId, ref: 'User',    required: true },
  paragraphIndex: { type: Number, required: true },
  content:        { type: String, required: true },
  likedBy:        [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', default: [] }],
  // PRIVATE comments are seen only by their author and the chosen people in `visibleTo` (followed, at most ten).
  visibility:     { type: String, enum: ['PUBLIC', 'PRIVATE'], default: 'PUBLIC' },
  visibleTo:      { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [], validate: value => value.length <= 10 },
  isSpoiler:      { type: Boolean, default: false },
  moderationState: moderationStateField,
  adminArchiveId: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminAudit' },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });

ParagraphCommentSchema.index({ chapterId: 1, paragraphIndex: 1 });
ParagraphCommentSchema.index({ userId: 1, bookId: 1 });

export default mongoose.model('ParagraphComment', ParagraphCommentSchema);