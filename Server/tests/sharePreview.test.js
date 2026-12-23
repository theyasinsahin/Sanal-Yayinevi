import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { jest } from '@jest/globals';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { clearDatabase, closeDatabase, connect } from './db.js';
import socialShareRoutes from '../src/routes/socialShareRoutes.js';
import { previewPictureUrl, previewVersion, renderSharePreview } from '../src/services/sharePreviewService.js';
import { imageSize } from '../src/utils/remoteImage.js';
import Book from '../src/models/book.js';
import Quote from '../src/models/quote.js';
import User from '../src/models/user.js';

let server, baseUrl, user, book;
const originalUrl = process.env.CLIENT_URL, realFetch = global.fetch;
beforeAll(async () => {
  await connect(); process.env.CLIENT_URL = 'https://betik.example';
  const app = express(); app.use('/share', socialShareRoutes);
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => { process.env.CLIENT_URL = originalUrl; await new Promise(resolve => server.close(resolve)); await closeDatabase(); });
beforeEach(async () => {
  user = await User.create({ username: 'writer', fullName: 'Yazar Adı', email: 'writer@example.com', password: 'x' });
  book = await Book.create({ title: 'Gizli Kitap', authorId: user._id, status: 'WRITING', imageUrl: 'https://res.cloudinary.com/x/image/upload/v1/kapak.png' });
});
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });

const upstream = answer => jest.spyOn(global, 'fetch').mockImplementation((url, options) => (String(url).startsWith(baseUrl) ? realFetch(url, options) : answer(String(url))));
const upstreamCalls = () => global.fetch.mock.calls.map(([url]) => String(url)).filter(url => !url.startsWith(baseUrl));
const image = body => Promise.resolve(new Response(body, { headers: { 'content-type': 'image/png' } }));
const plainCover = (color, width = 60, height = 90) => {
  const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
  ctx.fillStyle = color; ctx.fillRect(0, 0, width, height);
  return canvas.toBuffer('image/png');
};
const pixel = async (body, x, y) => {
  const picture = await loadImage(Buffer.from(body)), ctx = createCanvas(1200, 630).getContext('2d');
  ctx.drawImage(picture, 0, 0);
  return [...ctx.getImageData(x, y, 1, 1).data];
};

test('the drawing code of the web app and the server is the same', () => {
  const client = fileURLToPath(new URL('../../Client/src/utils/shareCardPaint.js', import.meta.url));
  if (!existsSync(client)) return; // A server-only checkout has nothing to compare.
  expect(readFileSync(new URL('../src/services/shareCardPaint.js', import.meta.url), 'utf8')).toBe(readFileSync(client, 'utf8'));
});

test('the page points at a drawn image whose address changes with the content', async () => {
  const og = async () => (await (await fetch(`${baseUrl}/share/book/${book.id}`)).text()).match(/property="og:image" content="([^"]+)"/)[1];
  const first = await og();
  expect(first).toMatch(new RegExp(`^${baseUrl}/share/book/gizli-kitap-writer/onizleme\\.jpg\\?v=[0-9a-f]{12}$`));
  expect(await og()).toBe(first);
  await Book.updateOne({ _id: book._id }, { title: 'Yeni Ad' });
  expect(await og()).not.toBe(first);
});

test('the image is a 1200×630 JPEG with the cover on the book and is drawn once', async () => {
  upstream(() => image(plainCover('#0000ff')));
  const address = `${baseUrl}/share/book/${book.id}/onizleme.jpg`;
  const response = await fetch(address);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('image/jpeg');
  expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
  const body = Buffer.from(await response.arrayBuffer());
  expect(imageSize(body)).toEqual({ width: 1200, height: 630 });
  const [red, , blue] = await pixel(body, 270, 280);
  expect(blue).toBeGreaterThan(180); expect(red).toBeLessThan(60);
  expect(upstreamCalls()).toEqual(['https://res.cloudinary.com/x/image/upload/c_limit,w_800,h_1200,f_jpg,q_85/v1/kapak.png']);
  await fetch(address);
  expect(upstreamCalls()).toHaveLength(1);
});

test('content that is no longer public has no image, even when it was drawn before', async () => {
  upstream(() => image(plainCover('#ff0000')));
  const quote = await Quote.create({ bookId: book._id, userId: user._id, text: 'Satır', normalizedText: 'satır' });
  const address = `${baseUrl}/share/quote/${quote.id}/onizleme.jpg`;
  expect((await fetch(address)).status).toBe(200);
  await User.updateOne({ _id: user._id }, { 'privacySettings.isProfilePublic': false });
  const hidden = await fetch(address);
  expect(hidden.status).toBe(404); expect(hidden.headers.get('cache-control')).toBe('no-store');
  await Book.updateOne({ _id: book._id }, { status: 'DRAFT' });
  expect((await fetch(`${baseUrl}/share/book/${book.id}/onizleme.jpg`)).status).toBe(404);
  expect((await fetch(`${baseUrl}/share/other/${book.id}/onizleme.jpg`)).status).toBe(404);
});

