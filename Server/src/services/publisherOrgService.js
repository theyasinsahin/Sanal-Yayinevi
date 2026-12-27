// Partner publishers: the record, its members, price tables and deal templates. Administrators manage the partners;
// members edit the prices and templates of their own publisher. Preparing all this works while the offers flag is off.
import mongoose from 'mongoose';
import AdminAudit from '../models/adminAudit.js';
import Genre from '../models/genre.js';
import Publisher from '../models/publisher.js';
import PublisherPriceTable from '../models/publisherPriceTable.js';
import User from '../models/user.js';
import { featureEnabled } from '../config/environment.js';
import { COVERS, DEAL_TYPES, INNER_COLORS, PAPERS, PUBLISHER_LIMITS as LIMITS, TRIM_SIZES } from '../config/publishing.js';
import { requireAdmin } from '../utils/adminAccess.js';
import { normalizeSessionCover } from '../utils/sessionCover.js';
import { usernameKey } from '../utils/usernamePolicy.js';
import { fail, id, int, page as pageNumber, text, transact } from '../utils/serviceGuards.js';
import { screenFields } from './moderation/screening.js';
import { notifyUser } from './notificationService.js';
import { requirePublisher } from './publisherService.js';

const PAGE_SIZE = 20;
const DAY = 86400000;
export const requireOffersOpen = () => { if (!featureEnabled('publisherOffers')) throw fail('Yayınevi görüşmeleri henüz açık değil.', 'FEATURE_DISABLED'); };

// ── Reading ─────────────────────────────────────────────────────────

/** What is missing before authors can see this publisher. */
export const setupNeeded = publisher => [
  !publisher.isPartner && 'PARTNERSHIP', !publisher.isActive && 'ACTIVE',
  !publisher.dealTemplates.some(template => template.type === 'TRADITIONAL') && 'TRADITIONAL_TEMPLATE', !publisher.memberIds.length && 'MEMBER',
].filter(Boolean);
export const isOpenToAuthors = publisher => Boolean(publisher) && !setupNeeded(publisher).length;

export const latestPriceTable = (publisherId, session = null) => PublisherPriceTable.findOne({ publisherId }).sort({ version: -1 }).session(session).lean().exec();
export const isExpired = (table, now = new Date()) => !table || table.validUntil <= now;

const templateView = template => ({ id: String(template._id), type: template.type, title: template.title, summary: template.summary, royaltyPercent: template.royaltyPercent, authorCostPercent: template.authorCostPercent });
export const templatesOf = publisher => publisher.dealTemplates.map(templateView);
const priceTableView = (table, now) => table && { version: table.version, updatedAt: table.createdAt, validUntil: table.validUntil, expired: isExpired(table, now), rows: table.rows };

/** What an author may see: no members, no contract, no fee, and no prices outside an estimate. */
export function publisherCard(publisher) {
  return { id: publisher.id, name: publisher.name, shortName: publisher.shortName, logoUrl: publisher.logoUrl, intro: publisher.intro,
    genreIds: publisher.genreIds.map(String), interestThreshold: publisher.interestThreshold, responseDays: publisher.responseDays, dealTemplates: templatesOf(publisher) };
}

async function managed(publisher, { admin = false, now = new Date() } = {}) {
  const [members, table] = await Promise.all([
    User.find({ _id: { $in: publisher.memberIds }, isDeleted: false }).select('username fullName').lean().exec(), latestPriceTable(publisher._id),
  ]);
  return { ...publisherCard(publisher), isPartner: publisher.isPartner, isActive: publisher.isActive, setupNeeded: setupNeeded(publisher),
    members: members.map(member => ({ username: member.username, fullName: member.fullName })), priceTable: priceTableView(table, now),
    contractVersion: admin ? publisher.contractVersion : null, successFeeRule: admin ? publisher.successFeeRule : null };
}

