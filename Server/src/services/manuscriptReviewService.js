import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import AiJob from '../models/aiJob.js';
import AiUsage from '../models/aiUsage.js';
import Book from '../models/book.js';
import ClassificationTerm from '../models/classificationTerm.js';
import Genre from '../models/genre.js';
import ManuscriptEditorScore from '../models/manuscriptEditorScore.js';
import ManuscriptReview, { RUBRIC } from '../models/manuscriptReview.js';
import ManuscriptReviewConsent from '../models/manuscriptReviewConsent.js';
import { aiFeatureEnabled, settings } from '../config/aiAndModeration.js';
import { enqueueAiJob } from './ai/jobs.js';
import { CONSENT_TEXT, CONSENT_VERSION } from './manuscript/consentText.js';
import { manuscriptMetrics } from './manuscript/metrics.js';
import { REVIEW_JOB, reviewCost } from './manuscript/reviewJob.js';
import { manuscriptOf } from './manuscript/text.js';
import { digitalState } from './bookPublicationService.js';
import { requirePublisher } from './publisherService.js';
import * as entitlements from './entitlementService.js';

const MOST_TRIES = 3, MONTH = 30 * 24 * 60 * 60 * 1000;
const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });
const idOf = user => String(user._id || user.id);

const FAILURES = {
  TEXT_CHANGED: 'Metin, değerlendirme başlamadan önce değişti. Yeni metin için yeniden isteyebilirsin.',
  CONSENT_REVOKED: 'Onayını geri çektiğin için değerlendirme durduruldu.',
  COST_LIMIT: 'Değerlendirme, kitap başına maliyet sınırına ulaştığı için durduruldu.',
  REFUSED: 'Yapay zekâ sağlayıcısı bu metni değerlendirmeyi reddetti.',
  INVALID_ANSWER: 'Yapay zekâdan kullanılabilir bir yanıt alınamadı.',
};

function signedIn(user) {
  if (!user || user.isDeleted || user.isActive === false) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  return user;
}
async function bookFor(user, bookId, { adminToo = false } = {}) {
  signedIn(user);
  const book = mongoose.isObjectIdOrHexString(bookId) && await Book.findOne({ _id: bookId, isDeleted: false, kind: { $ne: 'PRINTED' } }).select('title authorId').lean();
  if (!book) throw fail('Kitap bulunamadı.', 'NOT_FOUND');
  if (String(book.authorId) !== idOf(user) && !(adminToo && user.role === 'ADMIN')) throw fail(adminToo ? 'Ön değerlendirmeyi yalnızca kitabın yazarı görebilir.' : 'Bu işlemi yalnızca kitabın yazarı yapabilir.', 'FORBIDDEN');
  return book;
}
const activeConsent = userId => ManuscriptReviewConsent.findOne({ userId, version: CONSENT_VERSION, revokedAt: null }).lean();
const latestReview = (bookId, extra = {}) => ManuscriptReview.findOne({ bookId, ...extra }).sort({ createdAt: -1, _id: -1 }).lean();
const usd = value => Number(value.toFixed(4));

async function progressOf(review) {
  if (review.report) return { state: 'DONE' };
  const job = await AiJob.findById(review.jobIds.at(-1)).select('state lastError').lean();
  if (!job || ['FAILED', 'DONE'].includes(job.state)) return { state: 'FAILED', failure: FAILURES[job?.lastError] || 'Değerlendirme tamamlanamadı.' };
  return { state: job.state === 'BUDGET_PAUSED' ? 'WAITING_BUDGET' : job.state === 'RUNNING' ? 'RUNNING' : 'PENDING' };
}

async function reportOf({ genreIds, audienceId, warningIds, ...report }) {
  // Looked up again, so a genre that was removed since then is not offered.
  const [genres, terms] = await Promise.all([Genre.find({ _id: { $in: genreIds } }), ClassificationTerm.find({ _id: { $in: [audienceId, ...warningIds].filter(Boolean) } })]);
  const inOrder = (ids, records) => ids.map(id => records.find(record => String(record._id) === String(id))).filter(Boolean);
  return { ...report, genreSuggestions: inOrder(genreIds, genres), audienceSuggestion: inOrder([audienceId], terms)[0] || null, contentWarningSuggestions: inOrder(warningIds, terms) };
}

