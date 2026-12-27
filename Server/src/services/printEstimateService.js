// The cost calculator. It only looks prices up in the publisher's own table; it never makes one up between two rows or quantities.
import mongoose from 'mongoose';
import Book from '../models/book.js';
import Chapter from '../models/chapter.js';
import ContentReport from '../models/contentReport.js';
import ModerationCase from '../models/moderationCase.js';
import OfferRequest from '../models/offerRequest.js';
import Publisher from '../models/publisher.js';
import PublisherPriceTable from '../models/publisherPriceTable.js';
import { DOSSIER_CONSENT } from '../config/legalVersions.js';
import { COVERS, INNER_COLORS, PAPERS, PUBLISHER_LIMITS, SAMPLE_CHAPTERS, suggestedPages, TRIM_SIZES } from '../config/publishing.js';
import { chapterWordCount } from '../utils/chapterLength.js';
import { actor, fail, id, int } from '../utils/serviceGuards.js';
import * as entitlements from './entitlementService.js';
import { interestCount, isFinishedAndPublic } from './printInterestService.js';
import { isExpired, isOpenToAuthors, latestPriceTable, publisherCard, requireOffersOpen, templatesOf } from './publisherOrgService.js';

const CLEARED = ['APPROVED', 'RESTORED'];

/** Books that have an unsettled or upheld copyright complaint, or a chapter or cover that was taken down. */
export async function troubledBooks(bookIds) {
  const ids = bookIds.map(value => new mongoose.Types.ObjectId(String(value)));
  const chapters = await Chapter.find({ bookId: { $in: ids } }).select('bookId').lean().exec();
  const bookOf = new Map([...ids.map(value => [String(value), String(value)]), ...chapters.map(chapter => [String(chapter._id), String(chapter.bookId)])]);
  const targets = { targetType: { $in: ['BOOK', 'CHAPTER'] }, targetId: { $in: [...ids, ...chapters.map(chapter => chapter._id)] } };
  const [removed, reports] = await Promise.all([
    ModerationCase.find({ ...targets, resolution: 'REMOVED' }).select('targetId').lean().exec(),
    ContentReport.find({ ...targets, reason: 'COPYRIGHT' }).select('targetId caseId').lean().exec(),
  ]);
  const cleared = new Set((await ModerationCase.distinct('_id', { _id: { $in: reports.map(report => report.caseId).filter(Boolean) }, resolution: { $in: CLEARED } })).map(String));
  return new Set([...removed, ...reports.filter(report => !cleared.has(String(report.caseId)))].map(record => bookOf.get(String(record.targetId))));
}

/** The signed-in author's own digital book. */
export async function ownBook(context, bookId) {
  const user = await actor(context);
  const book = await Book.findOne({ _id: id(bookId), isDeleted: false, kind: { $ne: 'PRINTED' } }).exec();
  if (!book) throw fail('Kitap bulunamadı.', 'NOT_FOUND');
  if (String(book.authorId) !== String(user._id)) throw fail('Bu işlemi yalnızca kitabın yazarı yapabilir.', 'FORBIDDEN');
  return { user, book };
}
export const visibleChapters = book => Chapter.find({ bookId: book._id, isDeleted: false, isHidden: { $ne: true }, scheduleState: null, heldByReview: { $ne: true } }).sort({ createdAt: 1, _id: 1 }).select('title content').lean().exec();

export async function blockersOf(book) {
  const blockers = [];
  if (!isFinishedAndPublic(book)) blockers.push('NOT_COMPLETED');
  if ((await troubledBooks([book._id])).has(String(book._id))) blockers.push('RIGHTS_ISSUE');
  return blockers;
}

const labels = values => Object.entries(values).map(([code, { label }]) => ({ code, label }));
export const printChoices = () => ({ sizes: labels(TRIM_SIZES), papers: labels(PAPERS), covers: labels(COVERS), innerColors: labels(INNER_COLORS), pagesMin: PUBLISHER_LIMITS.pages[0], pagesMax: PUBLISHER_LIMITS.pages[1] });

