// A publisher invites the author of a finished book to talks. Accepting opens the talk and signs nothing.
import Book from '../models/book.js';
import Publisher from '../models/publisher.js';
import PublisherBlock from '../models/publisherBlock.js';
import PublisherOffer from '../models/publisherOffer.js';
import OfferMessage from '../models/offerMessage.js';
import User from '../models/user.js';
import transporter from '../config/smtp.js';
import { DEAL_TYPES, OFFER_LIMITS, OFFER_STATUSES, OFFER_STEPS } from '../config/publishing.js';
import { publisherOfferEmail } from '../emails/templates.js';
import { consumeRate } from '../security/rateLimit.js';
import { requireAdmin } from '../utils/adminAccess.js';
import { actor, fail, id, int, page as pageNumber, text } from '../utils/serviceGuards.js';
import { notifyUser } from './notificationService.js';
import { contactFrom, defineThread, partyOf, screenOfferText } from './offerThreadService.js';
import { dealView } from './successFeeService.js';
import { blockersOf } from './printEstimateService.js';
import { wantsOffers } from './publisherDiscoveryService.js';
import { isOpenToAuthors, notifyMembers, publisherCard, requireMembership, requireOffersOpen } from './publisherOrgService.js';

const PAGE_SIZE = 20, DAY = 86400000;

/** The status as it is at this moment: an offer whose date has passed is over even before the hourly job has written it. */
const statusNow = (offer, now = new Date()) => OFFER_STEPS.EXPIRED.includes(offer.status) && offer.validUntil <= now ? 'EXPIRED' : offer.status;

/** Conditional write: when two people act at once, or the date has passed, only one legal step wins. */
async function move(offer, status, by, extra = {}, now = new Date()) {
  const stays = ['VIEWED', 'ACCEPTED_FOR_TALKS'].includes(status);
  const moved = await PublisherOffer.findOneAndUpdate({ _id: offer._id, open: true, status: { $in: OFFER_STEPS[status] }, validUntil: status === 'EXPIRED' ? { $lte: now } : { $gt: now } },
    { $set: { ...extra, status, ...(!stays && { open: false, closedAt: now }) }, $push: { statusHistory: { status, at: now, by } } }, { returnDocument: 'after' }).exec();
  if (!moved) throw fail('Teklifin durumu bu işleme uygun değil ya da süresi doldu. Sayfayı yenile.', 'CONFLICT');
  return moved;
}

function termsFrom(terms) {
  const { royaltyPercent } = terms, notes = terms.notes?.trim() ? text(terms.notes, 'Notlar', 1, 2000) : '';
  if (!Number.isFinite(royaltyPercent) || royaltyPercent < 0 || royaltyPercent > 100 || Math.round(royaltyPercent * 10) !== royaltyPercent * 10) throw fail('Telif oranı 0–100 arası, en çok bir ondalıklı olmalı.');
  screenOfferText({ notes });
  return { royaltyPercent, advance: terms.advance, printRun: int(terms.printRun, 'Tahmini baskı adedi', ...OFFER_LIMITS.printRun), rightsYears: int(terms.rightsYears, 'Hak süresi (yıl)', ...OFFER_LIMITS.rightsYears), ebookRights: terms.ebookRights, notes };
}

async function mailAuthor(offer, publisher) {
  const author = await User.findOne({ _id: offer.authorId, isDeleted: false, isActive: { $ne: false } }).select('email notificationSettings').lean();
  if (!author || author.notificationSettings?.emailOffers === false) return;
  try {
    await transporter.sendMail({ from: { name: 'Betik', address: process.env.EMAIL_USER }, to: author.email,
      ...publisherOfferEmail({ publisher: publisher.name, bookTitle: offer.bookTitle, validUntil: offer.validUntil, offerUrl: `${process.env.CLIENT_URL || 'http://localhost:3000'}/dashboard/${offer.bookId}?panel=publishing` }) });
  } catch { console.error('OFFER_EMAIL_FAILED'); } // The notice in the app has already been written.
}

