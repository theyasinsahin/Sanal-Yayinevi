import Comment from '../../models/comment.js';
import ParagraphComment from '../../models/paragraphComment.js';
import Quote from '../../models/quote.js';
import { inactiveUserIds } from '../../utils/activeUsers.js';
import { heldFilter } from '../../utils/moderationVisibility.js';

// Everything the author learns comes through this one filter: only texts that any visitor may read, written by
// active readers other than the author. Private, deleted, removed and held texts never get past it.
async function openTo(book) {
  return { bookId: book._id, isDeleted: { $ne: true }, visibility: { $ne: 'PRIVATE' }, userId: { $nin: [...await inactiveUserIds(), book.authorId] }, ...heldFilter() };
}

export const publicParagraphComments = async book => ParagraphComment.find(await openTo(book)).sort({ paragraphIndex: 1, createdAt: 1, _id: 1 }).select('chapterId paragraphIndex content isSpoiler createdAt').lean();
/** Comments on the book page. They belong to no chapter. */
export const publicBookComments = async book => Comment.find(await openTo(book)).sort({ date: 1, _id: 1 }).select('content isSpoiler date').lean();
/** Quotes taken from the text; a repost points at somebody else's quote and is not a second one. */
export const publicQuotes = async book => Quote.find({ ...await openTo(book), isRepost: { $ne: true }, chapterId: { $ne: null } }).select('chapterId text').lean();