/** Everything the author's publisher tab shows before a calculation. Contains no prices. */
export async function authorPublishing(context, { bookId }, { now = new Date() } = {}) {
  requireOffersOpen();
  const { user, book } = await ownBook(context, bookId);
  const [chapters, count, blockers, publishers, open] = await Promise.all([
    visibleChapters(book), interestCount(book._id), blockersOf(book),
    Publisher.find({ isPartner: true, isActive: true }).sort({ name: 1, _id: 1 }).limit(100).exec(),
    OfferRequest.find({ bookId: book._id, authorId: user._id, open: true }).select('publisherId').lean().exec(),
  ]);
  const words = chapters.reduce((sum, chapter) => sum + chapterWordCount(chapter.content), 0);
  const listed = publishers.filter(isOpenToAuthors);
  const tables = await PublisherPriceTable.aggregate([{ $match: { publisherId: { $in: listed.map(item => item._id) } } }, { $sort: { version: -1 } }, { $group: { _id: '$publisherId', table: { $first: '$$ROOT' } } }]).exec();
  const tableOf = new Map(tables.map(row => [String(row._id), row.table]));
  return {
    interestCount: count, wordCount: words, blockers,
    suggestedPages: Object.keys(TRIM_SIZES).map(size => ({ size, pages: suggestedPages(words, size) })),
    chapters: chapters.map(chapter => ({ id: String(chapter._id), title: chapter.title })), sampleLimit: SAMPLE_CHAPTERS, consent: DOSSIER_CONSENT,
    publishers: listed.map(publisher => {
      const table = tableOf.get(publisher.id);
      return { ...publisherCard(publisher), thresholdReached: count >= publisher.interestThreshold, openRequestId: open.find(item => String(item.publisherId) === publisher.id)?._id || null,
        pricesValidUntil: table?.validUntil || null, pricesExpired: isExpired(table, now),
        options: isExpired(table, now) ? [] : table.rows.map(({ size, pagesMin, pagesMax, paper, cover, innerColor, tiers }) => ({ size, pagesMin, pagesMax, paper, cover, innerColor, quantities: tiers.map(tier => tier.quantity) })) };
    }),
  };
}

export const openPublisher = async publisherId => {
  const publisher = await Publisher.findById(id(publisherId)).exec();
  if (!isOpenToAuthors(publisher)) throw fail('Bu yayınevi şu anda talep almıyor.', 'NOT_FOUND');
  return publisher;
};
/** Looks the choice up in the current table of the publisher. */
export async function priceFor(publisher, specs, { now = new Date() } = {}) {
  int(specs.pages, 'Sayfa sayısı', ...PUBLISHER_LIMITS.pages); int(specs.quantity, 'Adet', ...PUBLISHER_LIMITS.quantity);
  const table = await latestPriceTable(publisher._id);
  if (!table) throw fail('Bu yayınevi henüz fiyat tablosu eklemedi.', 'PRICES_MISSING');
  if (isExpired(table, now)) throw fail('Bu yayınevinin fiyat tablosunun süresi geçmiş. Yayınevi tabloyu yenileyince hesap yapılabilir.', 'PRICES_EXPIRED');
  const row = table.rows.find(item => ['size', 'paper', 'cover', 'innerColor'].every(key => item[key] === specs[key]) && item.pagesMin <= specs.pages && specs.pages <= item.pagesMax);
  const tier = row?.tiers.find(item => item.quantity === specs.quantity);
  if (!tier) throw fail('Yayınevinin fiyat tablosunda bu seçime uyan bir satır yok. Ebadı, sayfa sayısını, kâğıdı, kapağı ya da adedi değiştir.', 'NO_PRICE');
  return { priceTableVersion: table.version, priceTableDate: table.createdAt, validUntil: table.validUntil, unitMinor: tier.unitMinor, totalMinor: tier.totalMinor };
}
export const specsFrom = ({ size, pages, paper, cover, innerColor, quantity }) => ({ size, pages, paper, cover, innerColor, quantity });

export async function estimatePrint(context, { bookId, publisherId, specs }, options) {
  requireOffersOpen();
  await ownBook(context, bookId);
  await entitlements.require(context, 'AUTHOR_PUBLISHER_REQUESTS');
  const publisher = await openPublisher(publisherId);
  const price = await priceFor(publisher, specs, options);
  return { ...price, deals: templatesOf(publisher).map(template => ({ template, authorCostMinor: Math.round(price.totalMinor * template.authorCostPercent / 100) })) };
}
