// An author asks a partner publisher for talks. Betik only introduces the two sides: it is no party to a contract and moves no money.
import Book from '../models/book.js';
import Genre from '../models/genre.js';
import OfferRequest from '../models/offerRequest.js';
import Publisher from '../models/publisher.js';
import User from '../models/user.js';
import { DOSSIER_CONSENT } from '../config/legalVersions.js';
import { FINAL_STATUSES, MIN_READERS_FOR_RATE, REQUEST_STATUSES, REQUEST_STEPS, SAMPLE_CHAPTERS } from '../config/publishing.js';
import { requireAdmin } from '../utils/adminAccess.js';
import { chapterBlocks } from '../utils/chapterParagraphs.js';
import { chapterWordCount } from '../utils/chapterLength.js';
import { actor, fail, id, page as pageNumber, text } from '../utils/serviceGuards.js';
import { requireAdult } from './birthDateService.js';
import * as entitlements from './entitlementService.js';
import { notifyUser } from './notificationService.js';
import { defineThread, partyOf, screenOfferText } from './offerThreadService.js';
import OfferMessage from '../models/offerMessage.js';
import { blockersOf, openPublisher, ownBook, priceFor, specsFrom, visibleChapters } from './printEstimateService.js';
import { dealView } from './successFeeService.js';
import { interestCount } from './printInterestService.js';
import { notifyMembers, publisherCard, requireMembership, requireOffersOpen } from './publisherOrgService.js';
import { readerTotals } from './readingShelfService.js';

const PAGE_SIZE = 20;
const DAY = 86400000;

// ── Sending ─────────────────────────────────────────────────────────

/** Totals that may leave Betik: a rate from very few readers would describe single people. */
export async function publicReaderTotals(book) {
  const { total, finished } = await readerTotals(book._id, book.authorId);
  return { readerCount: total, completionRate: total < MIN_READERS_FOR_RATE ? null : Math.round(finished / total * 100) };
}
export const authorNameOf = user => user?.fullName || user?.username || '';

/** The copy that goes to the publisher. Every field is listed here; nothing is spread from a stored record. */
async function dossierOf(book, author, chapterIds, now) {
  const chapters = await visibleChapters(book);
  const chosen = chapterIds.map(chapterId => chapters.find(chapter => String(chapter._id) === String(chapterId)));
  if (chosen.some(chapter => !chapter)) throw fail('Seçilen bölümlerden biri artık yayında değil. Sayfayı yenileyip yeniden seç.', 'CONFLICT');
  const [totals, count, genres] = await Promise.all([publicReaderTotals(book), interestCount(book._id), Genre.find({ _id: { $in: book.genreIds || [] } }).select('name').lean().exec()]);
  return {
    title: book.title, authorName: authorNameOf(author), summary: book.description || '', genres: genres.map(genre => genre.name),
    wordCount: chapters.reduce((sum, chapter) => sum + chapterWordCount(chapter.content), 0), chapterCount: chapters.length,
    sampleChapters: chosen.map(chapter => ({ title: chapter.title || '', text: chapterBlocks(chapter.content).map(block => block.text).filter(Boolean).join('\n\n') })),
    readerCount: totals.readerCount, completionRate: totals.completionRate, interestCount: count, takenAt: now,
  };
}

