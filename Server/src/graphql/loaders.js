import DataLoader from 'dataloader';
import User from '../models/user.js';
import Genre from '../models/genre.js';
import ClassificationTerm from '../models/classificationTerm.js';
import Comment from '../models/comment.js';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import Quote from '../models/quote.js';
import { heldFilter } from '../utils/moderationVisibility.js';
import PrintInterest from '../models/printInterest.js';
import { interestCounts } from '../services/printInterestService.js';
import * as entitlements from '../services/entitlementService.js';
import { inactiveUserIds } from '../utils/activeUsers.js';

export function createLoaders() {
  let inactive;
  const inactiveIds = () => inactive ||= Promise.resolve(inactiveUserIds());
  const recordId = value => String(value?._id ?? value);
  const byId = Model => new DataLoader(async ids => {
    const query = Model.find({ _id: { $in: ids.map(recordId) }, ...(Model === User ? { isDeleted: false, isActive: { $ne: false } } : {}) });
    if (Model === Chapter) query.select('-content');
    const records = await query.exec();
    const map = new Map(records.map(record => [String(record._id), record]));
    return ids.map(id => map.get(recordId(id)) || null);
  }, { cacheKeyFn: recordId, maxBatchSize: 100 });
  return {
    firstOpenChapters: new DataLoader(async ids => {
      const records = await Chapter.aggregate([
        { $match: { bookId: { $in: ids.map(id => new Chapter.base.Types.ObjectId(recordId(id))) }, isDeleted: false, isHidden: { $ne: true }, authorId: { $nin: await inactiveIds() } } },
        { $sort: { bookId: 1, createdAt: 1, _id: 1 } },
        { $group: { _id: '$bookId', chapterId: { $first: '$_id' } } },
      ]).exec();
      const map = new Map(records.map(record => [String(record._id), record.chapterId]));
      return ids.map(id => map.get(recordId(id)) || null);
    }, { cacheKeyFn: recordId, maxBatchSize: 100 }),
    users: byId(User), books: byId(Book), chapters: byId(Chapter), quotes: byId(Quote), genres: byId(Genre), classificationTerms: byId(ClassificationTerm), inactiveIds,
    // One query per member and request, however many fields ask.
    entitlements: new DataLoader(ids => Promise.all(ids.map(id => entitlements.list(id))), { cacheKeyFn: recordId }),
    // Keys are `${viewerId}:${bookId}`: which of these books the signed-in reader has liked (book cards' heart).
    viewerLikes: new DataLoader(async keys => {
      const byViewer = new Map();
      for (const key of keys) { const [viewer, book] = key.split(':'); if (!byViewer.has(viewer)) byViewer.set(viewer, []); byViewer.get(viewer).push(book); }
      const liked = new Set();
      for (const [viewer, books] of byViewer) {
        const records = await Book.find({ _id: { $in: books }, likedBy: viewer }).select('_id').lean();
        for (const record of records) liked.add(`${viewer}:${record._id}`);
      }
      return keys.map(key => liked.has(key));
    }, { maxBatchSize: 100 }),
    printInterestCounts: new DataLoader(async ids => {
      const counts = await interestCounts(ids);
      return ids.map(id => counts.get(String(id)) || 0);
    }, { cacheKeyFn: String, maxBatchSize: 100 }),
    // Keys are `${viewerId}:${bookId}`, one viewer per request.
    viewerPrintInterest: new DataLoader(async keys => {
      const pairs = keys.map(key => key.split(':'));
      const records = await PrintInterest.find({ userId: pairs[0][0], bookId: { $in: pairs.map(([, book]) => book) } }).select('bookId').lean();
      const wanted = new Set(records.map(record => String(record.bookId)));
      return pairs.map(([, book]) => wanted.has(book));
    }, { maxBatchSize: 100 }),
    commentCounts: new DataLoader(async ids => {
      const counts = await Comment.aggregate([
        { $match: { bookId: { $in: ids.map(id => new Comment.base.Types.ObjectId(String(id))) }, isDeleted: false, ...heldFilter(), userId: { $nin: await inactiveIds() } } },
        { $group: { _id: '$bookId', count: { $sum: 1 } } },
      ]).exec();
      const map = new Map(counts.map(record => [String(record._id), record.count]));
      return ids.map(id => map.get(String(id)) || 0);
    }, { cacheKeyFn: String, maxBatchSize: 100 }),
  };
}
export const getLoaders = context => context.loaders ||= createLoaders();

export function selectedFields(info) {
  const fields = new Set(), visited = new Set();
  const collect = selectionSet => selectionSet?.selections.forEach(selection => {
    if (selection.kind === 'Field') fields.add(selection.name.value);
    if (selection.kind === 'InlineFragment') collect(selection.selectionSet);
    if (selection.kind === 'FragmentSpread' && !visited.has(selection.name.value)) {
      visited.add(selection.name.value); collect(info.fragments[selection.name.value]?.selectionSet);
    }
  });
  info.fieldNodes.forEach(node => collect(node.selectionSet));
  return fields;
}
