import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import Quote from '../models/quote.js';
import User from '../models/user.js';
import Session from '../models/session.js';
import Genre from '../models/genre.js';
import { canViewProfile } from '../utils/profileAccess.js';
import { bookPath, chapterPath, profilePath, sessionPath } from './publicUrlService.js';
import { sessionCover, DEFAULT_SESSION_COVER } from '../utils/sessionCover.js';
import { publicQuoteFilter } from '../utils/quoteAccess.js';
import { downloadImage } from '../utils/remoteImage.js';

export const SHARE_TYPES = ['BOOK', 'CHAPTER', 'QUOTE', 'PROFILE', 'SESSION'];
const publicStatuses = ['WRITING', 'COMPLETED', 'FUNDING', 'FUNDED', 'PUBLISHED'];
const unavailable = () => new GraphQLError('Bu içerik herkese açık paylaşım için uygun değil veya artık mevcut değil.', { extensions: { code: 'NOT_FOUND' } });
const activeUser = id => User.findOne({ _id: id, isDeleted: false, isActive: { $ne: false } });
export const plainSummary = (text, limit = 240) => {
  const value = String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const chars = Array.from(value);
  return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : value;
};

// Covers on this host are shown on the site but send no CORS header, so a
// browser cannot draw them into a share image. Only this host is relayed.
const RELAYED_COVER_HOST = 'img.kitapyurdu.com';
function relayedCover(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  return url.protocol === 'https:' && url.hostname === RELAYED_COVER_HOST && !url.port && !url.username && !url.password ? url : null;
}
const coverFor = book => relayedCover(book.imageUrl) ? `/share/cover/${book.id}` : book.imageUrl || '';

export async function getRelayedCover(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw unavailable();
  const url = relayedCover((await publicBook(id)).imageUrl);
  if (!url) throw unavailable();
  return downloadImage(url);
}

async function authorName(book) {
  if (book.kind === 'PRINTED') return book.printedAuthor || '';
  return (await activeUser(book.authorId))?.fullName || '';
}

async function bookCard(book) {
  const base = { heading: book.title, byline: await authorName(book), imageUrl: coverFor(book), pictureUrl: book.imageUrl || '' };
  if (book.kind === 'PRINTED') return { ...base, scene: 'basili', detail: [book.publisher, book.publicationYear].filter(Boolean).join(', ') };
  const genreId = book.genreIds?.[0] || book.genreId;
  const genre = genreId && await Genre.findById(genreId).select('name').lean().exec();
  const completed = (book.writingStatus || book.status) !== 'WRITING';
  return { ...base, scene: 'kitap', detail: [genre?.name, completed ? 'Tamamlandı' : 'Yazılıyor'].filter(Boolean).join(' · ') };
}

// The manuscript itself never leaves the reader, so only the title is given.
async function chapterCard(chapter, book) {
  const order = await Chapter.countDocuments({ bookId: book._id, isDeleted: false, $or: [
    { createdAt: { $lt: chapter.createdAt } }, { createdAt: chapter.createdAt, _id: { $lte: chapter._id } },
  ] });
  return { scene: 'bolum', heading: chapter.title, detail: `${order}. bölüm`, text: book.title, byline: await authorName(book) };
}

async function quoteCard(quote) {
  const book = await publicBook(quote.bookId._id);
  const base = { heading: book.title, byline: await authorName(book) };
  if (quote.isSpoiler) return { ...base, scene: 'spoiler' };
  return { ...base, scene: 'alinti', text: plainSummary(quote.text, 1000), username: quote.userId?.username || '',
    detail: quote.chapterTitle || (quote.pageNumber ? `s. ${quote.pageNumber}` : '') };
}

async function publicBook(id) {
  const book = await Book.findOne({ _id: id, isDeleted: false, status: { $in: publicStatuses } });
  if (!book) throw unavailable();
  if (book.kind === 'PRINTED') {
    if (book.publicationStatus !== 'APPROVED') throw unavailable();
  } else if (!book.authorId || !await activeUser(book.authorId)) throw unavailable();
  return book;
}

export async function getPublicQuote(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw unavailable();
  let quote = await Quote.findOne({ _id: id, isDeleted: false, ...publicQuoteFilter() });
  if (quote?.isRepost) quote = await Quote.findOne({ _id: quote.originalQuoteId, isDeleted: false, ...publicQuoteFilter() });
  if (!quote || (quote.chapterId && await Chapter.exists({ _id: quote.chapterId, isHidden: true }))) throw unavailable();
  const owner = await activeUser(quote.userId);
  if (!owner || !canViewProfile(owner, null)) throw unavailable();
  await publicBook(quote.bookId);
  return Quote.findById(quote._id)
    .populate('userId', 'username fullName profilePicture')
    .populate('bookId', 'title imageUrl kind authorId publicationStatus').exec();
}