async function present(review, user) {
  if (!review) return null;
  const admin = user.role === 'ADMIN', progress = await progressOf(review);
  const [report, current, score, usage] = await Promise.all([
    review.report && reportOf(review.report), manuscriptOf({ _id: review.bookId }),
    admin && ManuscriptEditorScore.findOne({ reviewId: review._id, editorId: user._id || user.id }).lean(),
    admin && AiUsage.aggregate([{ $match: { jobId: { $in: review.jobIds } } }, { $group: { _id: null, usd: { $sum: '$costUsd' } } }]),
  ]);
  return {
    id: String(review._id), bookId: String(review.bookId), ...progress, source: review.versionId ? 'PRINT_VERSION' : 'CHAPTERS', outdated: current.contentHash !== review.contentHash,
    canRetry: progress.state === 'FAILED' && review.tries < MOST_TRIES, metrics: review.metrics, report: report || null, estimatedUsd: usd(review.estimateUsd), costUsd: admin ? usd(usage[0]?.usd || 0) : null,
    sharedWithPublishers: review.sharedWithPublishers, sharedAt: review.sharedAt, createdAt: review.createdAt, finishedAt: review.finishedAt, myEditorScore: score ? presentScore(score) : null,
  };
}

/** The latest review of a book, for its author and administrators. */
export async function manuscriptReview({ user }, { bookId }) {
  const book = await bookFor(user, bookId, { adminToo: true });
  return present(await latestReview(book._id), user);
}

const consentState = consent => ({ version: CONSENT_VERSION, text: CONSENT_TEXT, accepted: Boolean(consent), acceptedAt: consent?.acceptedAt || null });

/** What a review would read and cost. Sends nothing. */
export async function manuscriptReviewEstimate({ user }, { bookId }) {
  const book = await bookFor(user, bookId, { adminToo: true }), manuscript = await manuscriptOf(book);
  const estimatedUsd = manuscript.chapters.length ? reviewCost(manuscript.chapters) : 0;
  return { enabled: aiFeatureEnabled('MANUSCRIPT_REVIEW'), source: 'CHAPTERS', metrics: manuscriptMetrics(manuscript.chapters), estimatedUsd: usd(estimatedUsd),
    limitUsd: settings.reviewMaxUsd, withinLimit: estimatedUsd <= settings.reviewMaxUsd, alreadyReviewed: Boolean(await ManuscriptReview.exists({ bookId: book._id, contentHash: manuscript.contentHash, report: { $exists: true } })),
    consent: consentState(await activeConsent(book.authorId)) };
}

export async function setManuscriptReviewConsent({ user }, { accept, version }) {
  const userId = signedIn(user)._id || user.id;
  if (!accept) {
    await ManuscriptReviewConsent.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    return consentState(null);
  }
  // The author must have seen the wording that is in force now.
  if (version !== CONSENT_VERSION) throw fail('Onay metni değişti. Sayfayı yenileyip yeni metni okuyun.', 'CONFLICT');
  await ManuscriptReviewConsent.init();
  if (!await activeConsent(userId)) {
    await ManuscriptReviewConsent.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    try { await ManuscriptReviewConsent.create({ userId, version, acceptedAt: new Date() }); } catch (error) { if (error.code !== 11000) throw error; }
  }
  return consentState(await activeConsent(userId));
}

/** Starts a review of the current text, or returns the earlier one of the same text. */
export async function requestManuscriptReview(context, { bookId }) {
  const { user } = context, book = await bookFor(user, bookId);
  await entitlements.require(context, 'AUTHOR_MANUSCRIPT_REVIEW');
  if (!aiFeatureEnabled('MANUSCRIPT_REVIEW')) throw fail('Ön değerlendirme şu anda kapalı.', 'FEATURE_DISABLED');
  const consent = await activeConsent(book.authorId);
  if (!consent) throw fail('Ön değerlendirme için önce onay vermelisin.', 'CONSENT_REQUIRED');
  const manuscript = await manuscriptOf(book), metrics = manuscriptMetrics(manuscript.chapters);
  if (!metrics.words) throw fail('Kitapta değerlendirilecek metin yok.');
  await ManuscriptReview.init();
  const key = { bookId: book._id, contentHash: manuscript.contentHash }, earlier = await ManuscriptReview.findOne(key).lean();
  if (earlier && (await progressOf(earlier)).state !== 'FAILED') return present(earlier, user);
  if (earlier?.tries >= MOST_TRIES) throw fail('Bu metnin değerlendirmesi birkaç kez denendi ve tamamlanamadı. Metin değişmeden yeniden denenemez.', 'CONFLICT');
  const estimateUsd = reviewCost(manuscript.chapters);
  if (estimateUsd > settings.reviewMaxUsd) throw fail(`Bu kitabın değerlendirmesi en fazla ${estimateUsd.toFixed(2)} USD tutabilir; kitap başına sınır ${settings.reviewMaxUsd.toFixed(2)} USD. Değerlendirme başlatılmadı.`, 'COST_LIMIT');
  if (!earlier && await ManuscriptReview.countDocuments({ authorId: book.authorId, createdAt: { $gt: new Date(Date.now() - MONTH) } }) >= settings.reviewsPerMonth) throw fail(`30 günde en fazla ${settings.reviewsPerMonth} farklı metin için ön değerlendirme isteyebilirsin.`, 'RATE_LIMITED');

  const tries = (earlier?.tries || 0) + 1, _id = earlier?._id || new mongoose.Types.ObjectId();
  // The job comes first and waits a moment: a restart in between leaves an empty job, never a review without one.
  const job = await enqueueAiJob({ type: REVIEW_JOB, targetType: 'BOOK', targetId: _id, inputHash: `${manuscript.contentHash}:${tries}`, runAfter: new Date(Date.now() + 2000) });
  if (earlier) await ManuscriptReview.updateOne({ _id, tries: earlier.tries }, { $set: { tries, consentId: consent._id, estimateUsd }, $push: { jobIds: job._id } });
  else {
    try { await ManuscriptReview.create({ _id, ...key, authorId: book.authorId, consentId: consent._id, estimateUsd, metrics, tries, jobIds: [job._id] }); }
    catch (error) { if (error.code !== 11000) throw error; }
  }
  return present(await ManuscriptReview.findOne(key).lean(), user);
}