/** The signed-in member's publisher. Without one, or while it is switched off, a PUBLISHER account sees no request and no book. */
export async function requireMembership(context) {
  const user = await requirePublisher(context);
  const publisher = await Publisher.findOne({ memberIds: user._id }).exec();
  if (!publisher) throw fail('Hesabın henüz bir yayınevine bağlı değil. Betik yöneticisiyle görüş.', 'PUBLISHER_REQUIRED');
  if (!publisher.isActive) throw fail('Yayınevi kaydı şu anda kapalı.', 'PUBLISHER_CLOSED');
  return { user, publisher };
}
export async function myPublisher(context) {
  const user = await requirePublisher(context);
  const publisher = await Publisher.findOne({ memberIds: user._id }).exec();
  return publisher && managed(publisher);
}
export async function adminPublishers(context, { page = 1 } = {}) {
  await requireAdmin(context); pageNumber(page);
  const [items, total] = await Promise.all([Publisher.find().sort({ isActive: -1, name: 1, _id: 1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).exec(), Publisher.countDocuments().exec()]);
  return { items: await Promise.all(items.map(item => managed(item, { admin: true }))), total, page, totalPages: Math.ceil(total / PAGE_SIZE) };
}
export async function adminPriceTable(context, { publisherId }, { now = new Date() } = {}) {
  await requireAdmin(context);
  return priceTableView(await latestPriceTable(id(publisherId)), now);
}
/** Sends a notice to every member. */
export const notifyMembers = (publisher, notification, actorId) => Promise.all(publisher.memberIds.map(memberId => notifyUser(memberId, 'offerUpdate', notification, actorId)));

// ── Partners (administrators) ───────────────────────────────────────

const percent = (value, label, min = 0) => {
  if (!Number.isFinite(value) || value < min || value > 100 || Math.round(value * 10) !== value * 10) throw fail(`${label}: ${min}–100 arası, en çok bir ondalıklı sayı gerekli.`);
  return value;
};
function feeRule(rule) {
  if (!rule) return null;
  if (rule.kind === 'FIXED') return { kind: 'FIXED', amountMinor: int(rule.amountMinor, 'Başarı payı tutarı (kuruş)', 1), chargeAuthorFunded: rule.chargeAuthorFunded === true };
  return { kind: 'PERCENT_OF_FIRST_PRINT', percent: percent(rule.percent, 'Başarı payı yüzdesi', 0.1), chargeAuthorFunded: rule.chargeAuthorFunded === true };
}
async function membersFrom(usernames, session) {
  if (usernames.length > LIMITS.members) throw fail(`Bir yayınevine en çok ${LIMITS.members} üye eklenebilir.`);
  const names = usernames.map(name => text(name, 'Kullanıcı adı', 1, 60).replace(/^@/, ''));
  const users = await User.find({ $or: names.flatMap(name => [{ username: name }, { usernameKey: usernameKey(name) }]).concat({ _id: null }), isDeleted: false, isActive: { $ne: false } })
    .select('username usernameKey role').session(session).lean().exec();
  return names.map(name => {
    const user = users.find(item => item.username === name) || users.find(item => item.usernameKey === usernameKey(name));
    if (!user) throw fail(`"${name}" adıyla açık bir hesap bulunamadı.`, 'NOT_FOUND');
    if (user.role !== 'PUBLISHER') throw fail(`"${name}" hesabının rolü yayınevi değil. Önce kullanıcı yönetiminden rolünü değiştir.`, 'CONFLICT');
    return String(user._id);
  });
}
const duplicate = error => {
  if (error?.code !== 11000) throw error;
  throw fail(/memberIds/.test(error.message) ? 'Üyelerden biri başka bir yayınevine bağlı.' : 'Bu kısa ad başka bir yayınevinde kullanılıyor.', 'CONFLICT');
};

/** Creates a publisher, or changes the given fields of an existing one. */
export async function savePublisher(context, { id: publisherId, input, reason }) {
  reason = text(reason, 'Gerekçe', 5, 500);
  await Promise.all([AdminAudit.init(), Publisher.init()]);
  const values = {}, given = key => input[key] !== undefined && input[key] !== null;
  if (given('name')) values.name = text(input.name, 'Ad', 2, 120);
  if (given('shortName')) { values.shortName = text(input.shortName, 'Kısa ad', 2, 40); values.shortNameKey = usernameKey(values.shortName); }
  if (given('intro')) values.intro = text(input.intro, 'Tanıtım', 0, 1500);
  if (given('logoUrl')) values.logoUrl = input.logoUrl ? normalizeLogo(input.logoUrl) : '';
  if (given('interestThreshold')) values.interestThreshold = int(input.interestThreshold, 'İlgi eşiği', ...LIMITS.threshold);
  if (given('responseDays')) values.responseDays = int(input.responseDays, 'Yanıt süresi (gün)', ...LIMITS.responseDays);
  if (given('contractVersion')) values.contractVersion = text(input.contractVersion, 'Sözleşme sürümü', 0, 40);
  for (const key of ['isPartner', 'isActive']) if (given(key)) values[key] = input[key];
  if (input.successFeeRule !== undefined) values.successFeeRule = feeRule(input.successFeeRule);
  if (given('genreIds')) values.genreIds = [...new Set(input.genreIds.map(value => String(id(value))))];
  // A publisher's own texts are about a company: only the word check applies, not the one for personal details.
  screenFields({ name: values.name, shortName: values.shortName, intro: values.intro }, { lexiconOnly: ['name', 'shortName', 'intro'] });
  const saved = await transact(async session => {
    const admin = await requireAdmin(context, session);
    if (values.genreIds && await Genre.countDocuments({ _id: { $in: values.genreIds } }).session(session) !== values.genreIds.length) throw fail('Seçilen türlerden biri bulunamadı.');
    if (given('memberUsernames')) values.memberIds = [...new Set(await membersFrom(input.memberUsernames, session))];
    const publisher = publisherId ? await Publisher.findById(id(publisherId)).session(session).exec() : new Publisher();
    if (!publisher) throw fail('Yayınevi bulunamadı.', 'NOT_FOUND');
    if (!publisherId && !(values.name && values.shortName)) throw fail('Ad ve kısa ad gerekli.');
    publisher.set(values);
    if (publisher.isPartner && !publisher.contractVersion) throw fail('Ortak yayınevi için imzalanan sözleşmenin sürümünü gir.');
    const fields = publisher.modifiedPaths().filter(path => !path.includes('.') && Object.hasOwn(values, path) && path !== 'shortNameKey');
    await publisher.save({ session });
    await AdminAudit.create([{ actorId: admin._id, resource: 'Publisher', recordId: publisher.id, action: publisherId ? 'PUBLISHER_UPDATE' : 'PUBLISHER_CREATE', reason, fields }], { session });
    return publisher;
  }).catch(duplicate);
  return managed(await Publisher.findById(saved._id).exec(), { admin: true });
}
function normalizeLogo(value) {
  try { return normalizeSessionCover(value); } catch { throw fail('Logoyu görsel yükleme alanından ekle.'); }
}

// ── Prices and templates (members, or an administrator for any publisher) ──

/** The publisher being edited, and the administrator when it is not one's own. */
async function editable(context, publisherId, session = null) {
  if (!publisherId) return { ...await requireMembership(context), admin: null };
  const admin = await requireAdmin(context, session);
  const publisher = await Publisher.findById(id(publisherId)).session(session).exec();
  if (!publisher) throw fail('Yayınevi bulunamadı.', 'NOT_FOUND');
  return { user: admin, publisher, admin };
}
const audited = (admin, publisher, action, fields, reason, session) => admin && AdminAudit.create([{ actorId: admin._id, resource: 'Publisher', recordId: publisher.id, action, reason: text(reason, 'Gerekçe', 5, 500), fields }], { session });

function rowsFrom(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > LIMITS.rows) throw fail(`Fiyat tablosunda 1–${LIMITS.rows} satır olmalı.`);
  const checked = rows.map((row, index) => {
    const at = `${index + 1}. satır`;
    for (const [key, values] of [['size', TRIM_SIZES], ['paper', PAPERS], ['cover', COVERS], ['innerColor', INNER_COLORS]]) if (!Object.hasOwn(values, row[key])) throw fail(`${at}: geçerli bir seçim yap.`);
    int(row.pagesMin, `${at}, en az sayfa`, ...LIMITS.pages); int(row.pagesMax, `${at}, en çok sayfa`, row.pagesMin, LIMITS.pages[1]);
    if (!row.tiers.length || row.tiers.length > LIMITS.tiers) throw fail(`${at}: 1–${LIMITS.tiers} adet basamağı gerekli.`);
    const tiers = row.tiers.map(tier => {
      int(tier.quantity, `${at}, adet`, ...LIMITS.quantity); int(tier.unitMinor, `${at}, birim fiyat (kuruş)`, 1, 10000000);
      return { quantity: tier.quantity, unitMinor: tier.unitMinor, totalMinor: tier.quantity * tier.unitMinor };
    }).sort((a, b) => a.quantity - b.quantity);
    if (new Set(tiers.map(tier => tier.quantity)).size !== tiers.length) throw fail(`${at}: aynı adet iki kez yazılmış.`);
    return { size: row.size, pagesMin: row.pagesMin, pagesMax: row.pagesMax, paper: row.paper, cover: row.cover, innerColor: row.innerColor, tiers };
  });
  // Two prices for the same book would make the estimate depend on the order of the rows.
  checked.forEach((row, index) => checked.slice(0, index).forEach((other, before) => {
    if (['size', 'paper', 'cover', 'innerColor'].every(key => row[key] === other[key]) && row.pagesMin <= other.pagesMax && other.pagesMin <= row.pagesMax) throw fail(`${before + 1}. ve ${index + 1}. satırların sayfa aralıkları çakışıyor.`);
  }));
  return checked;
}

