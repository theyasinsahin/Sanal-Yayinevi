import mongoose from 'mongoose';
import { chapterWordCount } from '../utils/chapterLength.js';

const ChapterSchema = new mongoose.Schema({
  urlSlug: { type: String, unique: true, sparse: true },
  bookId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Book',
    required: true,
  },
  authorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  title: String,
  content: String,
  music: {
    type: new mongoose.Schema({
      url: { type: String, required: true },
      title: { type: String, required: true, maxlength: 160 },
      duration: { type: Number, required: true, min: 0, max: 600 },
      publicId: { type: String, required: true },
    }, { _id: false }),
    default: undefined,
  },
  musicVersion: { type: Number, default: 0, select: true },
  isHidden: { type: Boolean, default: false },
  // Waiting for a time to open by itself (services/chapterScheduleService.js). Until then it is hidden and readers
  // are not told that it exists. BLOCKED: the time came, but the chapter could not be published.
  publishAt: Date,
  scheduleState: { type: String, enum: ['SCHEDULED', 'BLOCKED'] },
  // Made while hidden: whoever follows the book is told once, when readers can first open it.
  announcePending: Boolean,
  wordCount: { type: Number, min: 0 },
  pageCount: { type: Number, default: 0 },
  // Content warning slugs that the published text seems to call for; a suggestion to the author, nothing more.
  warningSuggestions: { type: [String], default: [] },

  // The classifier's suggestions, with a sentence for the author, and the ones the author has declined.
  aiWarnings: { type: [new mongoose.Schema({ slug: { type: String, required: true }, reason: { type: String, default: '' } }, { _id: false })], default: [] },
  dismissedWarnings: { type: [String], default: [] },
  // Hidden by moderation: the author cannot open the chapter again before an administrator decides.
  heldByReview: { type: Boolean, default: false },

  // ── Soft-delete ──────────────────────────────────────────────────
  adminArchiveId: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminAudit' },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });

ChapterSchema.index({ isDeleted: 1 });
ChapterSchema.index({ isHidden: 1, _id: 1 });
ChapterSchema.index({ scheduleState: 1, publishAt: 1 }, { partialFilterExpression: { scheduleState: 'SCHEDULED' } });
ChapterSchema.pre('validate', function () {
  if (this.isModified('content') || this.wordCount == null) this.wordCount = chapterWordCount(this.content);
});
ChapterSchema.index({ bookId: 1, isDeleted: 1 });
ChapterSchema.index({ bookId: 1, isDeleted: 1, createdAt: 1, _id: 1 });

export default mongoose.model('Chapter', ChapterSchema);
