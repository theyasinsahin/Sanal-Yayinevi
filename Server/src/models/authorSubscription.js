import mongoose from 'mongoose';

// The "bell" next to an author: a reader gets notified about an author's activity without following them
// (following still needs the author's approval). One record per reader and author.
const AuthorSubscriptionSchema = new mongoose.Schema({
  subscriberId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  events: {
    newBook: { type: Boolean, default: true },
    // ALL books, only the books in chapterBookIds, or none.
    newChapter: { type: String, enum: ['ALL', 'SELECTED', 'NONE'], default: 'ALL' },
    campaign: { type: Boolean, default: true },
    publicRoom: { type: Boolean, default: true },
  },
  chapterBookIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Book' }],
}, { timestamps: true });

AuthorSubscriptionSchema.index({ subscriberId: 1, authorId: 1 }, { unique: true });
AuthorSubscriptionSchema.index({ authorId: 1 });

export default mongoose.model('AuthorSubscription', AuthorSubscriptionSchema);
