import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import AdminAudit from '../models/adminAudit.js';
import Book from '../models/book.js';
import ContentReport, { REPORT_REASONS } from '../models/contentReport.js';
import ModerationCase from '../models/moderationCase.js';
import ModerationEvidence from '../models/moderationEvidence.js';
import User from '../models/user.js';
import { settings } from '../config/aiAndModeration.js';
import { requireAdmin } from '../utils/adminAccess.js';
import { HELD } from '../utils/moderationVisibility.js';
import { getAdminRecord, saveAdminRecord } from './adminService.js';
import { awardApprovedContent } from './moderation/awards.js';
import { notifyAuthor, openCase, saveEvidence } from './moderation/cases.js';
import { hashOf } from './moderation/screening.js';
import { findTarget, targetMissing, targets } from './moderation/targets.js';

const DAY = 24 * 60 * 60 * 1000;
const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });
const changedMeanwhile = () => fail('Bu kayıt başka bir işlemde sonuçlandı. Listeyi yenileyin.', 'CONFLICT');
const REASON_CATEGORY = { MINOR_SAFETY: 'MINOR_SAFETY', HATE: 'HATE', PERSONAL_INFO: 'PERSONAL_INFO', VIOLENCE: 'VIOLENCE', SEXUAL: 'SEXUAL' };

async function member(context) {
  const id = context.user?._id || context.user?.id;
  const user = id && await User.findOne({ _id: id, isDeleted: false, isActive: { $ne: false } });
  if (!user) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  return user;
}
function textOf(value, label, least, most) {
  if (typeof value !== 'string' || value.trim().length < least || value.trim().length > most) throw fail(`${label} ${least}–${most} karakter olmalı.`);
  return value.trim();
}
async function caseById(id) {
  const record = mongoose.isObjectIdOrHexString(id) && await ModerationCase.findById(id);
  if (!record) throw fail('Denetim kaydı bulunamadı.', 'NOT_FOUND');
  return record;
}

// ── Reports ─────────────────────────────────────────────────────────

export async function reportContent(context, { targetType, targetId, reason, note = '' }) {
  const reporter = await member(context);
  if (!REPORT_REASONS.includes(reason)) throw fail('Bir şikayet nedeni seçin.');
  note = note ? textOf(note, 'Açıklama', 1, 500) : '';
  await ContentReport.init();
  if (await ContentReport.exists({ reporterId: reporter._id, targetType, targetId })) return { alreadyReported: true };
  const { target, record } = await findTarget(targetType, targetId, reporter);
  if (String(target.author(record)) === String(reporter._id)) throw fail('Kendi içeriğini şikayet edemezsin.');

  let report;
  try { report = await ContentReport.create({ reporterId: reporter._id, targetType, targetId: record._id, reason, note }); }
  catch (error) { if (error.code === 11000) return { alreadyReported: true }; throw error; }
  const text = target.text(record) || '';
  const opened = await openCase({ targetType, targetId: record._id, bookId: target.book?.(record), authorId: target.author(record), source: 'USER_REPORT',
    categories: [REASON_CATEGORY[reason] || 'REPORT'], decision: 'ALLOW', snapshot: text, contentHash: hashOf(text) });
  report.caseId = opened._id;
  await report.save();
  // Only reports of this case count: once an administrator approves a text, hiding it again takes new people.
  const count = await ContentReport.countDocuments({ caseId: opened._id });
  await ModerationCase.updateOne({ _id: opened._id }, { $max: { reportCount: count } });
  if (target.holdable && count >= settings.reportsToHold) {
    const held = await target.model.updateOne({ _id: record._id, moderationState: { $ne: HELD } }, { $set: { moderationState: HELD } }, { timestamps: false });
    if (held.modifiedCount) {
      await ModerationCase.updateOne({ _id: opened._id }, { $set: { decision: 'HOLD_FOR_REVIEW' } });
      await notifyAuthor(opened, 'İçeriğin incelemede', `Bir ${target.label} gelen şikayetler üzerine incelemeye alındı. Sonuçlanana kadar yalnız sen görürsün.`);
    }
  }
  return { alreadyReported: false };
}

// ── Administrator decisions ─────────────────────────────────────────

