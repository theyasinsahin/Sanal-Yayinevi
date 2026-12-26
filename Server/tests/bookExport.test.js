import { once } from 'node:events';
import express from 'express';
import jwt from 'jsonwebtoken';
import { graphql } from 'graphql';
import { createCanvas } from '@napi-rs/canvas';
import { strFromU8, unzipSync } from 'fflate';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';
import Book from '../src/models/book.js';
import BookExport from '../src/models/bookExport.js';
import Chapter from '../src/models/chapter.js';
import Subscription from '../src/models/subscription.js';
import User from '../src/models/user.js';
import routes from '../src/routes/bookExportRoutes.js';
import { bookDocument, chapterDocument } from '../src/services/bookExport/document.js';
import { renderPdf } from '../src/services/bookExport/pdf.js';
import { requestBookExport, runQueuedExports } from '../src/services/bookExportService.js';

const picture = kind => `data:image/${kind};base64,${createCanvas(40, 20).toBuffer(`image/${kind}`).toString('base64')}`;
const plain = block => block.runs?.map(run => (run.break ? '\n' : run.text)).join('');

describe('the text of a chapter', () => {
  test('keeps styles, lists, quotes and scene breaks', async () => {
    const { blocks, omitted } = await chapterDocument('<p><br></p><h2>Şafak</h2><p>Bir &lt;3 <strong>ka<em>lın</em></strong></p><p><br></p><p><br></p><p class="ql-align-center">Orta<br>satır<br></p><blockquote>Alıntı</blockquote><ol><li>A</li><li class="ql-indent-1">a</li><li>B</li></ol><ul><li>C</li></ul><hr><p><br></p>');
    expect(blocks.map(block => [block.type, plain(block)])).toEqual([['heading', 'Şafak'], ['text', 'Bir <3 kalın'], ['gap', undefined], ['text', 'Orta\nsatır'], ['quote', 'Alıntı'], ['item', 'A'], ['item', 'a'], ['item', 'B'], ['item', 'C'], ['rule', undefined]]);
    expect(blocks[1].runs).toEqual([{ text: 'Bir <3 ' }, { text: 'ka', bold: true }, { text: 'lın', bold: true, italic: true }]);
    expect(blocks[3].align).toBe('center');
    expect(blocks.filter(block => block.type === 'item').map(block => [block.marker, block.level])).toEqual([['1.', 0], ['1.', 1], ['2.', 0], ['•', 0]]);
    expect(omitted).toBe(0);
  });

  test('takes pictures from the text itself and never from an address', async () => {
    const broken = `data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.from('bozuk dosya')]).toString('base64')}`;
    const { blocks, omitted } = await chapterDocument(`<p>Önce<img src="${picture('png')}">sonra</p><p><img src="${picture('webp')}"></p><p><img src="https://example.com/a.png"><img src="${broken}"></p>`);
    expect(blocks.filter(block => block.type === 'picture')).toEqual([expect.objectContaining({ width: 40, height: 20 }), expect.objectContaining({ width: 40, height: 20 })]);
    expect(blocks.filter(block => block.runs).map(plain)).toEqual(['Önce', 'sonra']);
    expect(omitted).toBe(2);
  });

  test('a PDF names the characters its font does not have, and survives very long words', async () => {
    const document = await bookDocument({ title: 'Kısa', author: 'Yazar', chapters: [{ title: '', content: `<p>Gülümsedi 😀 ve ${'uzun'.repeat(200)}</p>` }] });
    const { pages, missing, file } = await renderPdf(document);
    expect(missing).toEqual(['😀']);
    expect(pages).toBe(3);
    expect(file.subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('asking for a file', () => {
  let author, reader, book, server, base;
  const secret = 'synthetic-book-export-test-secret', before = process.env.JWT_SECRET;
  beforeAll(async () => {
    process.env.JWT_SECRET = secret; process.env.SUBSCRIPTIONS_ENABLED = 'true';
    await connect();
    server = express().use('/api/exports', routes).listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api/exports`;
  });
  afterAll(async () => {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    delete process.env.SUBSCRIPTIONS_ENABLED;
    if (before === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = before;
    await closeDatabase();
  });
  afterEach(async () => { await runQueuedExports(); await clearDatabase(); });
  beforeEach(async () => {
    [author, reader] = [await member({ fullName: 'Ayşe Yılmaz' }), await member()];
    await subscription(author, 'AUTHOR'); await subscription(reader, 'AUTHOR');
    book = await Book.create({ title: 'Işık & "Fener"/1', authorId: author._id, status: 'DRAFT', digitalStatus: 'DRAFT' });
    await Chapter.create([{ title: 'Birinci', bookId: book._id, authorId: author._id, content: '<p>Rüzgâr &amp; fıskiye.</p>', createdAt: new Date(1) }, { title: 'Notlarım', bookId: book._id, authorId: author._id, content: '<p>Kimse görmesin.</p>', isHidden: true, createdAt: new Date(2) }]);
  });
  const run = async (source, user, variableValues) => graphql({ schema, source, variableValues, contextValue: { user: user && await User.findById(user.id) } });
  const code = result => (result.errors?.[0].extensions.code ?? result.errors?.[0].message);
  const ask = (format = 'EPUB', user = author, includeHidden = false) => run('mutation($id: ID!, $format: BookExportFormat!, $hidden: Boolean) { requestBookExport(bookId: $id, format: $format, includeHidden: $hidden) { id state } }', user, { id: book.id, format, hidden: includeHidden });
  const files = async (user = author) => run('query($id: ID!) { bookExports(bookId: $id) { id format state failure includeHidden sizeBytes pages omittedPictures missingCharacters expiresAt } }', user, { id: book.id });
  const download = (id, user = author) => fetch(`${base}/${id}`, { headers: user ? { authorization: `Bearer ${jwt.sign({ userId: user.id, version: 0 }, secret, { expiresIn: '1h' })}` } : {} });
  const made = async (...args) => { const { id } = (await ask(...args)).data.requestBookExport; await runQueuedExports(); return id; };

  test('an EPUB holds the open chapters only, unless the author asks for all', async () => {
    const response = await download(await made());
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/epub+zip');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-disposition')).toContain(`filename*=UTF-8''I%C5%9F%C4%B1k%20%26%20Fener%201.epub`);
    const bytes = new Uint8Array(await response.arrayBuffer()), entries = unzipSync(bytes);
    // Readers of the format look for the type at a fixed place, uncompressed.
    expect(strFromU8(bytes.subarray(30, 58))).toBe('mimetypeapplication/epub+zip');
    expect(strFromU8(entries['OEBPS/chapter-1.xhtml'])).toContain('<p class="first">Rüzgâr &amp; fıskiye.</p>');
    expect(strFromU8(entries['OEBPS/package.opf'])).toContain('<dc:creator>Ayşe Yılmaz</dc:creator>');
    expect(entries['OEBPS/chapter-2.xhtml']).toBeUndefined();
    const all = unzipSync(new Uint8Array(await (await download(await made('EPUB', author, true))).arrayBuffer()));
    expect(strFromU8(all['OEBPS/chapter-2.xhtml'])).toContain('Kimse görmesin.');
  });

  test('a PDF is made once for the same text', async () => {
    const id = await made('PDF');
    expect((await files()).data.bookExports).toEqual([expect.objectContaining({ id, format: 'PDF', state: 'READY', failure: null, pages: 3, omittedPictures: 0, missingCharacters: [] })]);
    const response = await download(id);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
    expect(await made('PDF')).toBe(id);
    await Chapter.updateOne({ title: 'Birinci' }, { content: '<p>Yeni metin.</p>' });
    expect(await made('PDF')).not.toBe(id);
    expect(await BookExport.countDocuments()).toBe(2);
  });

  test('two requests at once make one file', async () => {
    const context = { user: author }, args = { bookId: book.id, format: 'EPUB' };
    const records = await Promise.all([requestBookExport(context, args), requestBookExport(context, args), requestBookExport(context, args)]);
    expect(new Set(records.map(record => record.id)).size).toBe(1);
    await Promise.all([runQueuedExports(), runQueuedExports()]);
    expect(await BookExport.findOne()).toMatchObject({ state: 'READY', attempts: 1 });
  });

  test('nobody but the author gets the file, and only while the package runs', async () => {
    expect(code(await ask('EPUB', reader))).toBe('FORBIDDEN');
    expect(code(await ask('EPUB', null))).toBe('UNAUTHENTICATED');
    expect(code(await files(reader))).toBe('FORBIDDEN');
    const id = await made();
    expect([(await download(id, reader)).status, (await download(id, null)).status, (await download('yok')).status]).toEqual([404, 401, 404]);
    await Subscription.updateMany({}, { status: 'EXPIRED', open: false });
    const refused = await download(id);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: 'ENTITLEMENT_REQUIRED', entitlement: 'AUTHOR_PRINT_EXPORT', plans: ['AUTHOR', 'BUNDLE'] });
    expect(code(await ask('PDF'))).toBe('ENTITLEMENT_REQUIRED');
    expect((await files()).data.bookExports).toHaveLength(1);
  });

  test('files are gone after a week and with the book', async () => {
    const id = await made();
    const days = ((await BookExport.findById(id)).expiresAt - Date.now()) / 86400000;
    expect(days).toBeGreaterThan(6.9); expect(days).toBeLessThanOrEqual(7);
    await Book.updateOne({ _id: book._id }, { isDeleted: true });
    expect((await download(id)).status).toBe(404);
    await Book.updateOne({ _id: book._id }, { isDeleted: false });
    await BookExport.updateOne({ _id: id }, { expiresAt: new Date(Date.now() - 1000) });
    expect((await download(id)).status).toBe(404);
    // The database may take a minute to remove an old file; the same text can still be asked for again.
    expect(await made()).toBe(id);
    expect((await download(id)).status).toBe(200);
  });

  test('a text that changed in between, an empty book and a file cut off by a restart', async () => {
    const context = { user: author }, args = { bookId: book.id, format: 'EPUB' };
    const { id } = await requestBookExport(context, args);
    await Chapter.updateOne({ title: 'Birinci' }, { content: '<p>Araya giren metin.</p>' });
    await runQueuedExports();
    expect((await files()).data.bookExports[0]).toMatchObject({ id, state: 'FAILED', failure: 'CHANGED' });
    const second = await requestBookExport(context, args);
    await BookExport.updateOne({ _id: second.id }, { state: 'RUNNING', attempts: 1, leaseUntil: new Date(0) });
    await runQueuedExports();
    expect(await BookExport.findById(second.id)).toMatchObject({ state: 'READY', attempts: 2 });
    await BookExport.updateOne({ _id: second.id }, { state: 'RUNNING', attempts: 3, leaseUntil: new Date(0) });
    await runQueuedExports();
    expect(await BookExport.findById(second.id)).toMatchObject({ state: 'FAILED', failure: 'ERROR' });
    await Chapter.updateOne({ title: 'Birinci' }, { content: '<p><br></p>' });
    expect(code(await ask())).toBe('BAD_USER_INPUT');
  });

  test('nothing is on sale yet, nothing can be made yet', async () => {
    delete process.env.SUBSCRIPTIONS_ENABLED;
    try { await Subscription.deleteMany({}); expect(code(await ask())).toBe('ENTITLEMENT_REQUIRED'); } finally { process.env.SUBSCRIPTIONS_ENABLED = 'true'; }
    await onSale(async () => expect(code(await ask())).toBe('ENTITLEMENT_REQUIRED'));
  });
});
