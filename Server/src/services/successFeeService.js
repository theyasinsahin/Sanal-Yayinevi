// "We signed a deal": the publisher reports it, the author confirms it, and only then a fee record is made from the rule in the
// partnership contract. Betik is no party to the deal and takes no payment here; administrators keep the record up to date.
import AdminAudit from '../models/adminAudit.js';
import OfferRequest from '../models/offerRequest.js';
import Publisher from '../models/publisher.js';
import PublisherOffer from '../models/publisherOffer.js';
import SuccessFee from '../models/successFee.js';
import { DEAL_TYPES, FEE_STATUSES, FEE_STEPS } from '../config/publishing.js';
import { requireAdmin } from '../utils/adminAccess.js';
import { fail, id, int, page as pageNumber, text, transact } from '../utils/serviceGuards.js';
import { notifyUser } from './notificationService.js';
import { partyOf } from './offerThreadService.js';
import { notifyMembers } from './publisherOrgService.js';

const PAGE_SIZE = 20;
const SOURCES = { REQUEST: { Model: OfferRequest, talking: ['REPLIED', 'CONTACT_SHARED'] }, OFFER: { Model: PublisherOffer, talking: ['ACCEPTED_FOR_TALKS'] } };
const titleOf = record => record.bookTitle || record.dossierSnapshot?.title || 'Kitap';
export const dealView = deal => deal ? { type: deal.type, firstPrintMinor: deal.firstPrintMinor, state: deal.state, reportedAt: deal.reportedAt, answeredAt: deal.answeredAt } : null;

/** The amount under a rule. A deal the author pays for owes nothing unless the rule says otherwise. */
export function feeFor(rule, deal) {
  if (deal.type === 'AUTHOR_FUNDED' && !rule.chargeAuthorFunded) return { amountMinor: 0, status: 'WAIVED' };
  return { amountMinor: rule.kind === 'FIXED' ? rule.amountMinor : Math.round((deal.firstPrintMinor || 0) * rule.percent / 100), status: 'PENDING_INVOICE' };
}
async function recordFee(sourceType, record, publisher) {
  // Without a rule nothing is guessed: the deal waits in the administrators' list until one is entered.
  if (!publisher.successFeeRule) return null;
  const rule = publisher.successFeeRule.toObject();
  const values = { publisherId: publisher._id, bookId: record.bookId, dealType: record.deal.type, reportedAt: record.deal.reportedAt, confirmedAt: record.deal.answeredAt, rule, ...feeFor(rule, record.deal) };
  await SuccessFee.init();
  return SuccessFee.findOneAndUpdate({ sourceType, sourceId: record._id }, { $setOnInsert: values }, { upsert: true, returnDocument: 'after' }).exec();
}

export async function reportDealSigned(context, { parentType, parentId, dealType, firstPrintMinor = null }, { now = new Date() } = {}) {
  const { record, side, publisher, user } = await partyOf(context, parentType, parentId), { Model, talking } = SOURCES[parentType];
  if (side !== 'PUBLISHER') throw fail('Anlaşmayı yayınevi bildirir, yazar onaylar.', 'FORBIDDEN');
  if (!Object.hasOwn(DEAL_TYPES, dealType)) throw fail('Geçerli bir anlaşma türü seç.');
  if (firstPrintMinor !== null) int(firstPrintMinor, 'İlk baskı değeri (kuruş)', 1);
  else if (publisher.successFeeRule?.kind === 'PERCENT_OF_FIRST_PRINT' && (dealType !== 'AUTHOR_FUNDED' || publisher.successFeeRule.chargeAuthorFunded)) throw fail('Ortaklık sözleşmenize göre ilk baskının toplam değeri gerekli.', 'FIRST_PRINT_REQUIRED');
  const updated = await Model.findOneAndUpdate({ _id: record._id, status: { $in: talking }, authorId: { $ne: null }, 'deal.state': { $nin: ['REPORTED', 'CONFIRMED'] } },
    { $set: { deal: { type: dealType, firstPrintMinor, state: 'REPORTED', reportedAt: now, answeredAt: null } } }, { returnDocument: 'after' }).exec();
  if (!updated) throw fail('Bu görüşme için anlaşma bildirilemez ya da daha önce bildirildi.', 'CONFLICT');
  await notifyUser(updated.authorId, 'offerUpdate', { type: 'OFFER_UPDATE', icon: '✍️', title: `${publisher.name} anlaşma imzalandığını bildirdi`, message: `"${titleOf(updated)}" için sözleşme imzaladıysan onayla, imzalamadıysan reddet.`,
    meta: { bookId: String(updated.bookId), ...(parentType === 'OFFER' ? { offerId: updated.id } : { requestId: updated.id }) } }, user._id);
  return dealView(updated.deal);
}