/** Saves a new version. `baseVersion` is the version the editor started from, 0 for the first one. */
export async function savePriceTable(context, { publisherId, baseVersion, validUntil, rows, reason }, { now = new Date() } = {}) {
  const checked = rowsFrom(rows), until = new Date(validUntil);
  if (!(until > now) || until - now > LIMITS.priceTableDays * DAY) throw fail('Geçerlilik tarihi bugünden sonra ve en çok bir yıl içinde olmalı.');
  await Promise.all([PublisherPriceTable.init(), AdminAudit.init()]);
  const outdated = () => fail('Fiyat tablosu bu sırada değişti. Sayfayı yenileyip yeniden dene.', 'CONFLICT');
  return transact(async session => {
    const { user, publisher, admin } = await editable(context, publisherId, session);
    const latest = await latestPriceTable(publisher._id, session);
    if ((latest?.version || 0) !== baseVersion) throw outdated();
    const [table] = await PublisherPriceTable.create([{ publisherId: publisher._id, version: baseVersion + 1, validUntil: until, rows: checked, savedBy: user._id }], { session });
    await audited(admin, publisher, 'PUBLISHER_PRICES', ['priceTable'], reason, session);
    return priceTableView(table.toObject(), now);
  }).catch(error => { throw error.code === 11000 ? outdated() : error; });
}

