// The private quote notebook of the Reader package. Writing needs the package; reading, exporting and deleting one's own
// notes never does, so nothing a member wrote is locked away when a package ends.
import mongoose from 'mongoose';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import NotebookCollection from '../models/notebookCollection.js';
import NotebookEntry from '../models/notebookEntry.js';
import Quote from '../models/quote.js';
import SharedHighlight from '../models/sharedHighlight.js';
import User from '../models/user.js';
import { fail, id, int, page as pageNumber, text } from '../utils/serviceGuards.js';
import { getLoaders } from '../graphql/loaders.js';
import * as entitlements from './entitlementService.js';
import { screenFields } from './moderation/screening.js';

export const NOTE_MAX = 2000, MOST_COLLECTIONS = 100, MOST_ENTRIES = 5000;
const KEY = 'READER_QUOTE_NOTEBOOK', PAGE = 20, IN_COLLECTIONS = 20;
const MODELS = { LINE: SharedHighlight, QUOTE: Quote };
const lower = value => String(value || '').toLocaleLowerCase('tr-TR').replace(/\s+/gu, ' ').trim();
const escaped = value => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const searchTextOf = entry => lower([entry.text, entry.note, entry.bookTitle, entry.authorName].join(' '));
const ownerOf = context => {
  const userId = context.user?._id || context.user?.id;
  if (!userId) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  return new mongoose.Types.ObjectId(String(userId));
};

/** Only the gravest words are refused, and nothing about the refusal is stored or shown to anybody. */
function privateText(value, message) {
  try { screenFields({ value }, { lexiconOnly: ['value'] }); }
  catch (error) { throw error.extensions?.code === 'CONTENT_BLOCKED' ? fail(message, 'CONTENT_BLOCKED') : error; }
  return value;
}

/** What the notebook keeps of a line or quote. The titles are kept too: a book may be withdrawn later. */
async function snapshots(rows) {
  const ids = key => [...new Set(rows.map(row => row[key] && String(row[key])).filter(Boolean))];
  const [books, chapters] = await Promise.all([
    Book.find({ _id: { $in: ids('bookId') } }).select('title authorId printedAuthor').lean(), Chapter.find({ _id: { $in: ids('chapterId') } }).select('title').lean(),
  ]);
  const authors = new Map((await User.find({ _id: { $in: books.map(book => book.authorId).filter(Boolean) } }).select('fullName username').lean()).map(user => [String(user._id), user.fullName || user.username]));
  const bookOf = new Map(books.map(book => [String(book._id), book])), chapterOf = new Map(chapters.map(chapter => [String(chapter._id), chapter.title]));
  return rows.map(row => {
    const book = bookOf.get(String(row.bookId));
    const entry = { ...row, bookTitle: book?.title || '', authorName: book?.printedAuthor || authors.get(String(book?.authorId)) || '', chapterTitle: row.chapterTitle || chapterOf.get(String(row.chapterId)) || '' };
    return { ...entry, searchText: searchTextOf(entry) };
  });
}
const fromSource = {
  LINE: line => ({ source: 'LINE', sourceId: line._id, bookId: line.bookId, chapterId: line.chapterId, text: line.anchor.text, collectedAt: line.createdAt }),
  QUOTE: quote => ({ source: 'QUOTE', sourceId: quote._id, bookId: quote.bookId, chapterId: quote.chapterId || null, chapterTitle: quote.chapterTitle, text: quote.text, collectedAt: quote.createdAt }),
};
const sourceFilter = { LINE: ownerId => ({ ownerId }), QUOTE: ownerId => ({ userId: ownerId, isRepost: { $ne: true }, isDeleted: { $ne: true } }) };

/** Brings the member's own lines and quotes into the notebook. Those they took out stay out. */
async function collect(ownerId) {
  await NotebookEntry.init();
  const known = new Set((await NotebookEntry.distinct('sourceId', { ownerId })).map(String));
  if (known.size >= MOST_ENTRIES) return;
  const missing = [];
  for (const [source, Model] of Object.entries(MODELS)) {
    const own = await Model.find(sourceFilter[source](ownerId)).select('_id').sort({ createdAt: -1 }).limit(MOST_ENTRIES).lean();
    const wanted = own.map(row => row._id).filter(value => !known.has(String(value))).slice(0, MOST_ENTRIES - known.size - missing.length);
    if (wanted.length) missing.push(...(await Model.find({ _id: { $in: wanted } }).lean()).map(fromSource[source]));
  }
  if (!missing.length) return;
  // Two tabs may collect at once; the unique index keeps one row of each.
  await NotebookEntry.bulkWrite((await snapshots(missing)).map(entry => ({ updateOne: { filter: { ownerId, source: entry.source, sourceId: entry.sourceId }, update: { $setOnInsert: entry }, upsert: true } })), { ordered: false })
    .catch(error => { if (error.code !== 11000) throw error; });
}