export async function confirmDealSigned(context, { parentType, parentId, confirmed }, { now = new Date() } = {}) {
  const { record, side, user } = await partyOf(context, parentType, parentId);
  if (side !== 'AUTHOR') throw fail('Bildirilen anlaşmayı yalnızca yazar onaylayabilir.', 'FORBIDDEN');
  const updated = await SOURCES[parentType].Model.findOneAndUpdate({ _id: record._id, 'deal.state': 'REPORTED' }, { $set: { 'deal.state': confirmed ? 'CONFIRMED' : 'REJECTED', 'deal.answeredAt': now } }, { returnDocument: 'after' }).exec();
  if (!updated) throw fail('Onay bekleyen bir anlaşma yok.', 'CONFLICT');
  const publisher = await Publisher.findById(record.publisherId).exec();
  if (confirmed) await recordFee(parentType, updated, publisher);
  await notifyMembers(publisher, { type: 'OFFER_REQUEST', icon: '✍️', title: confirmed ? 'Yazar anlaşmayı onayladı' : 'Yazar anlaşma bildirimini reddetti', message: `"${titleOf(updated)}" için bildirdiğiniz anlaşma yanıtlandı.`, meta: parentType === 'OFFER' ? { offerId: updated.id } : { requestId: updated.id } }, user._id);
  return dealView(updated.deal);
}

/** Confirmed deals that have no fee record yet, because the publisher had no rule or the record could not be written. */
async function unrecorded(filter = {}) {
  const found = [];
  for (const [sourceType, { Model }] of Object.entries(SOURCES)) {
    // Recorded deals are left out by the query itself, so that they never use up the limit.
    const recorded = await SuccessFee.distinct('sourceId', { sourceType });
    const records = await Model.find({ ...filter, 'deal.state': 'CONFIRMED', _id: { $nin: recorded } }).select('-dossierSnapshot.sampleChapters').limit(500).exec();
    found.push(...records.map(record => ({ sourceType, record })));
  }
  return found;
}
/** Runs every hour and after a rule was saved. */
export async function recordMissingFees() {
  let made = 0;
  for (const { sourceType, record } of await unrecorded()) {
    const publisher = await Publisher.findById(record.publisherId).exec();
    if (publisher && await recordFee(sourceType, record, publisher)) made++;
  }
  return made;
}

const view = (fee, names) => ({ id: fee.id, publisherName: names.get(String(fee.publisherId)) || '', dealType: fee.dealType, reportedAt: fee.reportedAt, confirmedAt: fee.confirmedAt, amountMinor: fee.amountMinor, status: fee.status, note: fee.note, sourceType: fee.sourceType });
const namesOf = async items => new Map((await Publisher.find({ _id: { $in: items.map(item => item.publisherId) } }).select('name').lean().exec()).map(item => [String(item._id), item.name]));

export async function successFees(context, { status, page = 1 } = {}) {
  await requireAdmin(context); pageNumber(page);
  if (status && !FEE_STATUSES.includes(status)) throw fail('Geçerli bir durum seç.');
  const filter = status ? { status } : {};
  const [items, total, sums, waiting] = await Promise.all([
    SuccessFee.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).exec(), SuccessFee.countDocuments(filter).exec(),
    SuccessFee.aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, amountMinor: { $sum: '$amountMinor' } } }]).exec(), unrecorded(),
  ]);
  const names = await namesOf([...items, ...waiting.map(({ record }) => record)]);
  return { items: items.map(item => view(item, names)), total, page, totalPages: Math.ceil(total / PAGE_SIZE),
    totals: FEE_STATUSES.map(value => { const row = sums.find(item => item._id === value); return { status: value, count: row?.count || 0, amountMinor: row?.amountMinor || 0 }; }),
    waitingForRule: waiting.map(({ sourceType, record }) => ({ id: record.id, sourceType, publisherName: names.get(String(record.publisherId)) || '', dealType: record.deal.type, confirmedAt: record.deal.answeredAt })) };
}
export async function updateSuccessFee(context, { id: feeId, status, note = '', reason }) {
  id(feeId); reason = text(reason, 'Gerekçe', 5, 500);
  if (!Object.hasOwn(FEE_STEPS, status)) throw fail('Geçerli bir durum seç.');
  await AdminAudit.init();
  const fee = await transact(async session => {
    const admin = await requireAdmin(context, session);
    const updated = await SuccessFee.findOneAndUpdate({ _id: feeId, status: { $in: FEE_STEPS[status] } }, { $set: { status, note: text(note, 'Not', 0, 500) } }, { returnDocument: 'after', session }).exec();
    if (!updated) throw fail('Kaydın durumu bu değişikliğe uygun değil. Listeyi yenileyin.', 'CONFLICT');
    await AdminAudit.create([{ actorId: admin._id, resource: 'SuccessFee', recordId: updated.id, action: `SUCCESS_FEE_${status}`, reason, fields: ['status', 'note'] }], { session });
    return updated;
  });
  return view(fee, await namesOf([fee]));
}
