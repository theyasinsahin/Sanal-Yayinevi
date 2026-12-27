// src/models/session.js
import mongoose from 'mongoose';

const SessionSchema = new mongoose.Schema({
  urlSlug: { type: String, unique: true, sparse: true },
  coverImageUrl: { type: String, default: '', maxlength: 2048 },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 150,
  },
  description: {
    type: String,
    default: '',
    maxlength: 2000,
  },
  type: {
    type: String,
    enum: ['OPEN', 'FOLLOWERS_ONLY', 'PRIVATE'],
    required: true,
    default: 'OPEN',
  },
  // BETA is the one private room an author opens for the test readers of a manuscript.
  purpose: { type: String, enum: ['ROOM', 'BETA'], default: 'ROOM' },
  // Sadece PRIVATE tipinde kullanılır, bcrypt ile hashlenmiş
  accessCode: {
    type: String,
    default: null,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  // Members the owner chose to help run the room. They manage its content, never the room itself or this list.
  coHostIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: undefined },
  rules: { type: String, default: '', maxlength: 2000 },
  // For a room opened with the monthly free right: the id of the member's room before it, or "first". Requests sent at
  // the same moment see the same room before them, so the unique index below lets only one of them win.
  freeAfter: { type: String },
  isActive: {
    type: Boolean,
    default: true,
  },
  closedAt: { type: Date, default: null },
  tags: {
    type: [String],
    default: [],
  },
  // Kaç farklı kullanıcı yazı yazdı (denormalized — her yeni entry'de güncellenir)
  participantCount: {
    type: Number,
    default: 0,
  },

  // ── Soft-delete ──────────────────────────────────────────────────
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });

// Liste sayfası için: aktif + yeni olanlar önce
SessionSchema.index({ isActive: 1, createdAt: -1 });
SessionSchema.index({ isDeleted: 1 });
SessionSchema.index({ createdBy: 1 }, { name: 'one_open_beta_room', unique: true, partialFilterExpression: { purpose: 'BETA', isActive: true, isDeleted: false } });

SessionSchema.index({ createdBy: 1, freeAfter: 1 }, { unique: true, partialFilterExpression: { freeAfter: { $type: 'string' } } });
SessionSchema.index({ createdBy: 1, createdAt: -1 });
SessionSchema.index({ coHostIds: 1 }, { sparse: true });

export default mongoose.model('Session', SessionSchema);