export async function sendPublisherOffer(context, { bookId, dealType, terms, validDays }, { now = new Date() } = {}) {
  requireOffersOpen();
  const { user, publisher } = await requireMembership(context);
  if (!isOpenToAuthors(publisher)) throw fail('Teklif gönderebilmek için yayınevi kaydının tamamlanmış olması gerekiyor.', 'PUBLISHER_INCOMPLETE');
  if (!Object.hasOwn(DEAL_TYPES, dealType)) throw fail('Geçerli bir anlaşma türü seç.');
  int(validDays, 'Geçerlilik (gün)', ...OFFER_LIMITS.validDays);
  const checked = termsFrom(terms);
  const book = await Book.findOne({ _id: id(bookId), isDeleted: false }).exec();
  if (!book || (await blockersOf(book)).length) throw fail('Bu kitaba şu anda teklif gönderilemez.', 'NOT_FOUND');
  const author = await User.findOne({ _id: book.authorId, isDeleted: false, isActive: { $ne: false } }).exec();
  if (!wantsOffers(author, now) || await PublisherBlock.exists({ authorId: author._id, publisherId: publisher._id })) throw fail('Bu yazar şu anda teklif almıyor.', 'OFFERS_CLOSED');
  await consumeRate('publisher-offer', publisher.id, OFFER_LIMITS.perDay, DAY);
  await PublisherOffer.init();
  const same = { publisherId: publisher._id, bookId: book._id, open: true };
  const old = await PublisherOffer.findOne(same).exec();
  if (old && statusNow(old, now) === 'EXPIRED') await move(old, 'EXPIRED', 'SYSTEM', {}, now).catch(() => {});
  let offer;
  try {
    offer = await PublisherOffer.create({ publisherId: publisher._id, bookId: book._id, authorId: author._id, bookTitle: book.title, dealType, terms: checked,
      validUntil: new Date(now.getTime() + validDays * DAY), statusHistory: [{ status: 'SENT', at: now, by: 'PUBLISHER' }] });
  } catch (error) { if (error.code !== 11000) throw error; throw fail('Bu kitap için zaten açık bir teklifiniz var.', 'CONFLICT'); }
  await notifyUser(author._id, 'publishingOffer', { type: 'OFFER_UPDATE', icon: '📚', title: `${publisher.name} kitabınla ilgileniyor`,
    message: `"${book.title}" için bir görüşme teklifi geldi. Bağlayıcı değildir; kabul edersen yalnızca görüşme açılır.`, meta: { offerId: offer.id, bookId: book.id } }, user._id);
  await mailAuthor(offer, publisher);
  return publisherView(offer);
}

// ── The author's answers (free for everybody) ───────────────────────

const mine = async (context, offerId) => {
  const party = await partyOf(context, 'OFFER', offerId);
  if (party.side !== 'AUTHOR') throw fail('Bu işlemi yalnızca yazar yapabilir.', 'FORBIDDEN');
  return { ...party, publisher: await Publisher.findById(party.record.publisherId).exec() };
};
const tellPublisher = (offer, publisher, title, message, actorId) => notifyMembers(publisher, { type: 'OFFER_REQUEST', icon: '📚', title, message, meta: { offerId: offer.id } }, actorId);

/** Opening an offer for the first time marks it as seen. */
export async function openPublisherOffer(context, { id: offerId }) {
  const { record, publisher } = await mine(context, offerId);
  const seen = statusNow(record) === 'SENT' ? await move(record, 'VIEWED', 'AUTHOR').catch(() => PublisherOffer.findById(record._id).exec()) : record;
  return authorView(seen, publisher);
}
export async function respondToOffer(context, { id: offerId, accept, message, email, phone }, { now = new Date() } = {}) {
  const { record, publisher, user } = await mine(context, offerId);
  const note = message?.trim() ? text(message, 'Mesaj', 1, 4000) : '', share = accept && (email?.trim() || phone?.trim()) ? contactFrom({ email, phone }, now) : null;
  screenOfferText({ note }, { contactAllowed: Boolean(share) });
  const moved = await move(record, accept ? 'ACCEPTED_FOR_TALKS' : 'DECLINED', 'AUTHOR', share ? { contactShare: share } : {}, now);
  if (note) await OfferMessage.create({ parentType: 'OFFER', parentId: moved._id, side: 'AUTHOR', senderId: user._id, text: note });
  await tellPublisher(moved, publisher, accept ? 'Yazar görüşmeyi kabul etti' : 'Yazar teklifi kabul etmedi', `"${moved.bookTitle}" teklifinize yanıt geldi.`, user._id);
  return authorView(moved, publisher);
}
export async function blockPublisher(context, { publisherId, blocked }) {
  const user = await actor(context);
  if (!await Publisher.exists({ _id: id(publisherId) })) throw fail('Yayınevi bulunamadı.', 'NOT_FOUND');
  const key = { authorId: user._id, publisherId };
  if (blocked) await PublisherBlock.updateOne(key, { $setOnInsert: key }, { upsert: true }).catch(error => { if (error.code !== 11000) throw error; });
  else await PublisherBlock.deleteOne(key);
  return blocked;
}
export async function blockedPublishers(context) {
  const user = await actor(context), ids = await PublisherBlock.distinct('publisherId', { authorId: user._id });
  return (await Publisher.find({ _id: { $in: ids } }).sort({ name: 1 }).exec()).map(publisherCard);
}