/** Replaces the deal templates. One of them must be a deal in which the publisher pays for the printing. */
export async function saveDealTemplates(context, { publisherId, templates, reason }) {
  if (!Array.isArray(templates) || templates.length > LIMITS.templates) throw fail(`En çok ${LIMITS.templates} anlaşma şablonu eklenebilir.`);
  const checked = templates.map(template => {
    if (!Object.hasOwn(DEAL_TYPES, template.type)) throw fail('Geçerli bir anlaşma türü seç.');
    const cost = template.type === 'TRADITIONAL' ? 0 : percent(template.authorCostPercent, 'Yazarın masraf payı', 1);
    if (template.type === 'CO_PUBLISHING' && cost > 99) throw fail('Ortak yayında yazarın masraf payı en çok yüzde 99 olabilir.');
    return { ...(template.id && { _id: new mongoose.Types.ObjectId(String(id(template.id))) }), type: template.type, title: text(template.title, 'Şablon adı', 2, 80),
      summary: text(template.summary || '', 'Şablon açıklaması', 0, 600), royaltyPercent: percent(template.royaltyPercent, 'Telif oranı'), authorCostPercent: cost };
  });
  if (!checked.some(template => template.type === 'TRADITIONAL')) throw fail('En az bir "Yayınevi masrafı üstlenir" şablonu olmalı.', 'TRADITIONAL_REQUIRED');
  for (const { title, summary } of checked) screenFields({ title, summary }, { lexiconOnly: ['title', 'summary'] });
  await Promise.all([AdminAudit.init(), Publisher.init()]);
  return transact(async session => {
    const { publisher, admin } = await editable(context, publisherId, session);
    const updated = await Publisher.findOneAndUpdate({ _id: publisher._id }, { $set: { dealTemplates: checked }, $inc: { __v: 1 } }, { returnDocument: 'after', session, runValidators: true }).exec();
    await audited(admin, publisher, 'PUBLISHER_TEMPLATES', ['dealTemplates'], reason, session);
    return templatesOf(updated);
  });
}
