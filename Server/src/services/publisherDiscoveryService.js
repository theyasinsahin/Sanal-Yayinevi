// Finished, public books for partner publishers: public facts and totals, never who reads them.
import mongoose from 'mongoose';
import Book from '../models/book.js';
import BookDiscoveryStat from '../models/bookDiscoveryStat.js';
import Genre from '../models/genre.js';
import ManuscriptReview from '../models/manuscriptReview.js';
import PublisherBlock from '../models/publisherBlock.js';
import PublisherOffer from '../models/publisherOffer.js';
import ReadingProgress from '../models/readingProgress.js';
import User from '../models/user.js';
import { MIN_READERS_FOR_RATE } from '../config/publishing.js';
import { literalSearch } from '../security/search.js';
import { inactiveUserIds } from '../utils/activeUsers.js';
import { fail, id, page as pageNumber } from '../utils/serviceGuards.js';
import { isAdult } from './birthDateService.js';
import { troubledBooks } from './printEstimateService.js';
import { finishedAndPublicFilter, interestCounts } from './printInterestService.js';
import { requireMembership, requireOffersOpen } from './publisherOrgService.js';

const PAGE_SIZE = 20, BATCH = 200;
const SORTS = { INTEREST: { interestCount: -1 }, COMPLETION: { completionRate: -1 }, NEWEST: { publishedAt: -1 } };

/** Whether an author may be offered something: a member who is of age, has not switched offers off and has not blocked this publisher. */
export const wantsOffers = (author, now) => Boolean(author) && isAdult(author, now) && author.authorSettings?.publishingVisible !== false;

/** Recounts every book that publishers may see, and forgets those they no longer may. */
export async function refreshDiscovery({ now = new Date() } = {}) {
  const hidden = await inactiveUserIds();
  let last = null, total = 0;
  for (;;) {
    const books = await Book.find({ ...finishedAndPublicFilter, authorId: { $nin: hidden }, ...(last && { _id: { $gt: last } }) }).sort({ _id: 1 }).limit(BATCH).select('genreIds publishDate createdAt authorId').lean().exec();
    if (!books.length) break;
    last = books.at(-1)._id;
    const ids = books.map(book => book._id);
    const [interest, readers, troubled] = await Promise.all([
      interestCounts(ids),
      ReadingProgress.aggregate([
        { $match: { bookId: { $in: ids }, userId: { $nin: hidden } } },
        { $lookup: { from: Book.collection.name, localField: 'bookId', foreignField: '_id', as: 'book', pipeline: [{ $project: { authorId: 1 } }] } },
        { $match: { $expr: { $not: [{ $in: ['$userId', '$book.authorId'] }] } } },
        { $group: { _id: '$bookId', total: { $sum: 1 }, finished: { $sum: { $cond: ['$isCompleted', 1, 0] } } } },
      ]).exec(),
      troubledBooks(ids),
    ]);
    const countOf = new Map(readers.map(row => [String(row._id), row]));
    const open = books.filter(book => !troubled.has(String(book._id)));
    if (open.length) await BookDiscoveryStat.bulkWrite(open.map(book => {
      const { total: readerCount = 0, finished = 0 } = countOf.get(String(book._id)) || {};
      return { updateOne: { filter: { bookId: book._id }, upsert: true, update: { $set: { genreIds: book.genreIds || [], publishedAt: book.publishDate || book.createdAt, interestCount: interest.get(String(book._id)) || 0,
        readerCount, completionRate: readerCount < MIN_READERS_FOR_RATE ? -1 : Math.round(finished / readerCount * 100), refreshedAt: now } } } };
    }));
    total += open.length;
  }
  await BookDiscoveryStat.deleteMany({ refreshedAt: { $lt: now } });
  return total;
}

export async function publisherDiscovery(context, { genreId, sort = 'INTEREST', search = '', page = 1 } = {}) {
  requireOffersOpen(); pageNumber(page);
  const { publisher } = await requireMembership(context);
  if (search.length > 100) throw fail('Geçerli bir arama yaz.');
  const term = search.trim() && new RegExp(literalSearch(search.trim()).replace(/[iİıI]/g, '[iİıI]'), 'i');
  // The numbers may be an hour old; whether a book is still public is asked now.
  const [result] = await BookDiscoveryStat.aggregate([
    { $match: genreId ? { genreIds: new mongoose.Types.ObjectId(String(id(genreId))) } : {} },
    { $lookup: { from: Book.collection.name, localField: 'bookId', foreignField: '_id', as: 'book', pipeline: [{ $match: finishedAndPublicFilter }, { $project: { title: 1, urlSlug: 1, imageUrl: 1, description: 1, authorId: 1 } }] } },
    { $unwind: '$book' },
    { $lookup: { from: User.collection.name, localField: 'book.authorId', foreignField: '_id', as: 'author', pipeline: [{ $match: { isDeleted: false, isActive: { $ne: false } } }, { $project: { fullName: 1, username: 1, birthDate: 1, 'authorSettings.publishingVisible': 1 } }] } },
    { $unwind: '$author' },
    ...(term ? [{ $match: { $or: [{ 'book.title': term }, { 'author.fullName': term }] } }] : []),
    { $facet: { count: [{ $count: 'total' }], items: [{ $sort: { ...SORTS[sort], bookId: 1 } }, { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }] } },
  ]).exec();
  const ids = result.items.map(item => item.bookId), total = result.count[0]?.total || 0;
  const [genres, shared, offers, blocks] = await Promise.all([
    Genre.find({ _id: { $in: result.items.flatMap(item => item.genreIds) } }).select('name').lean().exec(),
    ManuscriptReview.distinct('bookId', { bookId: { $in: ids }, sharedWithPublishers: true, report: { $exists: true } }),
    PublisherOffer.find({ publisherId: publisher._id, bookId: { $in: ids }, open: true }).select('bookId').lean().exec(),
    PublisherBlock.find({ publisherId: publisher._id, authorId: { $in: result.items.map(item => item.author._id) } }).select('authorId').lean().exec(),
  ]);
  const has = (list, value) => list.some(item => String(item) === String(value)), names = new Map(genres.map(genre => [String(genre._id), genre.name]));
  return { total, page, totalPages: Math.ceil(total / PAGE_SIZE), items: result.items.map(item => ({
    id: String(item.bookId), title: item.book.title, urlSlug: item.book.urlSlug || null, imageUrl: item.book.imageUrl || '', summary: item.book.description || '', authorName: item.author.fullName || item.author.username,
    genres: item.genreIds.map(value => names.get(String(value))).filter(Boolean), publishedAt: item.publishedAt, interestCount: item.interestCount, readerCount: item.readerCount,
    completionRate: item.completionRate < 0 ? null : item.completionRate, refreshedAt: item.refreshedAt, hasManuscriptReview: has(shared, item.bookId),
    openOfferId: offers.find(offer => String(offer.bookId) === String(item.bookId))?._id || null,
    // One answer for every reason, so that a block or an age cannot be told apart.
    acceptsOffers: wantsOffers(item.author) && !has(blocks.map(block => block.authorId), item.author._id),
  })) };
}
