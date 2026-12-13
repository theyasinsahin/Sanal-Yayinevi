import mongoose from 'mongoose';
import { ApolloServer } from '@apollo/server';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase, getTestDatabaseUri } from './db.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readdir, readFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Book from '../src/models/book.js';
import Genre from '../src/models/genre.js';
import Term from '../src/models/classificationTerm.js';
import User from '../src/models/user.js';
import Chapter from '../src/models/chapter.js';
import Preference from '../src/models/userPreference.js';
import { validateClassification, seedClassification, normalizeTag, searchTags, previewClassificationReference } from '../src/services/classificationService.js';
import { migrateClassification, rollbackClassification } from '../src/services/classificationMigration.js';
import { getBookFeed } from '../src/services/bookCatalogService.js';

let api, author, input;
beforeAll(async () => { await connect(); api = new ApolloServer({ schema }); await api.start(); });
afterAll(async () => { await api.stop(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => {
  await seedClassification(); await Term.init();
  author = await User.create({ username: 'writer', fullName: 'Writer', email: 'writer@example.test', password: 'test' });
  input = { formatId: String((await Term.findOne({ kind: 'FORMAT', slug: 'roman' }))._id), genreIds: [String((await Genre.findOne({ slug: 'fantastik' }))._id)], tags: [], narrativeFeatureIds: [], contentWarningIds: [] };
});
const execute = async (query, variables, user = author) => (await api.executeOperation({ query, variables }, { contextValue: { user, Book } })).body.singleResult;
test('all initial options exist and genres are grouped independently from formats', async () => {
  const result = await execute('{ getClassificationOptions { formats { slug } genres { slug group } narrativeFeatures { slug } targetAudiences { slug } contentWarnings { slug } } }');
  expect(result.errors).toBeUndefined();
  const options = result.data.getClassificationOptions;
  expect(options.formats).toHaveLength(27); expect(options.genres).toHaveLength(46); expect(options.narrativeFeatures).toHaveLength(46);
  expect(options.formats.map(item => item.slug)).toEqual(expect.arrayContaining(['resimli-kitap', 'etkinlik-kitabi', 'rehber', 'atlas', 'fotograf-kitabi']));
  expect(options.narrativeFeatures.map(item => item.slug)).toEqual(expect.arrayContaining(['cerceve-anlati', 'bilinc-akisi', 'gorsel-anlatim']));
  expect(options.genres.some(genre => genre.slug === 'roman')).toBe(false);
  expect(new Set(options.genres.map(genre => genre.group))).toEqual(new Set(['FICTION', 'KNOWLEDGE']));
});
test('create and edit flow stores references and requires ownership', async () => {
  const result = await execute('mutation($c: ClassificationInput!) { createBook(title:"New work",description:"Description",imageUrl:"",classification:$c) { id format { slug } genres { slug } classificationStatus } }', { c: input });
  expect(result.errors).toBeUndefined(); expect(result.data.createBook.format.slug).toBe('roman');
  const id = result.data.createBook.id;
  const query = 'mutation($id:ID!,$c:ClassificationInput!){updateBookClassification(bookId:$id,classification:$c){id tags genres{slug}}}';
  const updated = await execute(query, { id, c: { ...input, tags: ['Yapay Zekâ'] } });
  expect(updated.errors).toBeUndefined(); expect(updated.data.updateBookClassification.tags).toEqual(['Yapay Zekâ']);
  const denied = await execute(query, { id, c: input }, { _id: new mongoose.Types.ObjectId() });
  expect(denied.errors[0].message).toContain('yetkiniz');
  const anonymous = await execute(query, { id, c: input }, null);
  expect(anonymous.errors[0].message).toContain('Giriş');
});
test('classification validates cardinality, duplicate IDs, inactive and mismatched terms', async () => {
  const genres = await Genre.find().limit(4);
  for (const patch of [
    { formatId: null }, { genreIds: [] }, { genreIds: genres.map(item => String(item._id)) },
    { genreIds: [input.genreIds[0], input.genreIds[0]] }, { genreIds: [String(new mongoose.Types.ObjectId())] },
    { narrativeFeatureIds: [input.formatId] }, { tags: Array.from({ length: 9 }, (_, i) => `Tag ${i}`) },
    { tags: ['Yapay Zekâ', ' yapay   zekâ '] },
  ]) await expect(validateClassification({ ...input, ...patch }, author._id)).rejects.toThrow();
  await Genre.updateOne({ _id: input.genreIds[0] }, { isActive: false });
  await expect(validateClassification(input, author._id)).rejects.toThrow();
});
test('Turkish tags preserve display names, normalize case and spaces, and cannot bypass moderation', async () => {
  const first = await validateClassification({ ...input, tags: ['  İhanet   ve Işık '] }, author._id);
  const second = await validateClassification({ ...input, tags: ['ihanet ve ışık'] }, author._id);
  expect(String(first.tagIds[0])).toBe(String(second.tagIds[0]));
  expect((await Term.findById(first.tagIds[0])).name).toBe('İhanet ve Işık');
  expect(normalizeTag('Öykü')).toMatchObject({ normalizedName: 'öykü' });
  await Term.updateOne({ _id: first.tagIds[0] }, { isActive: false });
  await expect(validateClassification({ ...input, tags: ['ihanet ve ışık'] }, author._id)).rejects.toThrow('kapatılmış');
});
test('tag search reports how many readable digital books use each tag, most used first', async () => {
  const popular = await validateClassification({ ...input, tags: ['Büyücü'] }, author._id);
  const rare = await validateClassification({ ...input, tags: ['Büyü'] }, author._id);
  await Book.create({ title: 'Published', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', ...popular });
  await Book.create({ title: 'Legacy public', authorId: author._id, status: 'COMPLETED', ...popular });
  // Drafts, deleted books and printed catalogue records do not count.
  await Book.create({ title: 'Draft', authorId: author._id, status: 'DRAFT', digitalStatus: 'DRAFT', ...popular, tagIds: [...popular.tagIds, ...rare.tagIds] });
  await Book.create({ title: 'Deleted', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', isDeleted: true, ...rare });
  await Book.create({ title: 'Printed', authorId: author._id, kind: 'PRINTED', status: 'PUBLISHED', ...rare });
  const result = await execute('query($s:String){ searchClassificationTags(search:$s) { id name usageCount } }', { s: 'bü' });
  expect(result.errors).toBeUndefined();
  expect(result.data.searchClassificationTags).toEqual([
    { id: String(popular.tagIds[0]), name: 'Büyücü', usageCount: 2 },
    { id: String(rare.tagIds[0]), name: 'Büyü', usageCount: 0 },
  ]);
  expect(await searchTags('zzz')).toEqual([]);
});
test('an empty tag search suggests starter tags first, then the most used ones', async () => {
  const empty = await searchTags('');
  expect(empty).toHaveLength(12);
  expect(empty.map(tag => tag.name)).toContain('İlk Aşk');
  const valid = await validateClassification({ ...input, tags: ['Büyücü'] }, author._id);
  await Book.create({ title: 'Published', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', ...valid });
  const after = await searchTags('');
  expect(after[0]).toMatchObject({ name: 'Büyücü', usageCount: 1 });
  expect(after).toHaveLength(12);
  expect(after.filter(tag => tag.name === 'Büyücü')).toHaveLength(1);
  const result = await execute('query($s:String){ searchClassificationTags(search:$s) { name } }', { s: '' });
  expect(result.errors).toBeUndefined();
  expect(result.data.searchClassificationTags).toHaveLength(12);
});
test('multiple catalog filters use AND across dimensions and OR inside a dimension', async () => {
  const feature = await Term.findOne({ kind: 'FEATURE', slug: 'seri-kurgu' });
  const valid = await validateClassification({ ...input, narrativeFeatureIds: [String(feature._id)], tags: ['Büyü'] }, author._id);
  await Book.create({ title: 'Match', authorId: author._id, status: 'WRITING', ...valid });
  await Book.create({ title: 'Other', authorId: author._id, status: 'WRITING', ...valid, narrativeFeatureIds: [] });
  const tag = await Term.findById(valid.tagIds[0]);
  const result = await getBookFeed({ classification: { formats: ['roman'], genres: ['fantastik', 'gizem'], features: ['seri-kurgu'], tags: [tag.slug] } });
  expect(result.books.map(book => book.title)).toEqual(['Match']);
  expect((await getBookFeed({ classification: null })).books).toHaveLength(2);
  expect((await getBookFeed({ classification: { formats: ['siir'], genres: ['fantastik'] } })).books).toEqual([]);
});
test('migration dry run is read only; apply is repeatable and rollback preserves unrelated content', async () => {
  const oldGenre = await Genre.create({ name: 'Roman', slug: 'roman' });
  const book = await Book.create({ title: 'Legacy', authorId: author._id, genreId: oldGenre._id, tags: ['Büyü', ' büyü ', 'bad!'], status: 'WRITING', stats: { likes: 7 }, comments: [new mongoose.Types.ObjectId()] });
  const chapter = await Chapter.create({ bookId: book._id, authorId: author._id, title: 'One', content: '<p>Original words</p>' });
  await Preference.create({ userId: author._id, preferredGenres: [oldGenre._id], onboardingCompleted: true });
  const before = await Book.findById(book._id).lean();
  const dry = await migrateClassification();
  expect(dry.dryRun).toBe(true); expect(dry.books[0].mapping).toEqual(['FORMAT', 'roman']);
  expect((await Book.findById(book._id)).classificationVersion).toBeUndefined();
  const applied = await migrateClassification({ apply: true });
  expect(applied.applied).toBeGreaterThan(0);
  const migrated = await Book.findById(book._id);
  expect(migrated.formatId).toBeTruthy(); expect(migrated.genreIds).toHaveLength(0);
  expect(migrated.classificationStatus).toBe('NEEDS_REVIEW'); expect(migrated.tags).toEqual(before.tags);
  expect(migrated.stats.likes).toBe(7); expect(migrated.comments.map(String)).toEqual(before.comments.map(String));
  expect((await Chapter.findById(chapter._id)).content).toBe('<p>Original words</p>');
  expect((await migrateClassification({ apply: true })).applied).toBe(0);
  const rolled = await rollbackClassification(); expect(rolled.conflicts).toEqual([]);
  const restored = await Book.findById(book._id).lean();
  expect(restored.genreId).toEqual(before.genreId); expect(restored.classificationVersion).toBeUndefined();
});
test('migration never guesses a format and rollback skips author reclassification', async () => {
  const old = await Genre.create({ name: 'Aşk', slug: 'ask' });
  const book = await Book.create({ title: 'Legacy topic', authorId: author._id, genreId: old._id });
  await migrateClassification({ apply: true });
  expect((await Book.findById(book._id)).formatId).toBeNull();
  await Book.updateOne({ _id: book._id }, await validateClassification(input, author._id));
  expect((await rollbackClassification()).conflicts).toContain(String(book._id));
});

test('bootstrap preserves existing stable codes and reports conflicting legacy codes before writing works', async () => {
  await Genre.updateOne({ slug: 'fantastik' }, { slug: 'eski-fantastik' });
  const before = await Book.create({ title: 'Unchanged', authorId: author._id });
  const report = await migrateClassification();
  expect(report.seedConflicts).toContainEqual(expect.objectContaining({ name: 'Fantastik', existingCode: 'eski-fantastik', proposedCode: 'fantastik' }));
  await expect(migrateClassification({ apply: true })).rejects.toThrow('kodu çakışması');
  expect((await Genre.findOne({ name: 'Fantastik' })).slug).toBe('eski-fantastik');
  expect((await Book.findById(before._id)).classificationVersion).toBeUndefined();
});

test('the default migration CLI creates only a report, with no database writes or implicit indexes', async () => {
  const uri = getTestDatabaseUri('classification_dry_run');
  const isolated = await mongoose.createConnection(uri, { autoIndex: false, autoCreate: false }).asPromise();
  const directory = await mkdtemp(join(tmpdir(), 'betik-classification-'));
  try {
    const original = { _id: new mongoose.Types.ObjectId(), title: 'Untouched source', tags: ['Büyü'] };
    await isolated.collection('books').insertOne(original);
    const beforeCollections = await isolated.db.listCollections().toArray();
    const beforeIndexes = await isolated.collection('books').indexes();
    const script = fileURLToPath(new URL('../src/scripts/migrateClassification.js', import.meta.url));
    await promisify(execFile)(process.execPath, [script], { cwd: directory, env: { ...process.env, MONGO_URI: uri, MONGODB_URI: uri }, timeout: 30000 });
    const files = await readdir(directory);
    expect(files).toHaveLength(1);
    const report = JSON.parse(await readFile(join(directory, files[0]), 'utf8'));
    expect(report.dryRun).toBe(true); expect(report.books).toHaveLength(1);
    expect(await isolated.collection('books').findOne({ _id: original._id })).toEqual(original);
    expect((await isolated.db.listCollections().toArray()).map(item => item.name).sort()).toEqual(beforeCollections.map(item => item.name).sort());
    expect(await isolated.collection('books').indexes()).toEqual(beforeIndexes);
  } finally {
    await isolated.close();
    for (const file of await readdir(directory)) if (/^classification-report-\d+\.json$/.test(file)) await unlink(join(directory, file));
    await rmdir(directory);
  }
}, 40000);

describe('reference data for audiences and the Tarif genre', () => {
  const audiences = async () => (await Term.find({ kind: 'AUDIENCE' }).sort({ sortOrder: 1 }).lean()).map(term => [term.slug, term.name]);
  test('audiences come in the agreed order and Tarif is a knowledge genre', async () => {
    expect(await audiences()).toEqual([['cocuk', 'Çocuk'], ['cocuk-genc', 'Çocuk–Genç'], ['genc', 'Genç'], ['genc-yetiskin', 'Genç Yetişkin'], ['yetiskin', 'Yetişkin'], ['genel-okur', 'Herkes']]);
    expect(await Genre.findOne({ slug: 'tarif' }).lean()).toMatchObject({ name: 'Tarif', group: 'KNOWLEDGE', isActive: true });
  });

  test('an older database is brought up to date, books keep their audience, and running again changes nothing', async () => {
    const old = await Term.findOne({ kind: 'AUDIENCE', slug: 'genel-okur' });
    await Term.deleteMany({ kind: 'AUDIENCE', slug: { $in: ['cocuk-genc', 'genc-yetiskin'] } });
    await Genre.deleteOne({ slug: 'tarif' });
    await Term.updateOne({ _id: old._id }, { name: 'Genel Okur', sortOrder: 3 });
    const book = await Book.create({ title: 'Eski', authorId: author._id, status: 'WRITING', description: 'x', targetAudienceId: old._id });
    const plan = await previewClassificationReference();
    expect(plan.map(change => `${change.action}:${change.slug}`)).toEqual(expect.arrayContaining(['create:cocuk-genc', 'create:genc-yetiskin', 'rename:genel-okur', 'reorder:genel-okur', 'create:tarif']));
    expect(await Term.countDocuments({ kind: 'AUDIENCE' })).toBe(4);
    await seedClassification();
    expect((await audiences()).map(([slug]) => slug)).toEqual(['cocuk', 'cocuk-genc', 'genc', 'genc-yetiskin', 'yetiskin', 'genel-okur']);
    expect((await Term.findById(old._id)).name).toBe('Herkes');
    expect(String((await Book.findById(book._id)).targetAudienceId)).toBe(String(old._id));
    expect(await previewClassificationReference()).toEqual([]);
  });

  test('a name an administrator chose for an audience is not overwritten', async () => {
    await Term.updateOne({ kind: 'AUDIENCE', slug: 'genel-okur' }, { name: 'Tüm Okurlar' });
    await seedClassification();
    expect((await Term.findOne({ kind: 'AUDIENCE', slug: 'genel-okur' })).name).toBe('Tüm Okurlar');
  });
});