const mayWrite = async context => (await getLoaders(context).entitlements.load(String(ownerOf(context)))).has(KEY);

function filterOf(ownerId, { search = '', collectionId, source } = {}) {
  const wanted = lower(search);
  if (wanted.length > 100) throw fail('Arama en fazla 100 karakter olabilir.');
  return { ownerId, removed: false, ...(source && { source }), ...(collectionId && { collectionIds: id(collectionId, 'collectionId') }), ...(wanted && { searchText: { $regex: escaped(wanted) } }) };
}

export async function notebook(context, { page = 1, ...choice } = {}) {
  const ownerId = ownerOf(context), writable = await mayWrite(context);
  pageNumber(page);
  if (writable) await collect(ownerId);
  const filter = filterOf(ownerId, choice);
  const [items, total, size] = await Promise.all([
    NotebookEntry.find(filter).sort({ collectedAt: -1, _id: -1 }).skip((page - 1) * PAGE).limit(PAGE).lean(), NotebookEntry.countDocuments(filter), NotebookEntry.countDocuments({ ownerId, removed: false }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE)), size, writable };
}

export async function notebookCollections(context) {
  const ownerId = ownerOf(context);
  const [collections, counts] = await Promise.all([
    NotebookCollection.find({ ownerId }).sort({ key: 1 }).lean(),
    NotebookEntry.aggregate([{ $match: { ownerId, removed: false } }, { $unwind: '$collectionIds' }, { $group: { _id: '$collectionIds', count: { $sum: 1 } } }]),
  ]);
  const countOf = new Map(counts.map(row => [String(row._id), row.count]));
  return collections.map(collection => ({ ...collection, count: countOf.get(String(collection._id)) || 0 }));
}

/** Writes the note and collections of one line or quote, and puts it into the notebook if it is not there yet. */
export async function saveNotebookEntry(context, { source, sourceId, note, collectionIds }) {
  const ownerId = ownerOf(context);
  await entitlements.require(context, KEY);
  id(sourceId, 'sourceId');
  const key = { ownerId, source, sourceId: new mongoose.Types.ObjectId(sourceId) };
  let entry = await NotebookEntry.findOne(key).lean();
  const row = (!entry || entry.removed) && await MODELS[source].findOne({ _id: sourceId, ...sourceFilter[source](ownerId) }).lean();
  if ((!entry || entry.removed) && !row) throw fail('Satır bulunamadı.', 'NOT_FOUND');
  const values = {};
  if (row) {
    if (!entry && await NotebookEntry.countDocuments({ ownerId, removed: false }) >= MOST_ENTRIES) throw fail(`Defterde en fazla ${MOST_ENTRIES} satır tutabilirsin.`);
    const [taken] = await snapshots([fromSource[source](row)]);
    Object.assign(values, taken, { removed: false });
    entry = { ...entry, ...taken, note: '', collectionIds: [] };
  }
  if (note !== undefined && note !== null) values.note = privateText(text(note, 'Not', 0, NOTE_MAX), 'Bu not çok ağır bir ifade içerdiği için kaydedilmedi. Notu düzenleyip yeniden dene.');
  if (collectionIds) {
    const wanted = [...new Set(collectionIds.map(value => id(value, 'collectionIds')))];
    int(wanted.length, 'Koleksiyon sayısı', 0, IN_COLLECTIONS);
    if (await NotebookCollection.countDocuments({ _id: { $in: wanted }, ownerId }) !== wanted.length) throw fail('Koleksiyon bulunamadı.', 'NOT_FOUND');
    values.collectionIds = wanted;
  }
  values.searchText = searchTextOf({ ...entry, ...values });
  await NotebookEntry.init();
  return NotebookEntry.findOneAndUpdate(key, { $set: values }, { upsert: true, returnDocument: 'after', runValidators: true }).lean();
}