// Only known deployment origins are accepted; share links cannot be used as
// arbitrary redirects. The origin parameter preserves local development URLs.
export function shareWebOrigin(candidate) {
  const configured = new URL(process.env.CLIENT_URL || 'http://localhost:3000').origin;
  const former = new Set((process.env.CORS_ALLOWED_ORIGINS || '').split(',').filter(Boolean).map(value => new URL(value.trim()).origin));
  const allowed = new Set([configured, ...former]);
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000'); allowed.add('http://127.0.0.1:3000');
    for (const value of (process.env.SHARE_ALLOWED_WEB_ORIGINS || '').split(',').filter(Boolean)) allowed.add(new URL(value.trim()).origin);
  }
  const origin = candidate || configured;
  let url;
  try { url = new URL(origin); } catch { throw unavailable(); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash || !allowed.has(url.origin)) throw unavailable();
  // Links shared from an earlier website address lead to the current one.
  return former.has(url.origin) ? configured : url.origin;
}

export async function getSocialShare(type, id) {
  if (!SHARE_TYPES.includes(type)) throw unavailable();
  const model = { BOOK: Book, CHAPTER: Chapter, PROFILE: User, SESSION: Session }[type];
  if (model) {
    const record = await model.findOne(type === 'PROFILE' ? { username: id } : { urlSlug: id }).select('_id').lean().exec();
    if (record) id = String(record._id);
    else if (!mongoose.isObjectIdOrHexString(id)) throw unavailable();
  }
  if (!mongoose.isObjectIdOrHexString(id)) throw unavailable();
  // `card` holds what is drawn on the image. `imageUrl` is the address for browsers,
  // `pictureUrl` the original one for this server; the latter is not in the API.
  let title, description, path, imagePath, card;
  if (type === 'BOOK') {
    const book = await publicBook(id);
    title = book.title;
    description = plainSummary(book.description) || `${book.title} kitabını Betik'te keşfet.`;
    path = await bookPath(book);
    card = () => bookCard(book);
  } else if (type === 'CHAPTER') {
    const chapter = await Chapter.findOne({ _id: id, isDeleted: false });
    if (!chapter || chapter.isHidden) throw unavailable();
    const book = await publicBook(chapter.bookId);
    title = `${chapter.title} — ${book.title}`;
    description = `${book.title} kitabının “${chapter.title}” bölümünü Betik'te oku.`;
    path = await chapterPath(chapter);
    card = () => chapterCard(chapter, book);
  } else if (type === 'QUOTE') {
    const quote = await getPublicQuote(id);
    title = `${quote.bookId.title} kitabından bir alıntı`;
    description = quote.isSpoiler ? 'Bu alıntı spoiler içeriyor. Görmek için Betik’te açın.' : plainSummary(quote.text, 1000);
    path = `/quotes/${quote.id}`;
    card = () => quoteCard(quote);
    id = quote.id;
  } else if (type === 'PROFILE') {
    const profile = await activeUser(id);
    if (!profile) throw unavailable();
    const publicProfile = canViewProfile(profile, null);
    title = publicProfile ? `${profile.fullName || profile.username} — Betik` : 'Betik profil bağlantısı';
    description = publicProfile ? plainSummary(profile.bio) || 'Yazarın kitaplarını ve paylaşımlarını Betik’te keşfet.' : 'Bu profilin paylaşımları, sahibinin gizlilik tercihlerine göre görüntülenir.';
    path = profilePath(profile);
    card = () => publicProfile
      ? { scene: 'profil', heading: profile.fullName || profile.username, username: profile.username, text: plainSummary(profile.bio, 160), imageUrl: profile.profilePicture || '', pictureUrl: profile.profilePicture || '' }
      : { scene: 'gizli-profil', heading: 'Betik profili' };
  } else {
    const session = await Session.findOne({ _id: id, isDeleted: false, isActive: true, type: 'OPEN' });
    const host = session && await activeUser(session.createdBy);
    if (!host) throw unavailable();
    title = session.title;
    description = plainSummary(session.description) || 'Betik’teki bu odaya katıl ve düşüncelerini paylaş.';
    path = await sessionPath(session);
    card = () => ({ scene: 'oda', heading: session.title, text: plainSummary(session.description, 140), byline: host.fullName || host.username, detail: (session.tags || []).slice(0, 3).map(tag => `#${String(tag).replace(/^#/, '')}`).join(' ') });
    imagePath = sessionCover(session) || DEFAULT_SESSION_COVER;
  }
  const shareKey = decodeURIComponent(path.split('/').pop());
  return { type, id: String(id), shareKey, title: plainSummary(title, 180), description, path, imagePath: imagePath || `/social-share/${type.toLowerCase()}.jpg`, webOrigin: shareWebOrigin(), card };
}
