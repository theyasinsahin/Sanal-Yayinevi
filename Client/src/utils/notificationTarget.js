export function notificationTarget(notification, user) {
  const { type } = notification;
  const meta = notification.meta || {};
  const segment = value => typeof value === 'string' && value ? encodeURIComponent(value) : null;
  const bookId = segment(meta.bookId);
  const chapterId = segment(meta.chapterId);
  const userId = segment(meta.userId || meta.requesterId);
  const commentId = segment(meta.commentId);
  const entryId = segment(meta.entryId);
  const sessionId = segment(meta.sessionId);
  const quoteId = segment(meta.quoteId);
  switch (type) {
    case 'POINTS_EARNED': return null;
    case 'AI_BUDGET': return user?.role === 'ADMIN' ? '/admin' : null;
    case 'MANUSCRIPT_REVIEW': return bookId ? `/dashboard/${bookId}?panel=review` : null;
    case 'YEAR_IN_REVIEW': return '/yilin';
    case 'PRINT_INTEREST': return bookId ? `/dashboard/${bookId}?panel=publishing` : null;
    case 'OFFER_UPDATE': return bookId ? `/dashboard/${bookId}?panel=publishing${segment(meta.offerId) ? `&teklif=${segment(meta.offerId)}` : segment(meta.requestId) ? `&talep=${segment(meta.requestId)}` : ''}` : null;
    case 'OFFER_REQUEST': return `/publisher${segment(meta.offerId) ? `?bolum=teklifler&teklif=${segment(meta.offerId)}` : segment(meta.requestId) ? `?bolum=talepler&talep=${segment(meta.requestId)}` : ''}`;
    case 'MODERATION': return `/denetim-kararlari${segment(meta.caseId) ? `#karar-${segment(meta.caseId)}` : ''}`;
    case 'BOOK_REVIEW': return user?.role === 'ADMIN' ? '/admin/printed-books' : bookId ? `/book-detail/${bookId}` : '/printed-books';
    case 'NEW_CHAPTER': return bookId ? `/book-reader/${bookId}${chapterId ? `?chapter=${chapterId}` : ''}` : null;
    case 'AUTHOR_NEW_BOOK':
    case 'AUTHOR_CAMPAIGN': return bookId ? `/book-detail/${bookId}` : null;
    case 'AUTHOR_NEW_CHAPTER': return bookId ? `/book-reader/${bookId}${chapterId ? `?chapter=${chapterId}` : ''}` : null;
    case 'SESSION_EVENT':
    case 'SESSION_COHOST':
    case 'AUTHOR_ROOM': return sessionId ? `/sessions/${sessionId}` : null;
    case 'BOOK_LIKED': return bookId ? `/book-detail/${bookId}` : null;
    case 'COMMENT_RECEIVED':
    case 'COMMENT_MENTION': return bookId ? `/book-detail/${bookId}${commentId ? `#comment-${commentId}` : '#comments'}` : null;
    case 'PARAGRAPH_MENTION': return bookId && chapterId && Number.isInteger(meta.paragraphIndex) && meta.paragraphIndex >= 0
      ? `/book-reader/${bookId}?chapter=${chapterId}&paragraph=${meta.paragraphIndex}${commentId ? `#paragraph-comment-${commentId}` : ''}` : null;
    case 'QUOTE_MENTION': return quoteId ? `/quotes/${quoteId}${commentId ? `#quote-comment-${commentId}` : ''}` : null;
    case 'QUOTE_LIKED': return quoteId ? `/quotes/${quoteId}` : null;
    case 'SESSION_MENTION':
    case 'SESSION_REPLY': return sessionId ? `/sessions/${sessionId}${entryId ? `#entry-${entryId}` : ''}` : null;
    case 'FOLLOW_REQUEST':
    case 'FOLLOW_REQUEST_ACCEPTED':
    case 'NEW_FOLLOWER': return userId ? `/user/${userId}` : null;
    case 'BADGE_EARNED': return '/profile';
    // Kept for notifications sent by the removed print funding system.
    case 'PRINT_UPDATE':
    case 'FUNDING_RECEIVED': return bookId ? `/book-detail/${bookId}` : null;
    default: return null;
  }
}