export async function setManuscriptReviewSharing({ user }, { bookId, shared }) {
  const book = await bookFor(user, bookId), review = await latestReview(book._id, { report: { $exists: true } });
  if (!review) throw fail('Paylaşılacak bir ön değerlendirme yok.', 'NOT_FOUND');
  // Publishers see one report per book: sharing a new one replaces the earlier one.
  await ManuscriptReview.updateMany({ bookId: book._id, sharedWithPublishers: true, ...(shared && { _id: { $ne: review._id } }) }, { $set: { sharedWithPublishers: false }, $unset: { sharedAt: 1 } });
  if (shared) await ManuscriptReview.updateOne({ _id: review._id }, { $set: { sharedWithPublishers: true, sharedAt: new Date() } });
  return present(await latestReview(book._id), user);
}

/** What a publisher sees: plain values only, and only of a published book whose author shared the report. */
export async function publisherManuscriptReview(context, { bookId }) {
  await requirePublisher(context);
  const book = mongoose.isObjectIdOrHexString(bookId) && await Book.findOne({ _id: bookId, isDeleted: false, kind: { $ne: 'PRINTED' } }).lean();
  const review = book && digitalState(book) === 'PUBLISHED' && await ManuscriptReview.findOne({ bookId: book._id, sharedWithPublishers: true, report: { $exists: true } }).lean();
  // The same answer whether the book, the report or the permission is missing.
  if (!review) throw fail('Bu kitabın yayınevleriyle paylaşılmış bir ön değerlendirmesi yok.', 'FORBIDDEN');
  const { genreSuggestions, audienceSuggestion, contentWarningSuggestions, ...report } = await reportOf(review.report);
  return { ...report, bookId: String(book._id), title: book.title, metrics: review.metrics, finishedAt: review.finishedAt, genres: genreSuggestions.map(genre => genre.name),
    audience: audienceSuggestion?.name || null, contentWarnings: contentWarningSuggestions.map(term => term.name) };
}

const presentScore = ({ scores, note, updatedAt }) => ({ scores: RUBRIC.map(key => ({ key, score: scores[key] })), note, updatedAt });

export async function saveManuscriptEditorScore({ user }, { reviewId, scores, note = '' }) {
  if (signedIn(user).role !== 'ADMIN') throw fail('Aktif yönetici yetkisi gerekli.', 'FORBIDDEN');
  const review = mongoose.isObjectIdOrHexString(reviewId) && await ManuscriptReview.findOne({ _id: reviewId, report: { $exists: true } }).select('_id').lean();
  if (!review) throw fail('Ön değerlendirme bulunamadı.', 'NOT_FOUND');
  const byKey = Object.fromEntries(scores.map(({ key, score }) => [key, score]));
  if (scores.length !== RUBRIC.length || RUBRIC.some(key => !Number.isInteger(byKey[key]) || byKey[key] < 1 || byKey[key] > 5)) throw fail('Her başlık için 1 ile 5 arasında bir puan verin.');
  if (note.length > 2000) throw fail('Not en fazla 2000 karakter olabilir.');
  await ManuscriptEditorScore.init();
  return presentScore(await ManuscriptEditorScore.findOneAndUpdate({ reviewId, editorId: user._id || user.id }, { $set: { scores: byKey, note: note.trim() } }, { upsert: true, returnDocument: 'after' }).lean());
}

/** Removes the reports of a deleted account. The consent records stay as proof (TODO(KVKK): how long). */
export async function eraseManuscriptReviews(authorId) {
  const ids = await ManuscriptReview.distinct('_id', { authorId });
  await ManuscriptEditorScore.deleteMany({ reviewId: { $in: ids } });
  await ManuscriptReview.deleteMany({ authorId });
  await ManuscriptReviewConsent.updateMany({ userId: authorId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