export async function sendOfferRequest(context, { bookId, publisherId, specs, priceTableVersion, sampleChapterIds, message, consent }, { now = new Date() } = {}) {
  requireOffersOpen();
  const { user, book } = await ownBook(context, bookId);
  await entitlements.require(context, 'AUTHOR_PUBLISHER_REQUESTS');
  requireAdult(user, 'Yayınevine talep göndermek için 18 yaşını doldurmuş olmalısın.', now);
  // The consent names its publisher, so agreeing for one can never be used for another.
  if (String(consent.publisherId) !== String(publisherId) || consent.version !== DOSSIER_CONSENT.version) throw fail('Kitap dosyanın bu yayınevine aktarılması için ayrıca onay vermelisin.', 'CONSENT_REQUIRED');
  const publisher = await openPublisher(publisherId);
  const blockers = await blockersOf(book);
  if (blockers.includes('NOT_COMPLETED')) throw fail('Talep göndermek için kitap yayımlanmış ve tamamlanmış olmalı.', 'BOOK_NOT_READY');
  if (blockers.includes('RIGHTS_ISSUE')) throw fail('Kitapla ilgili sonuçlanmamış bir telif şikâyeti ya da kaldırma kararı var. Sonuçlanmadan talep gönderemezsin.', 'BOOK_NOT_READY');
  if (await interestCount(book._id) < publisher.interestThreshold) throw fail(`Bu yayınevi en az ${publisher.interestThreshold} "Basılmasını istiyorum" istiyor.`, 'BELOW_THRESHOLD');
  const chapterIds = [...new Set(sampleChapterIds.map(value => String(id(value))))];
  if (!chapterIds.length || chapterIds.length > SAMPLE_CHAPTERS) throw fail(`1–${SAMPLE_CHAPTERS} örnek bölüm seç.`);
  const price = await priceFor(publisher, specs, { now });
  if (price.priceTableVersion !== priceTableVersion) throw fail('Yayınevi fiyat tablosunu yeniledi. Hesabı yeniden yap.', 'CONFLICT');
  const note = message?.trim() ? text(message, 'Mesaj', 1, 4000) : '';
  screenOfferText({ note }, { contactAllowed: false });
  await OfferRequest.init();
  let request;
  try {
    request = await OfferRequest.create({
      bookId: book._id, authorId: user._id, publisherId: publisher._id, specs: specsFrom(specs), estimateSnapshot: price,
      dossierSnapshot: await dossierOf(book, user, chapterIds, now), consent: { version: consent.version, at: now }, statusHistory: [{ status: 'SENT', at: now, by: 'AUTHOR' }],
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    throw fail('Bu kitap için bu yayınevinde zaten açık bir talebin var.', 'CONFLICT');
  }
  if (note) await OfferMessage.create({ parentType: 'REQUEST', parentId: request._id, side: 'AUTHOR', senderId: user._id, text: note });
  await notifyMembers(publisher, { type: 'OFFER_REQUEST', icon: '📨', title: 'Yeni görüşme talebi', message: `${authorNameOf(user)}, "${book.title}" için görüşmek istiyor.`, meta: { requestId: request.id } }, user._id);
  return authorView(request, publisher);
}

// ── Steps ───────────────────────────────────────────────────────────

/** Moves a request on. The current status is part of the write, so of two simultaneous steps only a legal one wins. */
async function move(request, status, by, extra = {}, now = new Date()) {
  const final = FINAL_STATUSES.includes(status);
  const moved = await OfferRequest.findOneAndUpdate({ _id: request._id, open: true, status: { $in: REQUEST_STEPS[status] } },
    { $set: { ...extra, status, ...(final && { open: false, closedAt: now }) }, $push: { statusHistory: { status, at: now, by } } }, { returnDocument: 'after' }).exec();
  if (!moved) throw fail('Talebin durumu bu işleme uygun değil. Sayfayı yenile.', 'CONFLICT');
  return moved;
}
const tellAuthor = (request, publisher, title, message, actorId) => notifyUser(request.authorId, 'offerUpdate', { type: 'OFFER_UPDATE', icon: '📨', title, message, meta: { requestId: request.id, bookId: String(request.bookId), publisher: publisher.name } }, actorId);
const only = (party, side) => { if (party.side !== side) throw fail('Bu işlemi yapamazsın.', 'FORBIDDEN'); return party; };

defineThread('REQUEST', {
  Model: OfferRequest,
  async share({ record, user }, contactShare) {
    const moved = await move(record, 'CONTACT_SHARED', 'AUTHOR', { contactShare });
    const publisher = await Publisher.findById(record.publisherId).exec();
    await notifyMembers(publisher, { type: 'OFFER_REQUEST', icon: '🤝', title: 'Yazar iletişim bilgisini paylaştı', message: `"${moved.dossierSnapshot.title}" için artık doğrudan görüşebilirsiniz.`, meta: { requestId: moved.id } }, user._id);
  },
  canWrite: record => record.open ? null : 'Bu görüşme kapandı, artık mesaj gönderilemez.',
  async sent({ record, side, publisher, user }) {
    if (side === 'AUTHOR') {
      const organisation = await Publisher.findById(record.publisherId).exec();
      return notifyMembers(organisation, { type: 'OFFER_REQUEST', icon: '💬', title: 'Talebe yeni mesaj', message: `"${record.dossierSnapshot.title}" için yeni bir mesaj var.`, meta: { requestId: record.id } }, user._id);
    }
    if (REQUEST_STEPS.REPLIED.includes(record.status)) await move(record, 'REPLIED', 'PUBLISHER').catch(error => { if (error.extensions?.code !== 'CONFLICT') throw error; });
    return tellAuthor(record, publisher, `${publisher.name} yanıt verdi`, `"${record.dossierSnapshot.title}" talebine yeni bir mesaj geldi.`, user._id);
  },
});

export async function declineOfferRequest(context, { id: requestId, message }) {
  const { record, publisher, user } = only(await partyOf(context, 'REQUEST', requestId), 'PUBLISHER');
  const note = message?.trim() ? text(message, 'Mesaj', 1, 4000) : '';
  screenOfferText({ note });
  const moved = await move(record, 'DECLINED', 'PUBLISHER');
  if (note) await OfferMessage.create({ parentType: 'REQUEST', parentId: record._id, side: 'PUBLISHER', senderId: user._id, text: note });
  await tellAuthor(moved, publisher, `${publisher.name} talebini kabul etmedi`, `"${moved.dossierSnapshot.title}" için bu kez görüşme açılmadı.`, user._id);
  return publisherView(moved);
}

export async function closeOfferRequest(context, { id: requestId }) {
  const { record, side, user, publisher } = await partyOf(context, 'REQUEST', requestId);
  const moved = await move(record, 'CLOSED', side);
  const organisation = publisher || await Publisher.findById(record.publisherId).exec();
  if (side === 'AUTHOR') await notifyMembers(organisation, { type: 'OFFER_REQUEST', icon: '📨', title: 'Görüşme kapandı', message: `Yazar "${moved.dossierSnapshot.title}" görüşmesini kapattı.`, meta: { requestId: moved.id } }, user._id);
  else await tellAuthor(moved, organisation, `${organisation.name} görüşmeyi kapattı`, `"${moved.dossierSnapshot.title}" görüşmesi kapandı.`, user._id);
  return moved.id;
}

// ── What each side sees ─────────────────────────────────────────────

const history = request => request.statusHistory.map(({ status, at, by }) => ({ status, at, by }));
const estimateView = request => request.estimateSnapshot && { priceTableVersion: request.estimateSnapshot.priceTableVersion, priceTableDate: request.estimateSnapshot.priceTableDate, validUntil: request.estimateSnapshot.validUntil,
  unitMinor: request.estimateSnapshot.unitMinor, totalMinor: request.estimateSnapshot.totalMinor };
const dossierView = dossier => dossier && { title: dossier.title, authorName: dossier.authorName, summary: dossier.summary, genres: [...dossier.genres], wordCount: dossier.wordCount, chapterCount: dossier.chapterCount,
  sampleChapters: dossier.sampleChapters.map(({ title, text: content }) => ({ title, text: content })), readerCount: dossier.readerCount, completionRate: dossier.completionRate ?? null, interestCount: dossier.interestCount, takenAt: dossier.takenAt };
const contactView = share => share && { email: share.email, phone: share.phone, at: share.at };
const respondBy = (request, publisher) => ['SENT', 'VIEWED'].includes(request.status) ? new Date(request.createdAt.getTime() + publisher.responseDays * DAY) : null;
const common = request => ({ id: request.id, status: request.status, open: request.open, createdAt: request.createdAt, updatedAt: request.updatedAt, bookTitle: request.dossierSnapshot?.title || null,
  specs: request.specs && specsFrom(request.specs), estimate: estimateView(request), dossier: dossierView(request.dossierSnapshot), contact: contactView(request.contactShare), deal: dealView(request.deal), statusHistory: history(request) });

const authorView = (request, publisher) => ({ ...common(request), bookId: String(request.bookId), publisher: publisherCard(publisher), respondBy: respondBy(request, publisher), consentVersion: request.consent?.version, consentAt: request.consent?.at });
/** No book id, no account id, no e-mail: only the dossier the author agreed to, and the contact details the author chose to share. */
const publisherView = (request, publisher = null) => ({ ...common(request), respondBy: publisher && respondBy(request, publisher) });

export async function myOfferRequests(context, { bookId, page = 1 } = {}) {
  requireOffersOpen(); pageNumber(page);
  const user = await actor(context), filter = { authorId: user._id, ...(bookId && { bookId: id(bookId) }) };
  const [items, total] = await Promise.all([OfferRequest.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).exec(), OfferRequest.countDocuments(filter).exec()]);
  const publishers = new Map((await Publisher.find({ _id: { $in: items.map(item => item.publisherId) } }).exec()).map(item => [item.id, item]));
  return { items: items.map(item => authorView(item, publishers.get(String(item.publisherId)))), total, page, totalPages: Math.ceil(total / PAGE_SIZE) };
}
export async function myOfferRequest(context, { id: requestId }) {
  const { record } = only(await partyOf(context, 'REQUEST', requestId), 'AUTHOR');
  return authorView(record, await Publisher.findById(record.publisherId).exec());
}

const statusFilter = status => { if (status && !REQUEST_STATUSES.includes(status)) throw fail('Geçerli bir durum seç.'); return status ? { status } : {}; };
export async function publisherRequests(context, { status, page = 1 } = {}) {
  requireOffersOpen(); pageNumber(page);
  const { publisher } = await requireMembership(context), filter = { publisherId: publisher._id, ...statusFilter(status) };
  const [items, total] = await Promise.all([OfferRequest.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).exec(), OfferRequest.countDocuments(filter).exec()]);
  return { items: items.map(item => publisherView(item, publisher)), total, page, totalPages: Math.ceil(total / PAGE_SIZE) };
}
/** Opening a request for the first time marks it as seen. */
export async function publisherRequest(context, { id: requestId }) {
  const { record, publisher } = only(await partyOf(context, 'REQUEST', requestId), 'PUBLISHER');
  const seen = record.status === 'SENT' && record.open ? await move(record, 'VIEWED', 'PUBLISHER').catch(() => OfferRequest.findById(record._id).exec()) : record;
  return publisherView(seen, publisher);
}

/** For administrators: who talks to whom and how far they are. Not the dossier, the messages or the contact details. */
export async function adminOfferRequests(context, { status, page = 1 } = {}) {
  await requireAdmin(context); pageNumber(page);
  const filter = statusFilter(status);
  const [items, total] = await Promise.all([OfferRequest.find(filter).select('-dossierSnapshot -contactShare').sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean().exec(), OfferRequest.countDocuments(filter).exec()]);
  const named = async (Model, key, field) => new Map((await Model.find({ _id: { $in: items.map(item => item[key]).filter(Boolean) } }).select(field).lean().exec()).map(item => [String(item._id), item]));
  const [books, publishers, authors] = await Promise.all([named(Book, 'bookId', 'title'), named(Publisher, 'publisherId', 'name'), named(User, 'authorId', 'username')]);
  return { items: items.map(item => ({ id: String(item._id), status: item.status, createdAt: item.createdAt, updatedAt: item.updatedAt, bookTitle: books.get(String(item.bookId))?.title || null,
    publisherName: publishers.get(String(item.publisherId))?.name || '', authorUsername: authors.get(String(item.authorId))?.username || null })), total, page, totalPages: Math.ceil(total / PAGE_SIZE) };
}
