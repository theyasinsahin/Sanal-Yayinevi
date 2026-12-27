import mongoose from 'mongoose';

// A line a reader underlined for a few followed people, or only for themselves (no recipients). The anchor keeps the text and its surroundings so the line can be
// found again after the author edits the chapter (see Client/src/utils/highlightAnchor.js and docs/test-vectors).
const AnchorSchema = new mongoose.Schema({
  paragraphIndex: { type: Number, required: true, min: 0 },
  start: { type: Number, required: true, min: 0 },
  end: { type: Number, required: true, min: 1 },
  text: { type: String, required: true, maxlength: 500 },
  prefix: { type: String, default: '', maxlength: 64 },
  suffix: { type: String, default: '', maxlength: 64 },
  chapterRevision: { type: Number, required: true },
}, { _id: false });

const SharedHighlightSchema = new mongoose.Schema({
  chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', required: true },
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  anchor: { type: AnchorSchema, required: true },
  recipients: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], validate: value => value.length <= 10 },
  // Recipients who hid this line for themselves. The owner and the other recipients are not told.
  hiddenBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
}, { timestamps: true });

SharedHighlightSchema.index({ chapterId: 1, recipients: 1, createdAt: 1 });
SharedHighlightSchema.index({ chapterId: 1, ownerId: 1, createdAt: 1 });
SharedHighlightSchema.index({ ownerId: 1, chapterId: 1, 'anchor.paragraphIndex': 1, 'anchor.start': 1, 'anchor.end': 1 });

export default mongoose.model('SharedHighlight', SharedHighlightSchema);