// Every removal and restoration runs through the audited admin write, which also applies the archive rules.
async function writeThroughAdmin(context, target, targetId, changes, reason) {
  const current = await getAdminRecord(context, { resource: target.resource, id: String(targetId) });
  if (!current) throw targetMissing();
  try { await saveAdminRecord(context, { resource: target.resource, id: String(targetId), revision: current.revision, changes, reason }); }
  catch (error) { throw error instanceof GraphQLError ? error : fail(error.message); }
}

async function removeTarget(context, record, reason) {
  const target = targets[record.targetType], current = await target.model.findById(record.targetId);
  if (!current) throw targetMissing();
  if (!target.removal) {
    if (!current.isDeleted) await writeThroughAdmin(context, target, current._id, { isDeleted: true }, reason);
    return;
  }
  const changes = target.removal(current, record.fields);
  if (!Object.keys(changes).length) throw fail('Kaldırılacak bir metin kalmamış. Hesapla ilgili işlemler için Kullanıcılar ekranını kullanın.');
  await saveEvidence(record._id, { removedValues: Object.fromEntries(Object.keys(changes).map(key => [key, current.get(key)])) });
  await writeThroughAdmin(context, target, current._id, changes, reason);
}

async function restoreTarget(context, record, reason) {
  const target = targets[record.targetType], current = await target.model.findById(record.targetId);
  if (!current) throw targetMissing();
  if (target.removal) {
    const values = (await ModerationEvidence.findById(record._id).lean())?.removedValues;
    if (!values) throw fail('Kaldırılan metnin kopyası saklama süresi dolduğu için silinmiş; geri getirilemez.');
    await writeThroughAdmin(context, target, current._id, values, reason);
    return;
  }
  if (current.isDeleted) await writeThroughAdmin(context, target, current._id, { isDeleted: false }, reason);
  if (target.holdable) await target.model.updateOne({ _id: current._id }, { $set: { moderationState: 'VISIBLE' } }, { timestamps: false });
}

export async function resolveModerationCase(context, { id, action, note = '' }) {
  const admin = await requireAdmin(context), record = await caseById(id);
  const from = action === 'RESTORE' ? { state: 'RESOLVED', resolution: 'REMOVED' } : { state: 'OPEN' };
  if (record.state !== from.state || (from.resolution && record.resolution !== from.resolution)) throw changedMeanwhile();
  note = action === 'APPROVE' && !note?.trim() ? '' : textOf(note, 'Kullanıcıya not', 5, 500);
  const target = targets[record.targetType];
  const decide = (resolution, session = null) => ModerationCase.findOneAndUpdate({ _id: record._id, ...from },
    { $set: { state: 'RESOLVED', resolution, resolutionNote: note, reviewerId: admin._id, resolvedAt: new Date() } }, { new: true, session });

  if (action === 'APPROVE') {
    let wasHeld = false;
    const resolved = await mongoose.connection.transaction(async session => {
      const done = await decide('APPROVED', session);
      if (!done) throw changedMeanwhile();
      if (target.holdable) wasHeld = Boolean((await target.model.updateOne({ _id: record.targetId, moderationState: HELD }, { $set: { moderationState: 'VISIBLE' } }, { session, timestamps: false })).modifiedCount);
      await AdminAudit.create([{ actorId: admin._id, resource: target.resource, recordId: String(record.targetId), action: 'MODERATION_APPROVE', reason: note || 'Denetimde uygun bulundu.', fields: wasHeld ? ['moderationState'] : [] }], { session });
      return done;
    });
    if (wasHeld) {
      await awardApprovedContent(record.targetType, record.targetId);
      await notifyAuthor(resolved, 'İçeriğin yayında', `İncelemeye alınan ${target.label} uygun bulundu ve yeniden herkese açık.${note ? ` Not: ${note}` : ''}`);
    }
    return resolved;
  }
  if (action === 'REMOVE') await removeTarget(context, record, note);
  else if (action === 'RESTORE') await restoreTarget(context, record, note);
  else throw fail('Geçerli bir karar seçin.');
  // The content is already changed and audited here; if this last write fails, repeating the decision completes it.
  const resolved = await decide(action === 'REMOVE' ? 'REMOVED' : 'RESTORED');
  if (!resolved) throw changedMeanwhile();
  if (action === 'REMOVE') await notifyAuthor(resolved, 'İçeriğin kaldırıldı', `Bir ${target.label} topluluk kurallarına aykırı bulundu. Gerekçe: ${note} Karara ${settings.appealDays} gün içinde itiraz edebilirsin.`);
  else await notifyAuthor(resolved, 'İçeriğin geri getirildi', `Kaldırılan ${target.label} yeniden yayında. Not: ${note}`);
  return resolved;
}

