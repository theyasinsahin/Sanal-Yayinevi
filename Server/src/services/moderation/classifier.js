import mongoose from 'mongoose';
import Book from '../../models/book.js';
import Chapter from '../../models/chapter.js';
import ModerationScan from '../../models/moderationScan.js';
import Session from '../../models/session.js';
import { AiError } from '../ai/errors.js';
import { defineAiJob, enqueueAiJob } from '../ai/jobs.js';
import { hashInput } from '../ai/llmClient.js';
import { chapterPrompt, shortTextPrompt } from '../ai/prompts/moderation.js';
import { digitalState } from '../print/applicationService.js';
import { settings } from '../../config/aiAndModeration.js';
import { HELD } from '../../utils/moderationVisibility.js';
import { openCase } from './cases.js';
import { priorityFrom, readFindings, shouldHold, splitText, UNREADABLE } from './findings.js';
import { chapterPlainText, hashOf } from './screening.js';
import { holdTarget, targets } from './targets.js';

const BATCH = 20;
// Characters in one request: far below the length at which a prompt becomes more expensive.
const REQUEST = 60000;
const PIECE = 6000;
const COLLECT = 200;
const refused = error => error instanceof AiError && error.code === 'REFUSED';

// ── Short texts ─────────────────────────────────────────────────────

/** The text as readers see it now, or '' when it is gone, private or already under review. */
async function publicText(scan) {
  const target = targets[scan.targetType], record = await target.model.findOne({ _id: scan.targetId, isDeleted: { $ne: true } });
  if (!record || record.moderationState === HELD || record.visibility === 'PRIVATE') return '';
  if (scan.targetType === 'BOOK' && (record.kind === 'PRINTED' || digitalState(record) !== 'PUBLISHED')) return '';
  const room = scan.targetType === 'SESSION' ? record : scan.targetType === 'SESSION_ENTRY' ? await Session.findById(record.sessionId).lean() : null;
  if (['SESSION', 'SESSION_ENTRY'].includes(scan.targetType) && room?.type !== 'OPEN') return '';
  return target.text(record)?.trim() || '';
}

/** Asks about the texts together. If the provider declines a group, halves it until only the text it means is left. */
async function classify(texts, ask) {
  try {
    const { items } = await ask({ prompt: shortTextPrompt, data: { texts: texts.map(({ kind, text }, index) => ({ no: index + 1, kind, text })) } });
    return items.filter(item => texts[item.no - 1]).map(item => ({ ...item, scanId: texts[item.no - 1].scanId }));
  } catch (error) {
    if (!refused(error)) throw error;
    if (texts.length === 1) return [{ scanId: texts[0].scanId, refused: true }];
    const half = Math.ceil(texts.length / 2);
    return [...await classify(texts.slice(0, half), ask), ...await classify(texts.slice(half), ask)];
  }
}

function groupBySize(texts) {
  const groups = [];
  let size = Infinity;
  for (const item of texts) {
    if (size + item.text.length > REQUEST) { groups.push([]); size = 0; }
    groups.at(-1).push(item);
    size += item.text.length;
  }
  return groups;
}

async function applyResult(scan) {
  const { findings, rationale, contentHash } = scan.result;
  if (!findings.length) return;
  const text = await publicText(scan), target = targets[scan.targetType];
  // Changed or removed while the answer was on its way: a changed text has a scan of its own.
  if (!text || hashOf(text) !== contentHash) return;
  const record = await target.model.findById(scan.targetId), hold = Boolean(target.holdable) && shouldHold(findings);
  const opened = await openCase({ targetType: scan.targetType, targetId: scan.targetId, bookId: target.book?.(record), authorId: target.author(record), source: 'AUTO_LLM',
    categories: [...new Set(findings.map(item => item.category))], priority: priorityFrom(findings), decision: hold ? 'HOLD_FOR_REVIEW' : 'ALLOW',
    snapshot: text, contentHash, assessment: { findings, rationale } });
  if (opened && hold) await holdTarget(target, opened, 'otomatik denetim sonrasında');
}

async function runShortTexts(job, ask) {
  const mine = { batchId: job.targetId };
  const waiting = await ModerationScan.find({ ...mine, result: { $exists: false } }).sort({ _id: 1 });
  if (waiting.length) {
    const texts = await Promise.all(waiting.map(publicText)), findings = new Map();
    const pieces = waiting.flatMap((scan, index) => splitText(texts[index], PIECE).map(text => ({ scanId: scan.id, kind: scan.targetType, text })));
    for (const group of groupBySize(pieces)) {
      for (const item of await classify(group, ask)) findings.set(item.scanId, [...(findings.get(item.scanId) || []), item]);
    }
    // All answers are kept in one write, so a restart either finds them or asks from the remembered requests.
    await mongoose.connection.transaction(session => ModerationScan.bulkWrite(waiting.map((scan, index) => {
      const items = findings.get(scan.id) || [], read = items.map(item => (item.refused ? UNREADABLE : { findings: readFindings(item.categories, texts[index]), rationale: item.rationale })).filter(item => item.findings.length);
      return { updateOne: { filter: { _id: scan._id, ...mine }, update: { $set: { result: { contentHash: hashOf(texts[index]), findings: read.flatMap(item => item.findings), rationale: read.map(item => item.rationale).join(' ') } } } } };
    }), { session }));
  }
  for (const scan of await ModerationScan.find({ ...mine, result: { $exists: true } }).sort({ _id: 1 })) {
    await applyResult(scan);
    await ModerationScan.deleteOne({ _id: scan._id, ...mine });
  }
}

