import AiUsage from '../../models/aiUsage.js';
import Book from '../../models/book.js';
import ClassificationTerm from '../../models/classificationTerm.js';
import Genre from '../../models/genre.js';
import ManuscriptReview, { RUBRIC } from '../../models/manuscriptReview.js';
import ManuscriptReviewConsent from '../../models/manuscriptReviewConsent.js';
import Notification from '../../models/notification.js';
import { aiModels, settings } from '../../config/aiAndModeration.js';
import { costUsd } from '../../config/aiPricing.js';
import { AiError } from '../ai/errors.js';
import { defineAiJob } from '../ai/jobs.js';
import { dataBlock, estimateTokens } from '../ai/llmClient.js';
import { bookReportPrompt, chapterNotesPrompt } from '../ai/prompts/manuscriptReview.js';
import { findComparableTitles } from './comparableTitles.js';
import { manuscriptOf, manuscriptParts } from './text.js';
import { CONSENT_VERSION } from './consentText.js';

export const REVIEW_JOB = 'REVIEW_MANUSCRIPT';
// Characters of notes the report may read, well inside the size of one request.
const NOTES = 140000;
const LISTS = 8000;
export const PROMPT_VERSION = `${chapterNotesPrompt.version}+${bookReportPrompt.version}`;

const worstCase = (prompt, characters) => costUsd(aiModels()[prompt.model], estimateTokens(prompt.system + JSON.stringify(prompt.sentSchema)) + Math.ceil(characters / 2), prompt.maxTokens);
const partSize = part => dataBlock({ parts: part }).length;

/** The most a review can cost if every answer is as long as it may be. The real cost is usually far lower. */
export function reviewCost(chapters) {
  const parts = manuscriptParts(chapters);
  return parts.reduce((sum, part) => sum + worstCase(chapterNotesPrompt, partSize(part)), 0) + worstCase(bookReportPrompt, Math.min(NOTES, parts.flat().length * 3700) + LISTS);
}

const shorten = (text, words) => { const list = text.trim().split(/\s+/u); return list.length > words ? `${list.slice(0, words).join(' ')}…` : text.trim(); };
/** Numbers from the answer become ids of our own records; numbers that are not on the list are dropped. */
const pick = (numbers, records, limit = Infinity) => [...new Set(numbers)].map(no => records[no - 1]).filter(Boolean).slice(0, limit);

async function run(job, ask) {
  const review = await ManuscriptReview.findById(job.targetId);
  if (!review || review.report || String(review.jobIds.at(-1)) !== String(job._id)) return;
  const book = await Book.findOne({ _id: review.bookId, isDeleted: false }).select('title').lean();
  const manuscript = book && await manuscriptOf(book);
  // Only the text the author asked about may be sent.
  if (manuscript?.contentHash !== review.contentHash) throw new AiError('TEXT_CHANGED');

  const send = async (prompt, data) => {
    // Asked again before every request: a revoked consent stops a review that is already running.
    if (!await ManuscriptReviewConsent.exists({ _id: review.consentId, userId: review.authorId, version: CONSENT_VERSION, revokedAt: null })) throw new AiError('CONSENT_REVOKED');
    const [spent] = await AiUsage.aggregate([{ $match: { jobId: { $in: review.jobIds } } }, { $group: { _id: null, usd: { $sum: '$costUsd' } } }]);
    // Room for the second try as well, so the limit holds even then.
    if ((spent?.usd || 0) + 2 * worstCase(prompt, dataBlock(data).length) > settings.reviewMaxUsd) throw new AiError('COST_LIMIT');
    return ask({ prompt, data });
  };

  const notes = new Map(review.notes.map(note => [note.part, note.items]));
  for (const [index, part] of manuscriptParts(manuscript.chapters).entries()) {
    if (notes.has(index)) continue;
    const known = new Set(part.map(item => item.chapter));
    const items = (await send(chapterNotesPrompt, { parts: part })).chapters.filter(item => known.has(item.chapter));
    await ManuscriptReview.updateOne({ _id: review._id }, { $push: { notes: { part: index, items } } });
    notes.set(index, items);
  }

  const [genres, audiences, warnings] = await Promise.all([Genre.find({ isActive: { $ne: false } }).sort({ sortOrder: 1, _id: 1 }).select('name').lean(),
    ...['AUDIENCE', 'WARNING'].map(kind => ClassificationTerm.find({ kind, isActive: true }).sort({ sortOrder: 1, _id: 1 }).select('name').lean())]);
  const all = [...notes].sort(([a], [b]) => a - b).flatMap(([, items]) => items), room = Math.floor(NOTES / Math.max(1, all.length) / 4) - 20;
  const choices = records => records.map(({ name }, index) => ({ no: index + 1, name }));
  const answer = await send(bookReportPrompt, { title: book.title, metrics: review.metrics, genres: choices(genres), audiences: choices(audiences), contentWarnings: choices(warnings),
    notes: all.map(({ chapter, ...note }) => ({ chapter, ...Object.fromEntries(Object.entries(note).map(([key, value]) => [key, value.slice(0, Math.max(40, room))])) })) });

  const suggested = pick(answer.genres, genres, 3), summary = shorten(answer.summary, 300);
  const report = {
    summary, genreIds: suggested.map(genre => genre._id), audienceId: audiences[answer.audience - 1]?._id || null, warningIds: pick(answer.contentWarnings, warnings).map(term => term._id),
    consistencyIssues: answer.consistencyIssues.map(({ type, chapters, note }) => ({ type, note, chapterRefs: [...new Set(chapters)].filter(order => order <= manuscript.chapters.length).sort((a, b) => a - b) })),
    strengths: answer.strengths.slice(0, 5), risks: answer.risks.slice(0, 5), rubric: RUBRIC.map(key => ({ key, ...answer.rubric[key] })),
    comparableTitles: await findComparableTitles({ description: summary, genreIds: suggested.map(genre => genre._id), genreNames: suggested.map(genre => genre.name) }),
  };
  await ManuscriptReview.updateOne({ _id: review._id }, { $set: { report, promptVersion: PROMPT_VERSION, finishedAt: new Date(), notes: [] } });
  const dedupKey = `manuscript-review:${review.id}`;
  await Notification.updateOne({ dedupKey }, { $setOnInsert: { dedupKey, userId: review.authorId, type: 'MANUSCRIPT_REVIEW', icon: '📝', title: 'Ön değerlendirme hazır', message: `“${book.title}” için ön değerlendirme raporu hazır.`, meta: { bookId: String(book._id) } } }, { upsert: true });
}

defineAiJob(REVIEW_JOB, { feature: 'MANUSCRIPT_REVIEW', run });
