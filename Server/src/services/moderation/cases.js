import mongoose from 'mongoose';
import ModerationCase from '../../models/moderationCase.js';
import ModerationEvidence from '../../models/moderationEvidence.js';
import Notification from '../../models/notification.js';
import Chapter from '../../models/chapter.js';
import Book from '../../models/book.js';
import { settings } from '../../config/aiAndModeration.js';
import { HELD } from '../../utils/moderationVisibility.js';
import { requestScan } from './scans.js';
import { hashOf, screenChapter, screenFields } from './screening.js';

const DAY = 24 * 60 * 60 * 1000;
const SNAPSHOT = 2000;
const PRIORITY = { MINOR_SAFETY: 3, THREAT: 2, SELF_HARM: 2, HATE: 2, PERSONAL_INFO: 2 };
export const priorityOf = categories => Math.max(1, ...categories.map(category => PRIORITY[category] || 1));

export async function saveEvidence(caseId, values) {
  const text = values.snapshot;
  await ModerationEvidence.updateOne({ _id: caseId }, {
    $set: { ...values, ...(text === undefined ? {} : { snapshot: Array.from(text).slice(0, SNAPSHOT).join('').slice(0, SNAPSHOT) }) },
    $setOnInsert: { expiresAt: new Date(Date.now() + settings.evidenceDays * DAY) },
  }, { upsert: true });
}

/**
 * Opens a case for a target, or adds to the open one. Returns null when an automatic finding was already approved for
 * the very same text, so an author is not sent to review again and again.
 */
export async function openCase({ targetType, targetId, bookId, authorId, source, categories, fields = [], decision, snapshot, contentHash = hashOf(snapshot), priority = 1, assessment }) {
  await ModerationCase.init();
  const target = { targetType, targetId };
  priority = Math.max(priority, priorityOf(categories));
  const update = { $addToSet: { categories: { $each: categories }, fields: { $each: fields } }, $max: { priority },
    $set: { contentHash, ...(decision === 'HOLD_FOR_REVIEW' ? { decision } : {}) } };
  const extend = () => ModerationCase.findOneAndUpdate({ ...target, state: 'OPEN' }, update, { returnDocument: 'after' });
  let record = await extend();
  if (!record) {
    if (source !== 'USER_REPORT' && await ModerationCase.exists({ ...target, state: { $ne: 'OPEN' }, resolution: { $in: ['APPROVED', 'RESTORED'] }, contentHash })) return null;
    try { record = await ModerationCase.create({ ...target, bookId, authorId, source, categories, fields, decision, contentHash, priority }); }
    catch (error) { if (error.code !== 11000) throw error; record = await extend(); }
  }
  if (record) await saveEvidence(record._id, { snapshot, ...(assessment ? { assessment } : {}) });
  return record;
}

// Decisions about someone's own text always reach them; there is no notification setting that turns these off.
export async function notifyAuthor(record, title, message, session = null) {
  if (!record.authorId) return;
  await Notification.create([{ userId: record.authorId, type: 'MODERATION', title, message, icon: '🛡️', meta: { caseId: String(record._id), targetType: record.targetType } }], { session });
}

/**
 * The single entry point for writing short public text:
 *   const check = moderate('COMMENT', { content }, { maskPersonalInfo });
 *   const comment = new Comment({ ...check.values, ...check.state });
 *   await check.record(comment, { bookId, authorId });   // before saving, so a held text always has a case
 * Texts of profiles, books and rooms cannot be hidden on their own (`holdable: false`): they stay visible while reviewed.
 */
export function moderate(targetType, fields, { maskPersonalInfo, lexiconOnly, holdable = true } = {}) {
  const result = screenFields(fields, { maskPersonalInfo, lexiconOnly });
  const review = result.decision === 'HOLD_FOR_REVIEW', held = review && holdable;
  return {
    values: result.values, held, state: { moderationState: held ? HELD : 'VISIBLE' },
    async record(record, { bookId, authorId }) {
      if (!review) {
        // A profile is personal data, so it is never sent to the classifier.
        if (targetType !== 'PROFILE' && Object.values(result.values).some(Boolean)) await requestScan(targetType, record._id, authorId);
        return null;
      }
      const names = [...new Set(result.hits.map(hit => hit.field))];
      const opened = await openCase({ targetType, targetId: record._id, bookId, authorId, source: result.source, categories: result.categories, fields: holdable ? [] : names,
        decision: 'HOLD_FOR_REVIEW', snapshot: names.map(name => result.values[name]).join('\n\n') });
      if (opened && held) await notifyAuthor(opened, 'İçeriğin incelemede', 'Yazdığın metin yayımlanmadan önce incelenecek. Sonuçlanınca haber vereceğiz.');
      return opened;
    },
  };
}

export async function recordChapter(chapter, book, result) {
  if (JSON.stringify([...(chapter.warningSuggestions || [])]) !== JSON.stringify(result.warnings)) {
    await Chapter.updateOne({ _id: chapter._id }, { $set: { warningSuggestions: result.warnings } }, { timestamps: false });
  }
  await requestScan('CHAPTER', chapter._id, chapter.authorId);
  if (result.decision !== 'HOLD_FOR_REVIEW') return null;
  // The chapter stays published: only an administrator takes fiction down.
  return openCase({ targetType: 'CHAPTER', targetId: chapter._id, bookId: book._id, authorId: chapter.authorId, source: result.source,
    categories: result.categories, decision: 'HOLD_FOR_REVIEW', snapshot: result.snapshot, contentHash: result.contentHash });
}

/** Screens every visible chapter when a book goes public. A rejected chapter throws here, before the change; `record` runs after it. */
export async function screenBookChapters(bookId, user) {
  const owned = mongoose.isObjectIdOrHexString(bookId) && user && await Book.exists({ _id: bookId, ...(user.role === 'ADMIN' ? {} : { authorId: user._id }) });
  // The status change itself refuses everyone else.
  if (!owned) return { record: async () => {} };
  const results = [];
  for await (const chapter of Chapter.find({ bookId, isDeleted: false, isHidden: { $ne: true } }).lean().cursor()) {
    results.push([{ _id: chapter._id, authorId: chapter.authorId, warningSuggestions: chapter.warningSuggestions }, screenChapter(chapter)]);
  }
  return { record: async () => { const book = await Book.findById(bookId).select('_id').lean(); for (const [chapter, result] of results) await recordChapter(chapter, book, result); } };
}
