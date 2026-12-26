import Comment from '../../models/comment.js';
import Quote from '../../models/quote.js';
import SessionEntry from '../../models/sessionEntry.js';
import * as ScoreService from '../scoreService.js';

// A text held at birth earns its points once it is approved. Points are recorded per source, so nothing is paid twice.
const awards = {
  COMMENT: async id => { const record = await Comment.findById(id); if (record && !record.parentId) await ScoreService.onCommentCreated(record.userId, record._id); },
  QUOTE: async id => {
    const record = await Quote.findById(id);
    if (record?.visibility === 'PRIVATE') return;
    if (record?.isRepost) await ScoreService.onRepostCreated(record.userId, record.originalQuoteId);
    else if (record) await ScoreService.onQuoteCreated(record.userId, record._id);
  },
  SESSION_ENTRY: async id => { const record = await SessionEntry.findById(id); if (record) await ScoreService.onSessionEntryAdded(record.userId, record._id); },
};
export const awardApprovedContent = async (targetType, id) => { await awards[targetType]?.(id); };
