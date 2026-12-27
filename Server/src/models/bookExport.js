import mongoose from 'mongoose';

// A finished PDF or EPUB of one book, kept for a week. The file is stored here, because it holds the whole
// manuscript: it must never have a public address.
const schema = new mongoose.Schema({
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  format: { type: String, enum: ['PDF', 'EPUB'], required: true },
  contentHash: { type: String, required: true },
  includeHidden: { type: Boolean, default: false },
  state: { type: String, enum: ['QUEUED', 'RUNNING', 'READY', 'FAILED'], default: 'QUEUED' },
  attempts: { type: Number, default: 0 },
  leaseUntil: Date,
  // CHANGED: the text was edited before its turn came. TOO_LARGE, ERROR.
  failure: String,
  file: { type: Buffer, select: false },
  sizeBytes: Number,
  pages: Number,
  // What could not be carried over: pictures from other addresses, characters the font does not have.
  omittedPictures: { type: Number, default: 0 },
  missingCharacters: { type: [String], default: [] },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ bookId: 1, format: 1, contentHash: 1 }, { unique: true });
schema.index({ state: 1, createdAt: 1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('BookExport', schema);