// ── Appeals ─────────────────────────────────────────────────────────

export const canAppeal = record => record.state === 'RESOLVED' && record.resolution === 'REMOVED' && !record.appeal?.createdAt
  && Date.now() - new Date(record.resolvedAt).getTime() <= settings.appealDays * DAY;

export async function appealModeration(context, { id, text }) {
  const user = await member(context), record = await caseById(id);
  if (String(record.authorId) !== String(user._id)) throw fail('Denetim kaydı bulunamadı.', 'NOT_FOUND');
  text = textOf(text, 'İtiraz metni', 10, 1000);
  if (record.appeal?.createdAt) throw fail('Bu karara daha önce itiraz ettin. Bir karara yalnız bir kez itiraz edilebilir.');
  if (!canAppeal(record)) throw fail(`Bu karara itiraz edilemez. İtiraz süresi kararın ardından ${settings.appealDays} gündür.`);
  const appealed = await ModerationCase.findOneAndUpdate({ _id: record._id, state: 'RESOLVED', resolution: 'REMOVED', 'appeal.createdAt': { $exists: false } },
    { $set: { state: 'APPEALED', 'appeal.text': text, 'appeal.createdAt': new Date() } }, { new: true });
  if (!appealed) throw changedMeanwhile();
  return appealed;
}

export async function resolveModerationAppeal(context, { id, accept, note }) {
  const admin = await requireAdmin(context), record = await caseById(id);
  if (record.state !== 'APPEALED') throw changedMeanwhile();
  note = textOf(note, 'Kullanıcıya not', 5, 500);
  const sameReviewer = String(record.reviewerId) === String(admin._id);
  // Betik's own account is an administrator without a person behind it, so it cannot be the second opinion.
  if (sameReviewer && await User.exists({ _id: { $ne: admin._id }, role: 'ADMIN', isActive: { $ne: false }, isDeleted: false, isOfficial: { $ne: true } })) {
    throw fail('İtirazı, ilk kararı veren yönetici dışında bir yönetici sonuçlandırmalı.', 'FORBIDDEN');
  }
  if (accept) await restoreTarget(context, record, note);
  else await AdminAudit.create({ actorId: admin._id, resource: targets[record.targetType].resource, recordId: String(record.targetId), action: 'MODERATION_APPEAL_REJECT', reason: note, fields: [] });
  const resolved = await ModerationCase.findOneAndUpdate({ _id: record._id, state: 'APPEALED' }, { $set: { state: 'APPEAL_RESOLVED', ...(accept ? { resolution: 'RESTORED' } : {}),
    'appeal.accepted': Boolean(accept), 'appeal.note': note, 'appeal.reviewerId': admin._id, 'appeal.resolvedAt': new Date(), 'appeal.sameReviewer': sameReviewer } }, { new: true });
  if (!resolved) throw changedMeanwhile();
  await notifyAuthor(resolved, accept ? 'İtirazın kabul edildi' : 'İtirazın sonuçlandı', `${accept ? 'İçeriğin yeniden yayında.' : 'Kaldırma kararı değişmedi.'} Not: ${note}`);
  return resolved;
}

// ── Lists ───────────────────────────────────────────────────────────