// ── The publisher's steps ───────────────────────────────────────────

const theirs = async (context, offerId) => {
  const party = await partyOf(context, 'OFFER', offerId);
  if (party.side !== 'PUBLISHER') throw fail('Bu işlemi yalnızca yayınevi yapabilir.', 'FORBIDDEN');
  return party;
};
export async function withdrawOffer(context, { id: offerId }) {
  const { record, publisher, user } = await theirs(context, offerId);
  const moved = await move(record, 'WITHDRAWN', 'PUBLISHER');
  await notifyUser(moved.authorId, 'offerUpdate', { type: 'OFFER_UPDATE', icon: '📚', title: `${publisher.name} teklifini geri çekti`, message: `"${moved.bookTitle}" teklifi artık geçerli değil.`, meta: { offerId: moved.id, bookId: String(moved.bookId) } }, user._id);
  return publisherView(moved);
}

/** Ends a talk that an accepted offer opened. The status stays what it was. */
export async function closeOfferTalk(context, { id: offerId }) {
  const { record, side, user } = await partyOf(context, 'OFFER', offerId);
  const closed = await PublisherOffer.findOneAndUpdate({ _id: record._id, open: true, status: 'ACCEPTED_FOR_TALKS' }, { $set: { open: false, closedAt: new Date() } }, { returnDocument: 'after' }).exec();
  if (!closed) throw fail('Kapatılacak açık bir görüşme yok.', 'CONFLICT');
  const publisher = await Publisher.findById(record.publisherId).exec();
  if (side === 'AUTHOR') await tellPublisher(closed, publisher, 'Görüşme kapandı', `Yazar "${closed.bookTitle}" görüşmesini kapattı.`, user._id);
  else await notifyUser(closed.authorId, 'offerUpdate', { type: 'OFFER_UPDATE', icon: '📚', title: `${publisher.name} görüşmeyi kapattı`, message: `"${closed.bookTitle}" görüşmesi kapandı.`, meta: { offerId: closed.id, bookId: String(closed.bookId) } }, user._id);
  return closed.id;
}

defineThread('OFFER', {
  Model: PublisherOffer,
  canWrite: record => record.status !== 'ACCEPTED_FOR_TALKS' ? 'Yazışma, yazar teklifi kabul edince açılır.' : record.open ? null : 'Bu görüşme kapandı, artık mesaj gönderilemez.',
  async share({ record, user }, contactShare) {
    const updated = await PublisherOffer.findOneAndUpdate({ _id: record._id, open: true, status: 'ACCEPTED_FOR_TALKS' }, { $set: { contactShare } }, { returnDocument: 'after' }).exec();
    if (!updated) throw fail('İletişim bilgisi, teklifi kabul edince paylaşılabilir.', 'CONFLICT');
    await tellPublisher(updated, await Publisher.findById(updated.publisherId).exec(), 'Yazar iletişim bilgisini paylaştı', `"${updated.bookTitle}" için artık doğrudan görüşebilirsiniz.`, user._id);
  },
  async sent({ record, side, publisher, user }) {
    if (side === 'AUTHOR') return tellPublisher(record, await Publisher.findById(record.publisherId).exec(), 'Yeni mesaj', `"${record.bookTitle}" görüşmesinde yeni bir mesaj var.`, user._id);
    return notifyUser(record.authorId, 'offerUpdate', { type: 'OFFER_UPDATE', icon: '💬', title: `${publisher.name} mesaj gönderdi`, message: `"${record.bookTitle}" görüşmesinde yeni bir mesaj var.`, meta: { offerId: record.id, bookId: String(record.bookId) } }, user._id);
  },
});

