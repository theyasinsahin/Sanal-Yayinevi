// src/models/readingProgress.js
import mongoose from 'mongoose';

const ReadingProgressSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  bookId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Book',
    required: true,
  },
  lastChapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', default: null },
  completedChapters: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Chapter',
    default: [],
  }],
  lastReadAt: {
    type: Date,
    default: Date.now,
  },
  isCompleted: {
    type: Boolean,
    default: false,
  },
  // When the last chapter was finished; empty again if a new chapter reopens the book. Older records have none.
  completedAt: { type: Date, default: null },
}, { timestamps: true });

// Bir kullanıcı bir kitap için tek kayıt tutabilir
ReadingProgressSchema.index({ userId: 1, bookId: 1 }, { unique: true });
// Reader lists of one book and a person's shelves page through these without scanning.
ReadingProgressSchema.index({ bookId: 1, lastReadAt: -1, _id: -1 });
ReadingProgressSchema.index({ userId: 1, isCompleted: 1, lastReadAt: -1, _id: -1 });

export default mongoose.model('ReadingProgress', ReadingProgressSchema);
