/** The page where a moderated content is shown, or null when it has none (messages, deleted books). */
export function moderationPlace({ targetType, targetId, place = {}, book, author }) {
  switch (targetType) {
    case 'COMMENT': return book && `/book-detail/${book.id}#comment-${targetId}`;
    case 'PARAGRAPH_COMMENT': return book && `/book-reader/${book.id}?chapter=${place.chapterId}&paragraph=${place.paragraphIndex}#paragraph-comment-${targetId}`;
    case 'QUOTE': return `/quotes/${targetId}`;
    case 'QUOTE_COMMENT': return `/quotes/${place.quoteId}#quote-comment-${targetId}`;
    case 'SESSION_ENTRY': return `/sessions/${place.sessionId}#entry-${targetId}`;
    case 'CHAPTER': return book && `/book-reader/${book.id}?chapter=${targetId}`;
    case 'BOOK': return `/book-detail/${targetId}`;
    case 'SESSION': return `/sessions/${targetId}`;
    case 'PROFILE': return `/user/${targetId}`;
    case 'PRINTED_READING': return author && `/user/${author.id}?sekme=library`;
    default: return null;
  }
}