/** Writes the end of offers whose date has passed. Late runs change nothing for people: every read and step compares the date itself. */
export async function expireOffers({ now = new Date() } = {}) {
  let expired = 0;
  for (const offer of await PublisherOffer.find({ open: true, status: { $in: OFFER_STEPS.EXPIRED }, validUntil: { $lte: now } }).limit(500).exec()) {
    if (await move(offer, 'EXPIRED', 'SYSTEM', {}, now).catch(() => null)) expired++;
  }
  return expired;
}

// ── What each side sees ─────────────────────────────────────────────

const common = offer => ({ id: offer.id, bookId: String(offer.bookId), bookTitle: offer.bookTitle || null, dealType: offer.dealType, validUntil: offer.validUntil, status: statusNow(offer), open: offer.open && statusNow(offer) !== 'EXPIRED', createdAt: offer.createdAt, updatedAt: offer.updatedAt,
  terms: { royaltyPercent: offer.terms.royaltyPercent, advance: offer.terms.advance, printRun: offer.terms.printRun, rightsYears: offer.terms.rightsYears, ebookRights: offer.terms.ebookRights, notes: offer.terms.notes || '' },
  contact: offer.contactShare ? { email: offer.contactShare.email, phone: offer.contactShare.phone, at: offer.contactShare.at } : null, deal: dealView(offer.deal), statusHistory: offer.statusHistory.map(({ status, at, by }) => ({ status, at, by })) });
const authorView = (offer, publisher) => ({ ...common(offer), publisher: publisherCard(publisher) });
const publisherView = common;

/** A filter that agrees with statusNow(). */
function statusFilter(status, now = new Date()) {
  if (!status) return {};
  if (!OFFER_STATUSES.includes(status)) throw fail('Geçerli bir durum seç.');
  if (status === 'EXPIRED') return { $or: [{ status }, { status: { $in: OFFER_STEPS.EXPIRED }, validUntil: { $lte: now } }] };
  return { status, ...(OFFER_STEPS.EXPIRED.includes(status) && { validUntil: { $gt: now } }) };
}
async function list(filter, page, view) {
  const [items, total] = await Promise.all([PublisherOffer.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).exec(), PublisherOffer.countDocuments(filter).exec()]);
  const publishers = new Map((await Publisher.find({ _id: { $in: items.map(item => item.publisherId) } }).exec()).map(item => [item.id, item]));
  return { items: items.map(item => view(item, publishers.get(String(item.publisherId)))), total, page, totalPages: Math.ceil(total / PAGE_SIZE) };
}
export async function myPublisherOffers(context, { bookId, page = 1 } = {}) {
  requireOffersOpen(); pageNumber(page);
  const user = await actor(context);
  return list({ authorId: user._id, ...(bookId && { bookId: id(bookId) }) }, page, authorView);
}
export async function sentPublisherOffers(context, { status, page = 1 } = {}) {
  requireOffersOpen(); pageNumber(page);
  const { publisher } = await requireMembership(context);
  return list({ publisherId: publisher._id, ...statusFilter(status) }, page, publisherView);
}
export async function sentPublisherOffer(context, { id: offerId }) { return publisherView((await theirs(context, offerId)).record); }
/** For administrators: the parties, the kind of deal and the status. Not the terms' notes, the messages or the contact details. */
export async function adminPublisherOffers(context, { status, page = 1 } = {}) {
  await requireAdmin(context); pageNumber(page);
  const result = await list(statusFilter(status), page, (offer, publisher) => ({ id: offer.id, status: statusNow(offer), dealType: offer.dealType, validUntil: offer.validUntil, createdAt: offer.createdAt, updatedAt: offer.updatedAt, bookTitle: offer.bookTitle || null, publisherName: publisher?.name || '', authorId: offer.authorId }));
  const authors = new Map((await User.find({ _id: { $in: result.items.map(item => item.authorId).filter(Boolean) } }).select('username').lean().exec()).map(user => [String(user._id), user.username]));
  return { ...result, items: result.items.map(({ authorId, ...item }) => ({ ...item, authorUsername: authors.get(String(authorId)) || null })) };
}