async function collectShortTexts() {
  const waiting = { targetType: { $ne: 'CHAPTER' }, batchId: { $exists: false } };
  for (let round = 0; round < COLLECT / BATCH; round++) {
    if (!await ModerationScan.exists({ ...waiting, dueAt: { $lte: new Date() } })) return;
    // The oldest one is due, so younger ones ride along. Those of the last seconds may not be saved yet.
    const cutoff = new Date(Date.now() + settings.textScanWaitSeconds * 1000 - 10000);
    const scans = await ModerationScan.find({ ...waiting, dueAt: { $lte: cutoff } }).sort({ dueAt: 1, _id: 1 }).limit(BATCH).select('_id').lean();
    const ids = scans.map(scan => scan._id), batchId = new mongoose.Types.ObjectId();
    // The job comes first: a restart in between leaves an empty job behind, never texts that no job knows about.
    await enqueueAiJob({ type: 'MODERATE_TEXTS', targetType: 'BATCH', targetId: batchId, inputHash: String(batchId), runAfter: new Date(Date.now() + 5000) });
    await ModerationScan.updateMany({ _id: { $in: ids }, batchId: { $exists: false } }, { $set: { batchId } });
  }
}

// ── Chapters ────────────────────────────────────────────────────────

async function publishedChapter(id) {
  const chapter = await Chapter.findOne({ _id: id, isDeleted: false, isHidden: { $ne: true } });
  const book = chapter && await Book.findOne({ _id: chapter.bookId, isDeleted: false });
  if (!book || digitalState(book) !== 'PUBLISHED') return null;
  const text = chapterPlainText(chapter).trim();
  return text ? { chapter, text, hash: hashInput([chapterPrompt.version, text]) } : null;
}

async function runChapter(job, ask) {
  const before = await publishedChapter(job.targetId);
  if (before?.hash !== job.inputHash) return;
  const { text } = before, findings = [], rationales = [], warnings = new Map();
  for (const part of splitText(text, REQUEST)) {
    let answer;
    try { answer = await ask({ prompt: chapterPrompt, data: { chapter: part } }); }
    catch (error) {
      if (!refused(error)) throw error;
      findings.push(...UNREADABLE.findings); rationales.push(UNREADABLE.rationale);
      continue;
    }
    const found = readFindings(answer.categories, text);
    if (found.length) { findings.push(...found); rationales.push(answer.rationale); }
    for (const { warning, reason } of answer.suggestedContentWarnings) if (!warnings.has(warning)) warnings.set(warning, reason);
  }
  // Written on while the answer was on its way: the newer text has a scan of its own.
  const now = await publishedChapter(job.targetId);
  if (now?.hash !== job.inputHash) return;
  await Chapter.updateOne({ _id: job.targetId }, { $set: { aiWarnings: [...warnings].map(([slug, reason]) => ({ slug, reason })) } }, { timestamps: false });
  if (!findings.length) return;

  // Fiction stays published while a person decides. The exception is serious sexual content about children.
  const hold = shouldHold(findings.filter(item => item.category === 'MINOR_SAFETY')), categories = [...new Set(findings.map(item => item.category))];
  const spans = [...new Set(findings.flatMap(item => item.spans))];
  const excerpts = spans.slice(0, 5).map(span => { const at = text.indexOf(span); return text.slice(Math.max(0, at - 180), at + span.length + 200).trim(); });
  const { chapter } = now;
  const opened = await openCase({ targetType: 'CHAPTER', targetId: chapter._id, bookId: chapter.bookId, authorId: chapter.authorId, source: 'AUTO_LLM', categories, priority: priorityFrom(findings),
    decision: hold ? 'HOLD_FOR_REVIEW' : 'ALLOW', snapshot: excerpts.join('\n…\n') || text.slice(0, 1500), assessment: { findings, rationale: [...new Set(rationales)].join(' ') },
    // An approved passage does not come back because another part of the chapter was edited.
    contentHash: hashOf(JSON.stringify([[...categories].sort(), [...spans].sort()])) });
  if (opened && hold) await holdTarget(targets.CHAPTER, opened, 'otomatik denetim sonrasında');
}

async function collectChapters() {
  const due = await ModerationScan.find({ targetType: 'CHAPTER', dueAt: { $lte: new Date() } }).sort({ dueAt: 1 }).limit(COLLECT).lean();
  for (const scan of due) {
    const current = await publishedChapter(scan.targetId);
    // The hash keeps an unchanged chapter from being paid for again, for example when its book is marked as completed.
    if (current) await enqueueAiJob({ type: 'MODERATE_CHAPTER', targetType: 'CHAPTER', targetId: scan.targetId, inputHash: current.hash });
    await ModerationScan.deleteOne({ _id: scan._id, dueAt: scan.dueAt });
  }
}

defineAiJob('MODERATE_TEXTS', { feature: 'MODERATION', run: runShortTexts, collect: collectShortTexts });
defineAiJob('MODERATE_CHAPTER', { feature: 'MODERATION', run: runChapter, collect: collectChapters });
