import mongoose from 'mongoose';

// What readers say about one chapter, or about the whole book when `chapterId` is null. Written by the comment
// summary job; holds no reader. A quote keeps the id of its comment so it disappears together with it.
const schema = new mongoose.Schema({
  bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', default: null },
  // Hash of the comments and the prompt version. The same comments are never paid for twice.
  contentHash: { type: String, required: true },
  promptVersion: { type: String, required: true },
  commentCount: { type: Number, required: true, min: 0 },
  // Fewer when a long discussion was sampled to stay within the cost limit.
  readCount: { type: Number, required: true, min: 0 },
  // The provider gave no usable answer; tried again only when the comments change.
  unreadable: { type: Boolean, default: false },
  themes: { type: [String], default: [] },
  praise: { type: [String], default: [] },
  criticism: { type: [String], default: [] },
  confusionPoints: { type: [{ _id: false, paragraphIndex: { type: Number, default: null }, note: String }], default: [] },
  sentiment: { type: new mongoose.Schema({ positive: Number, mixed: Number, negative: Number }, { _id: false }) },
  representativeQuotes: { type: [{ _id: false, commentId: mongoose.Schema.Types.ObjectId, text: String }], default: [] },
  generatedAt: { type: Date, required: true },
});
schema.index({ bookId: 1, chapterId: 1 }, { unique: true });
export default mongoose.model('ChapterInsightSummary', schema);
