// src/models/notification.js
import mongoose from 'mongoose';

const NotificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { 
    type: String, 
    enum: ['PRINT_UPDATE', 'BOOK_REVIEW', 'POINTS_EARNED', 'BADGE_EARNED', 'FUNDING_RECEIVED', 'NEW_CHAPTER', 'BOOK_LIKED', 'COMMENT_RECEIVED', 'FOLLOW_REQUEST', 'FOLLOW_REQUEST_ACCEPTED', 'NEW_FOLLOWER', 'QUOTE_LIKED', 'SESSION_MENTION', 'SESSION_REPLY', 'COMMENT_MENTION', 'PARAGRAPH_MENTION', 'QUOTE_MENTION', 'AUTHOR_NEW_BOOK', 'AUTHOR_NEW_CHAPTER', 'AUTHOR_CAMPAIGN', 'AUTHOR_ROOM', 'MODERATION', 'AI_BUDGET', 'MANUSCRIPT_REVIEW', 'PRINT_INTEREST', 'OFFER_REQUEST', 'OFFER_UPDATE', 'SESSION_EVENT', 'SESSION_COHOST', 'YEAR_IN_REVIEW'],
    required: true 
  },
  title: { type: String, required: true },
  message: { type: String, required: true },
  icon: { type: String, default: '🏅' },
  isRead: { type: Boolean, default: false },
  meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  dedupKey: String,
}, { timestamps: true });

NotificationSchema.index({ dedupKey: 1 }, { unique: true, partialFilterExpression: { dedupKey: { $type: 'string' } } });

export default mongoose.model('Notification', NotificationSchema);
