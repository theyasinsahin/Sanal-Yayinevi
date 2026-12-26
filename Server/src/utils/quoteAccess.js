import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import Quote from '../models/quote.js';
import User from '../models/user.js';
import Chapter from '../models/chapter.js';
import Book from '../models/book.js';
import { HELD, heldFilter, isHeldFrom } from './moderationVisibility.js';
import { canReadBook } from './bookAccess.js';

// Missing visibility belongs to quotes created before this feature. Unknown
// values are not public. Private quotes have no administrator/follower bypass.
const publicVisibility = [{ visibility: 'PUBLIC' }, { visibility: { $exists: false } }];
// A quote under review is not public until it is approved.
export const publicQuoteFilter = () => ({ $or: publicVisibility, ...heldFilter() });
export const isPublicQuote = quote => quote && (quote.visibility === 'PUBLIC' || quote.visibility === undefined);
export const quoteOwnerId = viewer => viewer?._id ?? viewer?.id;
// `includeHeld` is for the admin data screen, where texts under review are looked at.
export const canReadQuote = (quote, viewer, { includeHeld = false } = {}) => Boolean(quote && (includeHeld || !isHeldFrom(quote, viewer)) && (isPublicQuote(quote)
  || (quote.visibility === 'PRIVATE' && quoteOwnerId(viewer) && String(quote.userId?._id ?? quote.userId) === String(quoteOwnerId(viewer)))));
export const quoteVisibilityFilter = (viewer, { includeHeld = false } = {}) => ({
  $or: quoteOwnerId(viewer) ? [...publicVisibility, { visibility: 'PRIVATE', userId: quoteOwnerId(viewer) }] : publicVisibility,
  ...(includeHeld ? {} : heldFilter(viewer)),
});
export const quoteUnavailable = () => new GraphQLError('Alıntı bulunamadı veya erişim izniniz yok.', { extensions: { code: 'NOT_FOUND' } });

export async function requireQuote(id, viewer, { publicOnly = false } = {}) {
  if (!mongoose.isObjectIdOrHexString(id)) throw quoteUnavailable();
  const quote = await Quote.findOne({ _id: id, isDeleted: { $ne: true } });
  if (!quote || !(publicOnly ? isPublicQuote(quote) && quote.moderationState !== HELD : canReadQuote(quote, viewer))) throw quoteUnavailable();
  const book = await Book.findById(quote.bookId);
  if (!canReadBook(book, publicOnly ? null : viewer)) throw quoteUnavailable();
  if (quote.chapterId && await Chapter.exists({ _id: quote.chapterId, isHidden: true })) throw quoteUnavailable();
  if (!await User.exists({ _id: quote.userId, isDeleted: false, isActive: { $ne: false } })) throw quoteUnavailable();
  if (quote.isRepost) {
    const original = await Quote.findOne({ _id: quote.originalQuoteId, isDeleted: { $ne: true }, ...publicQuoteFilter() });
    if (!original || !await User.exists({ _id: original.userId, isDeleted: false, isActive: { $ne: false } })) throw quoteUnavailable();
    if (original.chapterId && await Chapter.exists({ _id: original.chapterId, isHidden: true })) throw quoteUnavailable();
  }
  return quote;
}