test('a cover on an unknown host is never requested and the title is drawn instead', async () => {
  await Book.updateOne({ _id: book._id }, { imageUrl: 'https://attacker.example/a.png' });
  upstream(() => image(plainCover('#0000ff')));
  expect((await fetch(`${baseUrl}/share/book/${book.id}/onizleme.jpg`)).status).toBe(200);
  expect(upstreamCalls()).toEqual([]);
});

test.each([
  'http://res.cloudinary.com/x/image/upload/a.jpg', 'https://res.cloudinary.com/x/raw/upload/a.jpg', 'https://res.cloudinary.com.evil.example/x/image/upload/a.jpg',
  'https://img.kitapyurdu.com:8443/a', 'https://a:b@img.kitapyurdu.com/a', 'https://lh3.googleusercontent.com.evil.example/a', 'http://169.254.169.254/latest', '/dev-covers/a.jpg', '',
])('the server does not contact %s', value => expect(previewPictureUrl(value)).toBeNull());

test('a cover that cannot be read now is left out briefly and tried again', async () => {
  const card = { scene: 'kitap', heading: 'Kapaksız', byline: 'Yazar', pictureUrl: 'https://img.kitapyurdu.com/tekrar' };
  upstream(() => Promise.reject(new Error('offline')));
  expect((await renderSharePreview(card)).complete).toBe(false);
  jest.restoreAllMocks(); upstream(() => image(plainCover('#0000ff')));
  expect((await renderSharePreview(card)).complete).toBe(true);
});

test('a small file that would unpack into a huge picture is not decoded', async () => {
  const bomb = Buffer.from(plainCover('#0000ff'));
  bomb.writeUInt32BE(30000, 16); bomb.writeUInt32BE(30000, 20);
  upstream(() => image(bomb));
  const { body } = await renderSharePreview({ scene: 'kitap', heading: 'Büyük', byline: 'Yazar', pictureUrl: 'https://img.kitapyurdu.com/buyuk' });
  const [red] = await pixel(body, 270, 450);
  expect(red).toBeGreaterThan(200);
});

test('image sizes are read from JPEG, PNG and WebP headers', async () => {
  const canvas = createCanvas(123, 45);
  for (const type of ['jpeg', 'png', 'webp']) expect(imageSize(await canvas.encode(type))).toEqual({ width: 123, height: 45 });
  expect(imageSize(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
});

test('too many waiting images fall back to the general one', async () => {
  await Book.updateOne({ _id: book._id }, { title: 'Sırada bekleyen kitap' });
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  upstream(() => wait.then(() => new Response('', { status: 500 })));
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const waiting = Array.from({ length: 12 }, (_, index) => renderSharePreview({ scene: 'kitap', heading: `Kitap ${index}`, byline: '', pictureUrl: 'https://img.kitapyurdu.com/bekle' }));
  const response = await fetch(`${baseUrl}/share/book/${book.id}/onizleme.jpg`, { redirect: 'manual' });
  expect(response.status).toBe(302);
  expect(response.headers.get('location')).toBe('https://betik.example/social-share/link-preview.jpg');
  release(); await Promise.all(waiting);
});

test('the version ignores nothing that is visible', () => {
  const card = { scene: 'kitap', heading: 'A', pictureUrl: 'https://img.kitapyurdu.com/1' };
  expect(previewVersion(card)).toBe(previewVersion({ ...card }));
  expect(previewVersion({ ...card, pictureUrl: 'https://img.kitapyurdu.com/2' })).not.toBe(previewVersion(card));
  // Counts are not on the preview; a new visit must not give it a new address.
  expect(previewVersion({ ...card, stats: [{ value: 5, label: 'beğeni' }] })).toBe(previewVersion(card));
});

test('a chapter preview is drawn with the opening of its text', async () => {
  const chapter = { scene: 'bolum', heading: 'Bölüm', byline: 'Yazar', detail: 'Kitap' };
  const { body: empty } = await renderSharePreview(chapter);
  const { body: filled } = await renderSharePreview({ ...chapter, text: 'Sayfaya basılan cümle. '.repeat(40) });
  expect(imageSize(filled)).toEqual({ width: 1200, height: 630 });
  expect(filled.equals(empty)).toBe(false);
});