/** Takes a line out of the notebook and erases its note. The line or quote itself stays where it is. */
export async function removeNotebookEntry(context, { id: entryId }) {
  const { matchedCount } = await NotebookEntry.updateOne({ _id: id(entryId), ownerId: ownerOf(context), removed: false }, { $set: { removed: true, note: '', collectionIds: [], searchText: '', text: '–', bookTitle: '', authorName: '', chapterTitle: '' } });
  if (!matchedCount) throw fail('Satır bulunamadı.', 'NOT_FOUND');
  return { code: 200, message: 'Satır defterinden çıkarıldı.' };
}

/** Creates a collection, or renames one when `id` is given. */
export async function saveNotebookCollection(context, { id: collectionId, name }) {
  const ownerId = ownerOf(context);
  await entitlements.require(context, KEY);
  const clean = privateText(text(name, 'Koleksiyon adı', 1, 60).replace(/\s+/gu, ' '), 'Bu ad çok ağır bir ifade içerdiği için kaydedilmedi.'), key = lower(clean);
  await NotebookCollection.init();
  try {
    if (collectionId) {
      const renamed = await NotebookCollection.findOneAndUpdate({ _id: id(collectionId), ownerId }, { $set: { name: clean, key } }, { returnDocument: 'after' }).lean();
      if (!renamed) throw fail('Koleksiyon bulunamadı.', 'NOT_FOUND');
      return { ...renamed, count: await NotebookEntry.countDocuments({ ownerId, collectionIds: renamed._id, removed: false }) };
    }
    if (await NotebookCollection.countDocuments({ ownerId }) >= MOST_COLLECTIONS) throw fail(`En fazla ${MOST_COLLECTIONS} koleksiyon açabilirsin.`);
    return { ...(await NotebookCollection.create({ ownerId, name: clean, key })).toObject(), count: 0 };
  } catch (error) { if (error.code === 11000) throw fail('Bu adda bir koleksiyonun zaten var.'); throw error; }
}

export async function deleteNotebookCollection(context, { id: collectionId }) {
  const ownerId = ownerOf(context), { deletedCount } = await NotebookCollection.deleteOne({ _id: id(collectionId), ownerId });
  if (!deletedCount) throw fail('Koleksiyon bulunamadı.', 'NOT_FOUND');
  await NotebookEntry.updateMany({ ownerId }, { $pull: { collectionIds: new mongoose.Types.ObjectId(collectionId) } });
  return { code: 200, message: 'Koleksiyon silindi. İçindeki satırlar defterinde duruyor.' };
}

/** A line its owner deleted leaves the notebook too, unless they wrote about it there. */
export const forgetSource = (ownerId, source, sourceId) => NotebookEntry.deleteOne({ ownerId, source, sourceId, note: '', 'collectionIds.0': { $exists: false } });

export const eraseNotebook = ownerId => Promise.all([NotebookEntry.deleteMany({ ownerId }), NotebookCollection.deleteMany({ ownerId })]);

/** Everything the export writes, book by book. Open after the package ends as well. */
export async function notebookForExport(context, choice = {}) {
  const ownerId = ownerOf(context), collection = choice.collectionId && await NotebookCollection.findOne({ _id: id(choice.collectionId, 'collectionId'), ownerId }).lean();
  if (choice.collectionId && !collection) throw fail('Koleksiyon bulunamadı.', 'NOT_FOUND');
  if (await mayWrite(context)) await collect(ownerId);
  const [entries, owner] = await Promise.all([NotebookEntry.find(filterOf(ownerId, choice)).sort({ bookTitle: 1, collectedAt: 1, _id: 1 }).limit(MOST_ENTRIES).lean(), User.findById(ownerId).select('fullName username').lean()]);
  if (!entries.length) throw fail('Dışa aktarılacak satır yok.', 'NOT_FOUND');
  const books = [];
  for (const entry of entries) {
    if (!books.length || String(books.at(-1).bookId) !== String(entry.bookId)) {
      const known = books.find(book => String(book.bookId) === String(entry.bookId));
      if (known) { known.entries.push(entry); continue; }
      books.push({ bookId: entry.bookId, title: entry.bookTitle || 'Adsız kitap', author: entry.authorName, entries: [] });
    }
    books.at(-1).entries.push(entry);
  }
  return { title: collection ? collection.name : 'Okur defterim', owner: owner?.fullName || owner?.username || '', books };
}
