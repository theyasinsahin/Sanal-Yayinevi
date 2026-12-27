import { graphql } from 'graphql';
import express from 'express';
import jwt from 'jsonwebtoken';
import { once } from 'node:events';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription, DAY } from './subscriptionFixtures.js';
import AdminAudit from '../src/models/adminAudit.js';
import AiJob from '../src/models/aiJob.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import ModerationCase from '../src/models/moderationCase.js';
import NotebookCollection from '../src/models/notebookCollection.js';
import NotebookEntry from '../src/models/notebookEntry.js';
import Quote from '../src/models/quote.js';
import SharedHighlight from '../src/models/sharedHighlight.js';
import Subscription from '../src/models/subscription.js';
import notebookRoutes from '../src/routes/notebookRoutes.js';
import { resources } from '../src/services/adminResources.js';
import { notebookMarkdown } from '../src/services/notebookExport.js';
import { deleteQuote } from '../src/services/quoteService.js';
import { deleteSharedHighlight } from '../src/services/sharedHighlightService.js';
import { eraseLinkedRecords } from '../src/services/userService.js';

let author, reader, other, book, chapter, line, quote;
let server, base;
const secret = process.env.JWT_SECRET || 'notebook-test-secret-0123456789abcdef';
beforeAll(async () => {
  process.env.JWT_SECRET = secret; await connect();
  server = express().use('/api/notebook', notebookRoutes).listen(0, '127.0.0.1'); await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/notebook/export`;
}, 60000);
afterAll(async () => { server.close(); await closeDatabase(); });
afterEach(clearDatabase);
beforeEach(async () => {
  [author, reader, other] = [await member({ fullName: 'Selin Yazar' }), await member({ fullName: 'Deniz Okur' }), await member()];
  await subscription(reader, 'READER');
  book = await Book.create({ title: 'İzmir Geceleri', authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED' });
  chapter = await Chapter.create({ title: 'Liman', bookId: book._id, authorId: author._id, content: '<p>Gece uzundu.</p>' });
  line = await SharedHighlight.create({ chapterId: chapter._id, bookId: book._id, ownerId: reader._id, recipients: [], anchor: { paragraphIndex: 0, start: 0, end: 11, text: 'Gece uzundu', chapterRevision: 1 } });
  quote = await Quote.create({ text: 'Işık söndü', normalizedText: 'ışık söndü', visibility: 'PRIVATE', userId: reader._id, bookId: book._id, chapterId: chapter._id });
});
const run = async (source, variables, user = reader) => graphql({ schema, source, variableValues: variables, contextValue: { user } });
const data = async (...args) => { const result = await run(...args); expect(result.errors).toBeUndefined(); return result.data; };
const code = async (...args) => (await run(...args)).errors?.[0].extensions.code;
const open = (variables = {}, user = reader) => data(`query($search: String, $collectionId: ID, $source: NotebookSource, $page: Int) {
  notebook(search: $search, collectionId: $collectionId, source: $source, page: $page) { total size pages writable items { id source sourceId text note bookTitle authorName chapterTitle collectionIds } } }`, variables, user).then(result => result.notebook);
const SAVE = 'mutation($source: NotebookSource!, $sourceId: ID!, $note: String, $collectionIds: [ID!]) { saveNotebookEntry(source: $source, sourceId: $sourceId, note: $note, collectionIds: $collectionIds) { id note collectionIds text } }';
const save = (extra, user) => data(SAVE, { source: 'LINE', sourceId: line.id, ...extra }, user).then(result => result.saveNotebookEntry);
const collection = name => data('mutation($name: String!) { saveNotebookCollection(name: $name) { id name count } }', { name }).then(result => result.saveNotebookCollection);
const download = async (format, user = reader, extra = '') => {
  const response = await fetch(`${base}?format=${format}${extra}`, { headers: user ? { authorization: `Bearer ${jwt.sign({ userId: user.id, version: 0 }, secret, { expiresIn: '1h' })}` } : {} });
  return { status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) };
};
const endPackage = () => Subscription.updateMany({}, { $set: { status: 'EXPIRED', open: false, currentPeriodEnd: new Date(Date.now() - DAY) } });

test('the notebook gathers the member\'s own lines and quotes with their book, once', async () => {
  await Quote.create({ text: 'Başkasının', normalizedText: 'başkasının', userId: other._id, bookId: book._id });
  await Quote.create({ text: 'Yeniden paylaşım', normalizedText: 'x', userId: reader._id, bookId: book._id, isRepost: true });
  const [first] = await Promise.all([open(), open()]);
  expect(first).toMatchObject({ total: 2, size: 2, writable: true });
  expect(first.items.find(item => item.source === 'LINE')).toMatchObject({ text: 'Gece uzundu', bookTitle: 'İzmir Geceleri', authorName: 'Selin Yazar', chapterTitle: 'Liman', note: '', collectionIds: [] });
  await open();
  expect(await NotebookEntry.countDocuments()).toBe(2);
});

test('notes and collections, and the search over text, note and book in Turkish', async () => {
  const poems = await collection(' Gece   sözleri ');
  expect(poems).toMatchObject({ name: 'Gece sözleri', count: 0 });
  expect((await run('mutation { saveNotebookCollection(name: "GECE SÖZLERİ") { id } }')).errors[0].message).toContain('zaten var');
  expect(await save({ note: 'IŞIKLI bir şehir', collectionIds: [poems.id] })).toMatchObject({ note: 'IŞIKLI bir şehir', collectionIds: [poems.id] });
  // A field that is not sent stays as it is.
  expect(await save({ note: 'Yeni not' })).toMatchObject({ note: 'Yeni not', collectionIds: [poems.id] });
  await save({ note: 'IŞIKLI bir şehir' });
  expect((await open({ search: 'ışık' })).total).toBe(2);
  expect((await open({ search: 'izmir' })).total).toBe(2);
  expect((await open({ search: '.*' })).total).toBe(0);
  expect((await open({ collectionId: poems.id })).items.map(item => item.sourceId)).toEqual([line.id]);
  expect((await open({ source: 'QUOTE' })).items.map(item => item.sourceId)).toEqual([quote.id]);
  expect((await data('{ notebookCollections { name count } }')).notebookCollections).toEqual([{ name: 'Gece sözleri', count: 1 }]);
  await data('mutation($id: ID!) { deleteNotebookCollection(id: $id) { code } }', { id: poems.id });
  expect((await open()).items.find(item => item.source === 'LINE')).toMatchObject({ note: 'IŞIKLI bir şehir', collectionIds: [] });
});

test('nobody else reaches it, not even an administrator', async () => {
  await save({ note: 'Yalnız bana ait' });
  const [entry] = await NotebookEntry.find().lean(), admin = await member({ role: 'ADMIN' }), mine = await NotebookCollection.create({ ownerId: reader._id, name: 'Özel', key: 'özel' });
  for (const user of [other, author, admin]) {
    expect((await open({}, user)).total).toBe(0);
    expect(await code('mutation($id: ID!) { removeNotebookEntry(id: $id) { code } }', { id: String(entry._id) }, user)).toBe('NOT_FOUND');
    expect(await code('mutation($id: ID!) { deleteNotebookCollection(id: $id) { code } }', { id: mine.id }, user)).toBe('NOT_FOUND');
  }
  expect(await code(SAVE, { source: 'LINE', sourceId: line.id, note: 'x' }, admin)).toBe('NOT_FOUND');
  expect(await code(SAVE, { source: 'LINE', sourceId: line.id, collectionIds: [(await NotebookCollection.create({ ownerId: other._id, name: 'A', key: 'a' })).id] })).toBe('NOT_FOUND');
  expect([...resources.keys()].filter(name => /notebook/iu.test(name))).toEqual([]);
  expect((await run('{ notebook { total } }', {}, null)).errors[0].extensions.code).toBe('UNAUTHENTICATED');
});

test('only the gravest words are refused, and the refusal leaves no trace', async () => {
  expect((await save({ note: 'Bu karakter tam bir salak, ama sevdim. Numarası 0532 123 45 67.' })).note).toContain('0532');
  expect(await code(SAVE, { source: 'LINE', sourceId: line.id, note: 'Seni öldüreceğim orospu çocuğu' })).toBe('CONTENT_BLOCKED');
  expect(await Promise.all([ModerationCase, AiJob, AdminAudit].map(model => model.countDocuments()))).toEqual([0, 0, 0]);
  expect((await open()).items.find(item => item.source === 'LINE').note).toContain('salak');
  expect(await code(SAVE, { source: 'LINE', sourceId: line.id, note: 'a'.repeat(2001) })).toBe('BAD_USER_INPUT');
});

test('a line taken out stays out until it is saved again; a deleted source stays only with a note', async () => {
  const { id } = await save({ note: 'Not' });
  await data('mutation($id: ID!) { removeNotebookEntry(id: $id) { code } }', { id });
  expect((await open()).total).toBe(1);
  expect(await NotebookEntry.findById(id).lean()).toMatchObject({ removed: true, note: '', text: '–' });
  expect(await save({})).toMatchObject({ text: 'Gece uzundu', note: '' });
  await deleteSharedHighlight(reader._id, line.id);
  expect((await open()).total).toBe(1);
  await save({ source: 'QUOTE', sourceId: quote.id, note: 'Kalsın' });
  await deleteQuote(quote.id, reader._id);
  expect((await open()).items).toEqual([expect.objectContaining({ text: 'Işık söndü', note: 'Kalsın' })]);
  // The note can still be changed although the quote is gone.
  expect(await save({ source: 'QUOTE', sourceId: quote.id, note: 'Hâlâ burada' })).toMatchObject({ note: 'Hâlâ burada', text: 'Işık söndü' });
});

test('after the package it is read, exported and emptied, but not written', () => onSale(async () => {
  const { id } = await save({ note: 'Not' });
  await collection('Şiir');
  await endPackage();
  expect(await open()).toMatchObject({ writable: false, total: 1 });
  expect(await code(SAVE, { source: 'LINE', sourceId: line.id, note: 'x' })).toBe('ENTITLEMENT_REQUIRED');
  expect(await code('mutation { saveNotebookCollection(name: "Yeni") { id } }')).toBe('ENTITLEMENT_REQUIRED');
  expect((await download('md')).status).toBe(200);
  await data('mutation($id: ID!) { removeNotebookEntry(id: $id) { code } }', { id });
  expect((await open()).total).toBe(0);
}));

test('the export holds the lines and notes of the asking member only', async () => {
  await save({ note: 'Birinci satır\n- ikinci *satır*' });
  const markdown = await download('md');
  expect(markdown.headers).toMatchObject({ 'cache-control': 'no-store', 'content-type': 'text/markdown; charset=utf-8', 'content-disposition': 'attachment; filename="okur-defterim.md"' });
  expect(markdown.body.toString()).toBe('# Okur defterim\n\n## İzmir Geceleri\n\n*Selin Yazar*\n\n> Gece uzundu\n\n— Liman\n\nNotum: Birinci satır  \n\\- ikinci \\*satır\\*\n\n> Işık söndü\n\n— Liman\n');
  const pdf = await download('pdf');
  expect(pdf.headers['content-type']).toBe('application/pdf');
  expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
  expect((await download('md', other)).status).toBe(404);
  expect((await download('md', null)).status).toBe(401);
  expect((await download('exe')).status).toBe(400);
  expect((await download('md', reader, '&collectionId=000000000000000000000000')).status).toBe(404);
});

test('Markdown cannot be broken by what a member or an author wrote', () => {
  const file = notebookMarkdown({ title: '# x', books: [{ title: 'a\n# b', author: '<b>', entries: [{ text: '[link](http://x)', chapterTitle: '', note: '1. bir' }] }] }).toString();
  expect(file).toBe('# \\# x\n\n## a \\# b\n\n*\\<b\\>*\n\n> \\[link\\](http://x)\n\nNotum: 1. bir\n');
});

test('deleting the account erases the notebook', async () => {
  await save({ note: 'Not' }); await collection('Şiir');
  await eraseLinkedRecords(reader._id);
  expect(await NotebookEntry.countDocuments() + await NotebookCollection.countDocuments()).toBe(0);
});
