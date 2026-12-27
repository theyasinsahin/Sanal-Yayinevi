import mongoose from 'mongoose';

// One line or quote in a member's own notebook, with their private note. The text is kept as it was when it was
// collected, so the note never loses what it is about. Only the owner reads it: the model is on purpose not part of
// the admin data screen, the moderation queue or anything sent to a language model.
const schema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  source: { type: String, enum: ['LINE', 'QUOTE'], required: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', default: null },
  text: { type: String, required: true },
  bookTitle: { type: String, default: '' },
  authorName: { type: String, default: '' },
  chapterTitle: { type: String, default: '' },
  note: { type: String, default: '', maxlength: 2000 },
  collectionIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'NotebookCollection' }], default: [] },
  // Text, note and book in Turkish lower case, for the search box.
  searchText: { type: String, default: '' },
  // Taken out of the notebook. The row stays without its content, so the line is not collected again.
  removed: { type: Boolean, default: false },
  collectedAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ ownerId: 1, source: 1, sourceId: 1 }, { unique: true });
schema.index({ ownerId: 1, removed: 1, collectedAt: -1, _id: -1 });
schema.index({ ownerId: 1, collectionIds: 1 });
export default mongoose.model('NotebookEntry', schema);