async function withDetails(records) {
  const byType = new Map();
  for (const record of records) byType.set(record.targetType, [...(byType.get(record.targetType) || []), record.targetId]);
  const [evidence, users, books, reports, ...found] = await Promise.all([
    ModerationEvidence.find({ _id: { $in: records.map(record => record._id) } }).lean(),
    User.find({ _id: { $in: records.flatMap(record => [record.authorId, record.reviewerId, record.appeal?.reviewerId]).filter(Boolean) } }).select('username fullName').lean(),
    Book.find({ _id: { $in: records.map(record => record.bookId).filter(Boolean) } }).select('title').lean(),
    ContentReport.find({ caseId: { $in: records.map(record => record._id) } }).sort({ createdAt: 1 }).populate('reporterId', 'username').lean(),
    ...[...byType].map(async ([type, ids]) => (await targets[type].model.find({ _id: { $in: ids } }).select('-content').lean()).map(record => [`${type}:${record._id}`, record])),
  ]);
  const index = list => new Map(list.map(item => [String(item._id), item]));
  const copies = index(evidence), people = index(users), titles = index(books), current = new Map(found.flat());
  const person = id => { const user = people.get(String(id)); return user ? { id: String(user._id), username: user.username, fullName: user.fullName || '' } : null; };
  return records.map(record => {
    const item = record.toObject ? record.toObject() : record, target = current.get(`${item.targetType}:${item.targetId}`);
    return { ...item, id: String(item._id), targetId: String(item.targetId), snapshot: copies.get(String(item._id))?.snapshot || '',
      author: person(item.authorId), reviewer: person(item.reviewerId), book: titles.has(String(item.bookId)) ? { id: String(item.bookId), title: titles.get(String(item.bookId)).title } : null,
      place: target ? targets[item.targetType].place?.(target) || {} : {},
      targetState: !target || (target.isDeleted && item.resolution !== 'REMOVED' && item.state === 'OPEN') ? 'GONE' : target.isDeleted ? 'REMOVED' : target.moderationState === HELD ? 'HELD' : 'VISIBLE',
      canAppeal: canAppeal(item), appeal: item.appeal?.createdAt ? { ...item.appeal, reviewer: person(item.appeal.reviewerId) } : null,
      reports: reports.filter(report => String(report.caseId) === String(item._id)).map(report => ({ reason: report.reason, note: report.note, createdAt: report.createdAt, reporter: report.reporterId?.username || null })) };
  });
}
export const describeCase = async record => (await withDetails([record]))[0];

const VIEWS = { OPEN: { state: 'OPEN' }, APPEALED: { state: 'APPEALED' }, RESOLVED: { state: { $in: ['RESOLVED', 'APPEAL_RESOLVED'] } } };
export async function moderationQueue(context, { view = 'OPEN', page = 1, limit = 20 }) {
  await requireAdmin(context);
  if (!VIEWS[view] || !Number.isInteger(page) || page < 1 || page > 10000) throw fail('Geçerli bir liste ve sayfa seçin.');
  const query = VIEWS[view], order = view === 'RESOLVED' ? { updatedAt: -1, _id: -1 } : { priority: -1, createdAt: 1, _id: 1 };
  const [total, records, open, appealed] = await Promise.all([
    ModerationCase.countDocuments(query), ModerationCase.find(query).sort(order).skip((page - 1) * limit).limit(limit),
    ModerationCase.countDocuments(VIEWS.OPEN), ModerationCase.countDocuments(VIEWS.APPEALED),
  ]);
  return { items: await withDetails(records), total, page, totalPages: Math.ceil(total / limit), openCount: open, appealedCount: appealed };
}

/** Decisions about the viewer's own texts. A report that has not led to anything stays unknown to the author. */
export async function myModerationCases(context, { page = 1, limit = 20 }) {
  const user = await member(context);
  if (!Number.isInteger(page) || page < 1 || page > 10000) throw fail('Geçerli bir sayfa seçin.');
  const query = { authorId: user._id, $or: [{ state: 'OPEN', decision: 'HOLD_FOR_REVIEW' }, { state: { $ne: 'OPEN' }, $or: [{ decision: 'HOLD_FOR_REVIEW' }, { resolution: { $ne: 'APPROVED' } }] }] };
  const [total, records] = await Promise.all([ModerationCase.countDocuments(query), ModerationCase.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit)]);
  return { items: await withDetails(records), total, page, totalPages: Math.ceil(total / limit) };
}

/** Called while an account is erased: what the person reported and the copies of what they wrote go with it. */
export async function eraseModerationRecords(userId) {
  const cases = await ModerationCase.find({ authorId: userId }).distinct('_id');
  await Promise.all([
    ContentReport.deleteMany({ reporterId: userId }),
    ModerationEvidence.deleteMany({ _id: { $in: cases } }),
    ModerationCase.updateMany({ authorId: userId, state: { $in: ['OPEN', 'APPEALED'] } }, { $set: { state: 'RESOLVED', resolvedAt: new Date() } }),
  ]);
  await ModerationCase.updateMany({ authorId: userId }, { $unset: { authorId: 1, 'appeal.text': 1 } });
}
