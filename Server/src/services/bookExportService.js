// Print-ready PDF and EPUB files of an author's own book. Asking queues the work; one file is made at a time.
import { createHash } from 'node:crypto';
import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import Book from '../models/book.js';
import BookExport from '../models/bookExport.js';
import Chapter from '../models/chapter.js';
import User from '../models/user.js';
import { consumeRate } from '../security/rateLimit.js';
import { chapterWordCount } from '../utils/chapterLength.js';
import { bookDocument } from './bookExport/document.js';
import { renderEpub } from './bookExport/epub.js';
import { renderPdf } from './bookExport/pdf.js';
import * as entitlements from './entitlementService.js';

// Part of the hash: raise it when the files look different, so that nobody gets yesterday's layout.
const LAYOUT = 1;
const KEEP_MS = 7 * entitlements.DAY_MS, LEASE_MS = 10 * 60000, MOST_ATTEMPTS = 3;
const MOST_CHARACTERS = 6e6, MOST_BYTES = 15 * 1024 * 1024, A_DAY = 20;
const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

async function ownBook(user, bookId) {
  if (!user) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  const book = mongoose.isObjectIdOrHexString(bookId) && await Book.findOne({ _id: bookId, isDeleted: false, kind: { $ne: 'PRINTED' } }).select('title authorId').lean();
  if (!book) throw fail('Kitap bulunamadı.', 'NOT_FOUND');
  if (user.role !== 'ADMIN' && String(book.authorId) !== String(user._id || user.id)) throw fail('Kitabı yalnızca yazarı dışa aktarabilir.', 'FORBIDDEN');
  return book;
}

/** What goes into a file, and the hash that tells whether an earlier file still says the same. */
async function sourceOf(book, includeHidden) {
  const [author, chapters] = await Promise.all([User.findById(book.authorId).select('fullName username').lean(),
    Chapter.find({ bookId: book._id, isDeleted: false, ...(includeHidden ? {} : { isHidden: { $ne: true } }) }).select('title content').sort({ createdAt: 1, _id: 1 }).lean()]);
  const source = { title: book.title, author: author?.fullName || author?.username || '', chapters: chapters.map(({ title, content }) => ({ title: title || '', content: content || '' })) };
  return { ...source, contentHash: createHash('sha256').update(JSON.stringify([LAYOUT, source])).digest('hex') };
}

export async function requestBookExport(context, { bookId, format, includeHidden = false }) {
  const book = await ownBook(context.user, bookId);
  await entitlements.require(context, 'AUTHOR_PRINT_EXPORT');
  const { chapters, contentHash } = await sourceOf(book, includeHidden);
  if (!chapters.some(chapter => chapterWordCount(chapter.content))) throw fail('Dışa aktarılacak metin yok. Gizli bölümler yalnızca istersen eklenir.');
  if (chapters.reduce((sum, chapter) => sum + chapter.content.length, 0) > MOST_CHARACTERS) throw fail('Bu kitap tek dosyada dışa aktarılamayacak kadar uzun.');
  await BookExport.init();
  const key = { bookId: book._id, format, contentHash }, live = { expiresAt: { $gt: new Date() } };
  const earlier = await BookExport.findOne({ ...key, ...live, state: { $ne: 'FAILED' } });
  if (earlier) return earlier;
  await consumeRate('book-export', String(context.user._id || context.user.id), A_DAY, entitlements.DAY_MS);
  const queued = { authorId: book.authorId, includeHidden, state: 'QUEUED', attempts: 0, omittedPictures: 0, missingCharacters: [], expiresAt: new Date(Date.now() + KEEP_MS), createdAt: new Date() };
  try {
    return await BookExport.findOneAndUpdate({ ...key, $or: [{ state: 'FAILED' }, { expiresAt: { $lte: new Date() } }] },
      { $set: queued, $unset: { failure: 1, file: 1, sizeBytes: 1, pages: 1, leaseUntil: 1 } }, { upsert: true, returnDocument: 'after', timestamps: false });
  } catch (error) {
    // Two requests at once: both get the one that was stored.
    if (error.code !== 11000) throw error;
    return BookExport.findOne(key);
  }
}

/** The files of a book, newest first. Looking is free; making and downloading them needs the package. */
export async function bookExports({ user }, { bookId }) {
  const book = await ownBook(user, bookId);
  return BookExport.find({ bookId: book._id, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1, _id: -1 }).limit(10).lean();
}

/** The file itself, for the download address. */
export async function exportFile(context, id) {
  const record = mongoose.isObjectIdOrHexString(id) && await BookExport.findOne({ _id: id, state: 'READY', expiresAt: { $gt: new Date() } }).select('+file').lean();
  const book = record && await ownBook(context.user, record.bookId).catch(error => { if (['FORBIDDEN', 'NOT_FOUND'].includes(error.extensions?.code)) return null; throw error; });
  if (!book) throw fail(context.user ? 'Dosya bulunamadı. Dosyalar yedi gün saklanır.' : 'Giriş yapmalısınız.', context.user ? 'NOT_FOUND' : 'UNAUTHENTICATED');
  await entitlements.require(context, 'AUTHOR_PRINT_EXPORT');
  return { title: book.title, format: record.format, file: Buffer.from(record.file.buffer) };
}

async function make(record) {
  const book = await Book.findOne({ _id: record.bookId, isDeleted: false }).select('title authorId').lean();
  const source = book && await sourceOf(book, record.includeHidden);
  if (source?.contentHash !== record.contentHash) return { state: 'FAILED', failure: 'CHANGED' };
  const document = await bookDocument(source);
  const { file, pages, missing = [] } = record.format === 'PDF' ? await renderPdf(document) : { file: renderEpub(document, { id: record.contentHash }) };
  if (file.length > MOST_BYTES) return { state: 'FAILED', failure: 'TOO_LARGE' };
  return { state: 'READY', file, pages, sizeBytes: file.length, omittedPictures: document.omittedPictures, missingCharacters: missing.slice(0, 20), expiresAt: new Date(Date.now() + KEEP_MS) };
}

async function work() {
  for (;;) {
    const now = new Date(), abandoned = { state: 'RUNNING', leaseUntil: { $lte: now } };
    // A file that stops the server every time it is made must not be tried for ever.
    await BookExport.updateMany({ ...abandoned, attempts: { $gte: MOST_ATTEMPTS } }, { $set: { state: 'FAILED', failure: 'ERROR' } });
    const record = await BookExport.findOneAndUpdate({ $or: [{ state: 'QUEUED' }, abandoned] },
      { $set: { state: 'RUNNING', leaseUntil: new Date(now.getTime() + LEASE_MS) }, $inc: { attempts: 1 } }, { sort: { createdAt: 1 }, returnDocument: 'after' });
    if (!record) return;
    let result;
    try { result = await make(record); }
    catch (error) {
      console.error('Book export failed:', String(record._id), error.name);
      result = record.attempts < MOST_ATTEMPTS ? { state: 'QUEUED' } : { state: 'FAILED', failure: 'ERROR' };
    }
    await BookExport.updateOne({ _id: record._id, state: 'RUNNING', attempts: record.attempts }, { $set: result });
  }
}

let running = null, again = false;
/** Makes everything that waits. Calling it while it runs makes it look once more before it stops. */
export function runQueuedExports() {
  if (running) { again = true; return running; }
  running = (async () => { do { again = false; await work(); } while (again); })().finally(() => { running = null; });
  return running;
}
