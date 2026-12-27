// The talk that belongs to one request or offer: who may read and write it, and what may be written.
import OfferMessage from '../models/offerMessage.js';
import { actor, fail, id, page as pageNumber, text } from '../utils/serviceGuards.js';
import { screenFields } from './moderation/screening.js';
import { requireMembership, requireOffersOpen } from './publisherOrgService.js';

const PAGE_SIZE = 30;
const threads = new Map();
/** A kind of record with a talk: its model, whether somebody may write now, what follows a message, and how contact details are stored. */
export const defineThread = (type, definition) => threads.set(type, definition);

const gone = () => fail('Kayıt bulunamadı.', 'NOT_FOUND');

/** The record and the side of the signed-in member. Anybody else learns nothing, not even that it exists. */
export async function partyOf(context, type, recordId) {
  requireOffersOpen();
  const { Model } = threads.get(type);
  const user = await actor(context);
  const record = await Model.findById(id(recordId)).exec();
  if (!record) throw gone();
  if (record.authorId && String(record.authorId) === String(user._id)) return { user, record, side: 'AUTHOR', publisher: null };
  if (user.role !== 'PUBLISHER') throw gone();
  const { publisher } = await requireMembership(context);
  if (String(record.publisherId) !== publisher.id) throw gone();
  return { user, record, side: 'PUBLISHER', publisher };
}

const messageView = (message, side) => ({ id: message.id, side: message.side, mine: message.side === side, text: message.text, createdAt: message.createdAt });

/** Newest first. Shows the side only: never which member wrote, nor an account. */
export async function offerMessages(context, { parentType, parentId, page = 1 }) {
  pageNumber(page);
  const { record, side } = await partyOf(context, parentType, parentId);
  const [items, total] = await Promise.all([
    OfferMessage.find({ parentId: record._id, parentType }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).exec(),
    OfferMessage.countDocuments({ parentId: record._id, parentType }).exec(),
  ]);
  return { items: items.map(message => messageView(message, side)), total, page, totalPages: Math.ceil(total / PAGE_SIZE) };
}

/** Refuses insults, and an author's phone number or address until the author has chosen to share contact details. */
export function screenOfferText(fields, { contactAllowed = true } = {}) {
  try { return screenFields(fields, contactAllowed ? { lexiconOnly: Object.keys(fields) } : {}).values; }
  catch (error) {
    if (error.extensions?.code !== 'PERSONAL_INFO_CONFIRM') throw error;
    throw fail('Mesajda iletişim bilgisi var. İletişim bilgini "İletişim bilgimi paylaş" adımıyla paylaşabilirsin.', 'CONTACT_IN_MESSAGE');
  }
}

export async function sendOfferMessage(context, { parentType, parentId, text: value }) {
  const party = await partyOf(context, parentType, parentId), { record, side, user } = party, thread = threads.get(parentType);
  const refusal = thread.canWrite(record, side);
  if (refusal) throw fail(refusal, 'CONFLICT');
  const content = text(value, 'Mesaj', 1, 4000);
  screenOfferText({ content }, { contactAllowed: side === 'PUBLISHER' || Boolean(record.contactShare) });
  const message = await OfferMessage.create({ parentType, parentId: record._id, side, senderId: user._id, text: content });
  await thread.sent?.(party);
  return messageView(message, side);
}


export function contactFrom({ email, phone }, now = new Date()) {
  const share = { email: email?.trim() || '', phone: phone?.trim() || '', at: now };
  if (!share.email && !share.phone) throw fail('En az bir iletişim bilgisi yaz.');
  if (share.email && (share.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(share.email))) throw fail('Geçerli bir e-posta adresi yaz.');
  if (share.phone && !/^\+?[\d\s()-]{10,20}$/.test(share.phone)) throw fail('Geçerli bir telefon numarası yaz.');
  return share;
}
/** The author hands over contact details. Only here, only by choice, and only once the talk has begun. */
export async function shareOfferContact(context, { parentType, parentId, email, phone }) {
  const party = await partyOf(context, parentType, parentId);
  if (party.side !== 'AUTHOR') throw fail('Bu işlemi yalnızca yazar yapabilir.', 'FORBIDDEN');
  const share = contactFrom({ email, phone });
  await threads.get(parentType).share(party, share);
  return share;
}
