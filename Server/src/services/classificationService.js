import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import Book from '../models/book.js';
import Genre from '../models/genre.js';
import Term from '../models/classificationTerm.js';
import { classificationSeed, starterTags } from '../data/classification.js';

export const classificationFields = ['formatId', 'genreIds', 'tagIds', 'narrativeFeatureIds', 'targetAudienceId', 'contentWarningIds', 'classificationStatus', 'classificationVersion'];
export function normalizeTag(value) {
  if (typeof value !== 'string') throw new Error('Etiket metin olmalıdır.');
  const name = value.normalize('NFC').replace(/\s+/gu, ' ').trim();
  if (name.length < 2 || name.length > 50 || !/^[\p{L}\p{N}\p{M} '#+.-]+$/u.test(name)) throw new Error('Etiketler 2–50 karakter olmalı; harf, rakam ve basit noktalama içermelidir.');
  return { name, normalizedName: name.toLocaleLowerCase('tr-TR') };
}
// "Genel Okur" became "Herkes"; only the untouched old name is renamed so an administrator's own wording stays.
const renamedAudiences = { 'genel-okur': 'Genel Okur' };

/** What `seedClassification` would change for audiences, the "Tarif" genre and the starter tags, without writing anything. */
export async function previewClassificationReference() {
  const changes = [];
  for (const [sortOrder, [slug, name]] of classificationSeed.AUDIENCE.entries()) {
    const term = await Term.findOne({ kind: 'AUDIENCE', slug }).lean();
    if (!term) changes.push({ action: 'create', kind: 'AUDIENCE', slug, name, sortOrder });
    else {
      if (term.sortOrder !== sortOrder) changes.push({ action: 'reorder', kind: 'AUDIENCE', slug, from: term.sortOrder, to: sortOrder });
      if (renamedAudiences[slug] && term.name === renamedAudiences[slug]) changes.push({ action: 'rename', kind: 'AUDIENCE', slug, from: term.name, to: name });
    }
  }
  const [slug, name] = classificationSeed.KNOWLEDGE.find(([code]) => code === 'tarif');
  const genre = await Genre.findOne({ $or: [{ slug }, { name }] }).lean();
  if (!genre) changes.push({ action: 'create', kind: 'GENRE', slug, name });
  else if (genre.slug !== slug) changes.push({ action: 'conflict', kind: 'GENRE', slug, name, existingSlug: genre.slug });
  const starters = starterTags.map(normalizeTag);
  const present = new Set((await Term.find({ kind: 'TAG', normalizedName: { $in: starters.map(tag => tag.normalizedName) } }).select('normalizedName').lean()).map(tag => tag.normalizedName));
  for (const tag of starters) if (!present.has(tag.normalizedName)) changes.push({ action: 'create', kind: 'TAG', slug: tagSlug(tag.normalizedName), name: tag.name });
  return changes;
}
const tagSlug = normalizedName => createHash('sha256').update(normalizedName).digest('hex');
/** Adds the starter tags that are missing. An existing tag with the same name (an author's, or one an administrator closed) is left as it is. */
async function seedStarterTags(now) {
  for (const tag of starterTags.map(normalizeTag)) {
    await Term.updateOne({ kind: 'TAG', normalizedName: tag.normalizedName }, { $setOnInsert: { kind: 'TAG', ...tag, slug: tagSlug(tag.normalizedName), isActive: true, createdAt: now, updatedAt: now } }, { upsert: true, timestamps: false });
  }
}
export async function seedClassification() {
  const now = new Date();
  for (const [kind, entries] of Object.entries(classificationSeed)) {
    for (const [sortOrder, [slug, name]] of entries.entries()) {
      if (['FICTION', 'KNOWLEDGE'].includes(kind)) {
        // Never overwrite an administrator's display name or inactive status.
        const existing = await Genre.findOne({ $or: [{ slug }, { name }] }).select('_id slug classificationVersion');
        if (existing && existing.slug !== slug) throw new Error(`Sınıflandırma kodu çakışması: ${name}. Mevcut kod değiştirilmedi; yönetici incelemesi gerekli.`);
        if (existing?.classificationVersion === 1) continue;
        await Genre.updateOne(existing ? { _id: existing._id } : { slug }, { $set: { slug, classificationVersion: 1, group: kind }, $setOnInsert: { name, isActive: true, sortOrder, hexColor: '#6b7280', createdAt: now, updatedAt: now } }, { upsert: true, timestamps: false });
      } else if (kind === 'AUDIENCE') {
        // Audience order matters in the menus, so it is kept in step with the list above on every run.
        await Term.updateOne({ kind, slug }, { $set: { sortOrder }, $setOnInsert: { kind, slug, name, isActive: true, createdAt: now, updatedAt: now } }, { upsert: true, timestamps: false });
        if (renamedAudiences[slug]) await Term.updateOne({ kind, slug, name: renamedAudiences[slug] }, { $set: { name } }, { timestamps: false });
      } else await Term.updateOne({ kind, slug }, { $setOnInsert: { kind, slug, name, isActive: true, sortOrder, createdAt: now, updatedAt: now } }, { upsert: true, timestamps: false });
    }
  }
  await Term.updateOne({ kind: 'WARNING', slug: 'istismar', isActive: { $ne: false } }, { $set: { isActive: false } });
  await seedStarterTags(now);
}
const ids = (values, min, max, label) => {
  if (!Array.isArray(values) || values.length < min || values.length > max || values.some(id => !mongoose.isObjectIdOrHexString(id)) || new Set(values.map(String)).size !== values.length) throw new Error(`${label}: ${min}–${max} farklı, geçerli seçim yapın.`);
  return values.map(String);
};
export async function validateClassification(input, userId, session = null) {
  if (!input || typeof input !== 'object') throw new Error('Eser sınıflandırmasını tamamlayın.');
  const format = ids([input.formatId], 1, 1, 'Eser biçimi');
  const genres = ids(input.genreIds, 1, 3, 'Tür ve konu');
  const features = ids(input.narrativeFeatureIds || [], 0, 32, 'Anlatım özellikleri');
  const warnings = ids(input.contentWarningIds || [], 0, 32, 'İçerik uyarıları');
  const audience = input.targetAudienceId ? ids([input.targetAudienceId], 1, 1, 'Hedef okur kitlesi') : [];
  if (!Array.isArray(input.tags || []) || (input.tags || []).length > 8) throw new Error('En fazla 8 etiket ekleyebilirsiniz.');
  const tags = (input.tags || []).map(normalizeTag);
  if (new Set(tags.map(tag => tag.normalizedName)).size !== tags.length) throw new Error('Aynı etiket birden fazla eklenemez.');
  const groups = [['FORMAT', format], ['FEATURE', features], ['WARNING', warnings], ['AUDIENCE', audience]];
  const [validGenres, terms, existingTags] = await Promise.all([
    Genre.countDocuments({ _id: { $in: genres }, isActive: true, classificationVersion: 1 }).session(session),
    Term.find({ _id: { $in: groups.flatMap(([, values]) => values) }, isActive: true, $nor: [{ kind: 'WARNING', slug: 'istismar' }] }).session(session).lean(),
    Term.find({ kind: 'TAG', normalizedName: { $in: tags.map(tag => tag.normalizedName) } }).session(session).lean(),
  ]);
  if (validGenres !== genres.length || groups.some(([kind, values]) => values.some(id => !terms.some(term => String(term._id) === id && term.kind === kind)))) throw new Error('Seçilen sınıflandırma bulunamadı, pasif veya yanlış alanda kullanıldı.');
  if (existingTags.some(tag => !tag.isActive)) throw new Error('Seçilen etiket kullanıma kapatılmış.');
  const newCount = tags.filter(tag => !existingTags.some(item => item.normalizedName === tag.normalizedName)).length;
  if (newCount) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await Term.countDocuments({ kind: 'TAG', createdBy: userId, createdAt: { $gte: since } }).session(session);
    if (recent + newCount > 50) throw new Error('24 saat içinde en fazla 50 yeni etiket oluşturabilirsiniz. Mevcut etiketleri seçebilirsiniz.');
  }
  const tagIds = [];
  for (const tag of tags) {
    let record = existingTags.find(item => item.normalizedName === tag.normalizedName);
    if (!record) {
      const slug = tagSlug(tag.normalizedName);
      try { record = await Term.findOneAndUpdate({ kind: 'TAG', normalizedName: tag.normalizedName }, { $setOnInsert: { ...tag, slug, createdBy: userId } }, { upsert: true, returnDocument: 'after', session, runValidators: true }); }
      catch (error) { if (error.code !== 11000 || session) throw error; record = await Term.findOne({ kind: 'TAG', normalizedName: tag.normalizedName }); }
      if (!record?.isActive) throw new Error('Seçilen etiket kullanıma kapatılmış.');
    }
    tagIds.push(record._id);
  }
  return { formatId: format[0], genreIds: genres, tagIds, narrativeFeatureIds: features, targetAudienceId: audience[0] || null, contentWarningIds: warnings, classificationStatus: 'COMPLETE', classificationVersion: 1 };
}
export async function getClassificationOptions() {
  const [terms, genres] = await Promise.all([
    Term.find({ isActive: true, kind: { $ne: 'TAG' }, $nor: [{ kind: 'WARNING', slug: 'istismar' }] }).sort({ sortOrder: 1, _id: 1 }),
    Genre.find({ isActive: true, classificationVersion: 1 }).sort({ group: 1, sortOrder: 1, _id: 1 }),
  ]);
  const of = kind => terms.filter(term => term.kind === kind);
  return { formats: of('FORMAT'), genres, narrativeFeatures: of('FEATURE'), targetAudiences: of('AUDIENCE'), contentWarnings: of('WARNING') };
}
/** Legacy `status` values that make a digital book readable when `digitalStatus` is not set yet. */
export const PUBLIC_BOOK_STATUSES = ['WRITING', 'COMPLETED', 'FUNDING', 'FUNDED', 'PUBLISHED'];
const POPULAR_TAG_LIMIT = 12;
/** How many readable digital books use each tag. Drafts and printed catalogue records do not inflate suggestions. */
async function tagUsage(ids) {
  const match = { isDeleted: false, kind: { $ne: 'PRINTED' }, $or: [
    { digitalStatus: 'PUBLISHED' }, { digitalStatus: null, status: { $in: PUBLIC_BOOK_STATUSES } },
  ] };
  if (ids) match.tagIds = { $in: ids };
  const counts = await Book.aggregate([
    { $match: match },
    { $unwind: '$tagIds' },
    ...(ids ? [{ $match: { tagIds: { $in: ids } } }] : []),
    { $group: { _id: '$tagIds', count: { $sum: 1 } } },
  ]);
  return new Map(counts.map(item => [String(item._id), item.count]));
}
const byUsage = (a, b) => b.usageCount - a.usageCount || a.normalizedName.localeCompare(b.normalizedName, 'tr');
/** Tags starting with `search`, most used first. With an empty search: the most used tags, topped up with starter tags. */
export async function searchTags(search = '') {
  search ??= '';
  if (typeof search !== 'string' || search.length > 50) throw new Error('Etiket araması en fazla 50 karakter olabilir.');
  const normalized = search.normalize('NFC').replace(/\s+/gu, ' ').trim().toLocaleLowerCase('tr-TR');
  if (!normalized) {
    const usage = await tagUsage(null);
    const used = [...usage.entries()].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([id]) => new mongoose.Types.ObjectId(id));
    const usedTags = await Term.find({ _id: { $in: used }, kind: 'TAG', isActive: true }).lean();
    const fill = Math.max(POPULAR_TAG_LIMIT - usedTags.length, 0);
    const starters = fill ? await Term.find({ kind: 'TAG', isActive: true, createdBy: null, normalizedName: { $in: starterTags.map(tag => tag.toLocaleLowerCase('tr-TR')) }, _id: { $nin: used } }).limit(fill).lean() : [];
    return [...usedTags, ...starters]
      .map(tag => ({ ...tag, id: String(tag._id), description: tag.description || '', usageCount: usage.get(String(tag._id)) || 0 }))
      .sort(byUsage)
      .slice(0, POPULAR_TAG_LIMIT);
  }
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tags = await Term.find({ kind: 'TAG', isActive: true, normalizedName: new RegExp(`^${escaped}`) }).sort({ normalizedName: 1 }).limit(20).lean();
  if (!tags.length) return [];
  const usage = await tagUsage(tags.map(tag => tag._id));
  return tags
    .map(tag => ({ ...tag, id: String(tag._id), description: tag.description || '', usageCount: usage.get(String(tag._id)) || 0 }))
    .sort(byUsage);
}
export async function classificationFilter(input = {}) {
  input ??= {};
  const filter = {};
  for (const [argument, field, kind] of [['formats', 'formatId', 'FORMAT'], ['features', 'narrativeFeatureIds', 'FEATURE'], ['audiences', 'targetAudienceId', 'AUDIENCE'], ['tags', 'tagIds', 'TAG']]) {
    const values = input[argument];
    if (!values?.length) continue;
    if (!Array.isArray(values) || values.length > 20 || values.some(code => typeof code !== 'string' || code.length > 100)) throw new Error('Geçersiz sınıflandırma filtresi.');
    const found = await Term.find({ kind, slug: { $in: values }, isActive: true }).select('_id').lean();
    filter[field] = { $in: found.map(term => term._id) };
  }
  if (input.genres?.length) {
    if (!Array.isArray(input.genres) || input.genres.length > 20 || input.genres.some(code => typeof code !== 'string' || code.length > 100)) throw new Error('Geçersiz tür filtresi.');
    const found = await Genre.find({ slug: { $in: input.genres }, isActive: true, classificationVersion: 1 }).select('_id').lean();
    filter.genreIds = { $in: found.map(genre => genre._id) };
  }
  return filter; // OR within each dimension, AND across dimensions.
}
