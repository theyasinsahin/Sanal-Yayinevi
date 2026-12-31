import { ApolloServer } from '@apollo/server';
import express from 'express';
import { connect, clearDatabase, closeDatabase } from './db.js';
import schema from '../src/graphql/schema.js';
import socialShareRoutes from '../src/routes/socialShareRoutes.js';
import { chapterOpening, getSocialShare, getPublicQuote, shareWebOrigin } from '../src/services/socialShareService.js';
import Book from '../src/models/book.js';
import Chapter from '../src/models/chapter.js';
import Quote from '../src/models/quote.js';
import User from '../src/models/user.js';
import Session from '../src/models/session.js';
import Genre from '../src/models/genre.js';
import Comment from '../src/models/comment.js';
import { jest } from '@jest/globals';

let user, book, chapter, quote, api, httpServer, baseUrl;
const originalClientUrl = process.env.CLIENT_URL;
beforeAll(async () => {
  process.env.CLIENT_URL = 'https://betik.example';
  await connect();
  api = new ApolloServer({ schema, plugins: [{ async requestDidStart() { return { async executionDidStart() { return { willResolveField() { return () => {}; } }; } }; } }] });
  await api.start();
  const app = express(); app.use('/share', socialShareRoutes);
  await new Promise(resolve => { httpServer = app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});
afterAll(async () => {
  httpServer.closeAllConnections(); await new Promise(resolve => httpServer.close(resolve));
  await api.stop(); await closeDatabase();
  if (originalClientUrl === undefined) delete process.env.CLIENT_URL; else process.env.CLIENT_URL = originalClientUrl;
});
beforeEach(async () => {
  user = await User.create({ username: 'writer', fullName: 'Yazar Adı', email: 'writer@example.test', password: 'test', bio: 'Herkese açık biyografi' });
  book = await Book.create({ title: 'Paylaşılabilir Kitap', description: 'Kitabın tanıtım metni.', authorId: user._id, status: 'WRITING' });
  chapter = await Chapter.create({ bookId: book._id, authorId: user._id, title: 'Yeni Bölüm', content: 'Bölümün tamamı önizleme meta verisine konulmamalı.' });
  quote = await Quote.create({ bookId: book._id, chapterId: chapter._id, userId: user._id, text: 'Paylaşmaya değer bir cümle.', normalizedText: 'paylasmaya deger bir cumle' });
});
afterEach(clearDatabase);

test('book/chapter links are stable and chapter previews exclude the manuscript', async () => {
  const sharedBook = await getSocialShare('BOOK', book.id);
  expect(sharedBook.path).toBe('/kitap/paylasilabilir-kitap-writer');
  const sharedChapter = await getSocialShare('CHAPTER', chapter.id);
  expect(sharedChapter.path).toBe('/kitap/paylasilabilir-kitap-writer/bolum/yeni-bolum');
  expect(sharedChapter.title).toContain(chapter.title);
  expect(JSON.stringify(sharedChapter)).not.toContain(chapter.content);
  expect(sharedChapter.imagePath).toBe('/social-share/chapter.jpg');
});

test('drafts, deleted chapters and inactive authors cannot generate public metadata', async () => {
  await Book.updateOne({ _id: book._id }, { status: 'DRAFT' });
  await expect(getSocialShare('BOOK', book.id)).rejects.toThrow('herkese açık');
  await expect(getSocialShare('CHAPTER', chapter.id)).rejects.toThrow('herkese açık');
  await Book.updateOne({ _id: book._id }, { status: 'WRITING' });
  await Chapter.updateOne({ _id: chapter._id }, { isDeleted: true });
  await expect(getSocialShare('CHAPTER', chapter.id)).rejects.toThrow();
  await User.updateOne({ _id: user._id }, { isActive: false });
  await expect(getSocialShare('BOOK', book.id)).rejects.toThrow();
});

test('printed books need catalog approval even when their generic status is published', async () => {
  const printed = await Book.create({ title: 'Basılı Kitap', kind: 'PRINTED', status: 'PUBLISHED', publicationStatus: 'PENDING' });
  await expect(getSocialShare('BOOK', printed.id)).rejects.toThrow();
  await Book.updateOne({ _id: printed._id }, { publicationStatus: 'APPROVED' });
  expect((await getSocialShare('BOOK', printed.id)).title).toBe(printed.title);
});

test('quote permalinks resolve directly and spoiler text never appears in social metadata', async () => {
  expect((await getSocialShare('QUOTE', quote.id)).path).toBe(`/quotes/${quote.id}`);
  await Quote.updateOne({ _id: quote._id }, { isSpoiler: true });
  const item = await getSocialShare('QUOTE', quote.id);
  expect(item.description).toContain('spoiler');
  expect(item.description).not.toContain(quote.text);
  const response = await api.executeOperation({ query: 'query($id:ID!){getQuoteById(id:$id){id text isSpoiler user{username} book{title}}}', variables: { id: quote.id } }, { contextValue: {} });
  expect(response.body.singleResult.errors).toBeUndefined();
  expect(response.body.singleResult.data.getQuoteById.id).toBe(quote.id);
});

test('private quote authors and removed source books remain private after links were created', async () => {
  await User.updateOne({ _id: user._id }, { 'privacySettings.isProfilePublic': false });
  await expect(getPublicQuote(quote.id)).rejects.toThrow();
  const response = await api.executeOperation({ query: 'query($id:ID!){getQuoteById(id:$id){id text}}', variables: { id: quote.id } }, { contextValue: {} });
  expect(response.body.singleResult.data.getQuoteById).toBeNull();
  await User.updateOne({ _id: user._id }, { 'privacySettings.isProfilePublic': true });
  await Book.updateOne({ _id: book._id }, { isDeleted: true });
  await expect(getSocialShare('QUOTE', quote.id)).rejects.toThrow();
});

test('private profile links do not export names or biographies', async () => {
  const publicProfile = await getSocialShare('PROFILE', user.id);
  expect(publicProfile.title).toContain(user.fullName);
  await User.updateOne({ _id: user._id }, { 'privacySettings.isProfilePublic': false, bio: 'Gizli bilgiler' });
  const privateProfile = await getSocialShare('PROFILE', user.id);
  expect(privateProfile.path).toBe('/yazar/writer');
  expect(JSON.stringify(privateProfile)).not.toContain(user.fullName);
  expect(JSON.stringify(privateProfile)).not.toContain('Gizli bilgiler');
});

test('only active open sessions can be shared', async () => {
  const session = await Session.create({ title: 'Birlikte okuyalım', createdBy: user._id, type: 'OPEN' });
  expect((await getSocialShare('SESSION', session.id)).path).toBe('/oturum/birlikte-okuyalim');
  await Session.updateOne({ _id: session._id }, { type: 'FOLLOWERS_ONLY' });
  await expect(getSocialShare('SESSION', session.id)).rejects.toThrow();
  await Session.updateOne({ _id: session._id }, { type: 'PRIVATE' });
  await expect(getSocialShare('SESSION', session.id)).rejects.toThrow();
});

test('WhatsApp preview HTML is server rendered, escaped and points at the correct resource', async () => {
  await Book.updateOne({ _id: book._id }, { title: '</title><script>alert(1)</script>' });
  const response = await fetch(`${baseUrl}/share/book/${book.id}`);
  const html = await response.text();
  expect(response.status).toBe(200);
  expect(html).toContain('property="og:title"');
  expect(html).toContain(`property="og:url" content="${baseUrl}/share/book/title-script-alert-1-script-writer?webOrigin=https%3A%2F%2Fbetik.example"`);
  expect(html).toContain(`property="og:image" content="${baseUrl}/share/book/title-script-alert-1-script-writer/onizleme.jpg?v=`);
  expect(html).toContain('property="og:image:width" content="1200"');
  expect(html).toContain('https://betik.example/kitap/title-script-alert-1-script-writer');
  expect(html).not.toContain('</title><script>alert(1)</script>');
  expect(response.headers.get('content-security-policy')).toContain("script-src 'nonce-");
  expect(response.headers.get('cache-control')).toBe('no-store');
});

test('links shared from an earlier website address open on the current one', () => {
  const previous = process.env.CORS_ALLOWED_ORIGINS;
  process.env.CORS_ALLOWED_ORIGINS = 'https://betik.example, https://old.example';
  try {
    expect(shareWebOrigin('https://old.example')).toBe('https://betik.example');
    expect(shareWebOrigin('https://betik.example')).toBe('https://betik.example');
    expect(() => shareWebOrigin('https://evil.example')).toThrow();
  } finally {
    if (previous === undefined) delete process.env.CORS_ALLOWED_ORIGINS; else process.env.CORS_ALLOWED_ORIGINS = previous;
  }
});

test('preview routes recheck privacy and never redirect to arbitrary origins', async () => {
  expect((await fetch(`${baseUrl}/share/book/${book.id}?webOrigin=https://evil.example`)).status).toBe(404);
  expect(() => shareWebOrigin('https://evil.example')).toThrow();
  const local = await fetch(`${baseUrl}/share/book/${book.id}?webOrigin=http://localhost:3000`);
  expect(await local.text()).toContain('http://localhost:3000/kitap/paylasilabilir-kitap-writer');
  await Book.updateOne({ _id: book._id }, { status: 'DRAFT' });
  const unavailable = await fetch(`${baseUrl}/share/book/${book.id}`);
  expect(unavailable.status).toBe(404);
  expect(await unavailable.text()).not.toContain(book.title);
});

test('Apollo can observe sharing resolver promises repeatedly without reexecuting database queries', async () => {
  const response = await api.executeOperation({ query: 'query($id:ID!){getSocialShare(type:BOOK,id:$id){title path webOrigin imagePath}}', variables: { id: book.id } }, { contextValue: {} });
  expect(response.body.singleResult.errors).toBeUndefined();
  expect(response.body.singleResult.data.getSocialShare.path).toBe('/kitap/paylasilabilir-kitap-writer');
});

test('readable preview URLs resolve books, chapters, profiles and sessions while old ID links stay valid', async () => {
  const session = await Session.create({ title: 'Kitap Sohbeti', createdBy: user.id, type: 'OPEN' });
  for (const [type, id] of [['BOOK', book.id], ['CHAPTER', chapter.id], ['PROFILE', user.id], ['SESSION', session.id]]) {
    const item = await getSocialShare(type, id);
    expect(await getSocialShare(type, item.shareKey)).toMatchObject({ id, path: item.path });
    const response = await fetch(`${baseUrl}/share/${type.toLowerCase()}/${encodeURIComponent(item.shareKey)}`);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain(`https://betik.example${item.path}`);
  }
  await User.updateOne({ _id: user.id }, { username: '0123456789abcdef01234567' });
  expect((await getSocialShare('PROFILE', '0123456789abcdef01234567')).id).toBe(user.id);
});

const cardOf = async (type, id) => (await getSocialShare(type, id)).card();

test('share cards give the image its data for every type without exposing hidden content', async () => {
  const genre = await Genre.create({ name: 'Polisiye', slug: 'polisiye' });
  await Book.updateOne({ _id: book._id }, { genreIds: [genre._id], imageUrl: 'https://res.cloudinary.com/x/image/upload/a.jpg' });
  expect(await cardOf('BOOK', book.id)).toEqual({ scene: 'kitap', heading: book.title, byline: 'Yazar Adı', detail: 'Polisiye · Yazılıyor', imageUrl: 'https://res.cloudinary.com/x/image/upload/a.jpg', pictureUrl: 'https://res.cloudinary.com/x/image/upload/a.jpg',
    stats: [{ value: 1, label: 'alıntı' }, { value: 1, label: 'bölüm' }] });
  const second = await Chapter.create({ bookId: book._id, authorId: user._id, title: 'İkinci', content: '<p>İkinci</p><p>Sabah&nbsp;oldu.</p>' });
  expect(await cardOf('CHAPTER', second.id)).toEqual({ scene: 'bolum', heading: 'İkinci', detail: book.title, text: 'Sabah oldu.', byline: 'Yazar Adı' });
  await Book.updateOne({ _id: book._id }, { contentWarningIds: [genre._id] });
  // Readers open such a chapter without a gate, so its image shows the opening like any other.
  expect((await cardOf('CHAPTER', second.id)).text).toBe('Sabah oldu.');
  expect(await cardOf('QUOTE', quote.id)).toMatchObject({ scene: 'alinti', heading: book.title, byline: 'Yazar Adı', text: quote.text, username: 'writer' });
  await Quote.updateOne({ _id: quote._id }, { isSpoiler: true });
  const spoiler = await cardOf('QUOTE', quote.id);
  expect(spoiler).toEqual({ scene: 'spoiler', heading: book.title, byline: 'Yazar Adı' });
  expect(await cardOf('PROFILE', user.id)).toMatchObject({ scene: 'profil', heading: 'Yazar Adı', username: 'writer', text: 'Herkese açık biyografi' });
  await User.updateOne({ _id: user._id }, { 'privacySettings.isProfilePublic': false });
  expect(await cardOf('PROFILE', user.id)).toEqual({ scene: 'gizli-profil', heading: 'Betik profili' });
  const session = await Session.create({ title: 'Birlikte okuyalım', createdBy: user._id, type: 'OPEN', tags: ['roman', '#kis', 'a', 'b'] });
  expect(await cardOf('SESSION', session.id)).toMatchObject({ scene: 'oda', heading: session.title, byline: 'Yazar Adı', detail: '#roman #kis #a' });
});

test('a chapter opening is plain paragraphs and never the whole of a long chapter', () => {
  expect(chapterOpening('<h2>Başlık</h2><p>Bir &amp; <b>iki</b> &#8220;üç&#8221;</p><p><br></p><ul><li>dört</li></ul>', 'BAŞLIK')).toBe('Bir & iki “üç”\ndört');
  const long = chapterOpening(`<p>${'kelime '.repeat(1000)}</p>`);
  expect(long.length).toBeLessThanOrEqual(1300); expect(long).toMatch(/kelime$/);
  expect(chapterOpening(undefined)).toBe('');
});

test('book and profile counts include only public content and respect a hidden follow list', async () => {
  const reader = await User.create({ username: 'reader', fullName: 'Okur', email: 'reader@example.test', password: 'x' });
  const gone = await User.create({ username: 'gone', fullName: 'Giden', email: 'gone@example.test', password: 'x', isActive: false });
  await Book.updateOne({ _id: book._id }, { 'stats.views': 1200, 'stats.likes': 7 });
  await Book.create({ title: 'Taslak', authorId: user._id, status: 'DRAFT', stats: { views: 50, likes: 50 } });
  await Comment.create([{ bookId: book._id, userId: reader._id, content: 'a' }, { bookId: book._id, userId: reader._id, content: 'b', isDeleted: true }, { bookId: book._id, userId: gone._id, content: 'c' }]);
  await Chapter.create({ bookId: book._id, authorId: user._id, title: 'Gizli', content: 'x', isHidden: true });
  await Quote.create({ bookId: book._id, userId: user._id, text: 'Özel', normalizedText: 'ozel', visibility: 'PRIVATE' });
  await User.updateOne({ _id: user._id }, { followers: [reader._id, gone._id] });
  const stats = async (type, id) => Object.fromEntries((await cardOf(type, id)).stats.map(({ label, value }) => [label, value]));
  expect(await stats('BOOK', book.id)).toEqual({ görüntülenme: 1200, beğeni: 7, yorum: 1, alıntı: 1, bölüm: 1 });
  expect(await stats('PROFILE', user.id)).toEqual({ takipçi: 1, okunma: 1200, beğeni: 7, kitap: 1, alıntı: 1 });
  await User.updateOne({ _id: user._id }, { 'privacySettings.isFollowListPublic': false });
  expect(await stats('PROFILE', user.id)).not.toHaveProperty('takipçi');
});

test('the share card is available through GraphQL', async () => {
  const response = await api.executeOperation({ query: 'query($id:ID!){getSocialShare(type:BOOK,id:$id){card{scene heading byline detail text username imageUrl stats{value label}}}}', variables: { id: book.id } }, { contextValue: {} });
  expect(response.body.singleResult.errors).toBeUndefined();
  expect(response.body.singleResult.data.getSocialShare.card).toMatchObject({ scene: 'kitap', heading: book.title, text: null });
});

describe('cover relay', () => {
  const realFetch = global.fetch;
  const cover = 'https://img.kitapyurdu.com/v1/getImage/fn:1/wh:2';
  let printed;
  const upstream = (body, init) => jest.spyOn(global, 'fetch').mockImplementation((url, options) => (String(url).startsWith(baseUrl) ? realFetch(url, options) : Promise.resolve(new Response(body, init))));
  const upstreamCalls = () => global.fetch.mock.calls.filter(([url]) => !String(url).startsWith(baseUrl));
  beforeEach(async () => { printed = await Book.create({ title: 'Basılı', kind: 'PRINTED', status: 'PUBLISHED', publicationStatus: 'APPROVED', printedAuthor: 'Basılı Yazar', publisher: 'Yayınevi', publicationYear: 2019, imageUrl: cover }); });
  afterEach(() => jest.restoreAllMocks());

  test('serves an approved book cover from the known host only', async () => {
    expect(await cardOf('BOOK', printed.id)).toEqual({ scene: 'basili', heading: 'Basılı', byline: 'Basılı Yazar', detail: 'Yayınevi, 2019', imageUrl: `/share/cover/${printed.id}`, pictureUrl: cover });
    upstream('jpeg', { headers: { 'content-type': 'image/jpeg' } });
    const response = await fetch(`${baseUrl}/share/cover/${printed.id}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(await response.text()).toBe('jpeg');
    expect(upstreamCalls()[0][1]).toMatchObject({ redirect: 'error' });
    await Book.updateOne({ _id: printed._id }, { publicationStatus: 'PENDING' });
    expect((await fetch(`${baseUrl}/share/cover/${printed.id}`)).status).toBe(404);
    expect(upstreamCalls()).toHaveLength(1);
  });

  test.each(['https://www.iskultur.com.tr/dosyalar/a.jpg', 'https://www.yapikrediyayinlari.com.tr/dosyalar/a.jpg', 'https://iletisim.com.tr/Images/a.jpg'])('relays the catalogue cover %s, which browsers may not read', async imageUrl => {
    await Book.updateOne({ _id: printed._id }, { imageUrl });
    expect((await cardOf('BOOK', printed.id)).imageUrl).toBe(`/share/cover/${printed.id}`);
    upstream('jpeg', { headers: { 'content-type': 'image/jpeg' } });
    expect((await fetch(`${baseUrl}/share/cover/${printed.id}`)).status).toBe(200);
  });

  test.each(['http://img.kitapyurdu.com/a', 'https://img.kitapyurdu.com:8443/a', 'https://img.kitapyurdu.com.evil.example/a', 'https://x@img.kitapyurdu.com/a', 'http://169.254.169.254/latest'])('never requests %s', async imageUrl => {
    await Book.updateOne({ _id: printed._id }, { imageUrl });
    upstream('x', { headers: { 'content-type': 'image/jpeg' } });
    expect((await fetch(`${baseUrl}/share/cover/${printed.id}`)).status).toBe(404);
    expect(upstreamCalls()).toHaveLength(0);
  });

  test('refuses other content types and oversized files', async () => {
    upstream('<script>', { headers: { 'content-type': 'text/html' } });
    expect((await fetch(`${baseUrl}/share/cover/${printed.id}`)).status).toBe(404);
    jest.restoreAllMocks();
    upstream(new Uint8Array(5 * 1024 * 1024 + 1), { headers: { 'content-type': 'image/png' } });
    expect((await fetch(`${baseUrl}/share/cover/${printed.id}`)).status).toBe(404);
  });
});
