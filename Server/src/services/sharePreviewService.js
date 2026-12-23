import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PREVIEW_FORMAT, isShareScene, paintShareCard } from './shareCardPaint.js';
import { downloadImage, imageSize } from '../utils/remoteImage.js';
import { relayedCover } from '../utils/coverHosts.js';

// Raise it when the drawing or a scene changes, so that apps fetch the new image.
const DESIGN = 2;
const ASSETS = new URL('../../assets/share-preview/', import.meta.url);
const CACHE_LIMIT = 40, WAITING_LIMIT = 12, MAX_PIXELS = 16_000_000, PICTURE_TIMEOUT = 4000;

const finished = new Map(), running = new Map();
let library, drawing = Promise.resolve();

/** Changes with everything visible on the image; apps keep a preview per address. Counts are not drawn here: they would give every visit a new address. */
export const previewVersion = ({ stats, ...card }) => createHash('sha256').update(JSON.stringify([DESIGN, card])).digest('hex').slice(0, 12);

// Loaded on first use: a server where it cannot be loaded still starts and serves the general image.
function loadLibrary() {
  library ||= import('@napi-rs/canvas').then(canvas => {
    // Under one shared name the library draws every weight as bold.
    for (const [font, name, weight] of [['courier-prime', 'Betik 400', 400], ['courier-prime', 'Betik 700', 700], ['literata', 'Betik Literata', 400]]) {
      for (const [set, family] of [['latin', name], ['latin-ext', `${name} Ext`]]) {
        const path = fileURLToPath(new URL(`fonts/${font}-${set}-${weight}-normal.woff2`, ASSETS));
        if (!canvas.GlobalFonts.registerFromPath(path, family)) throw new Error('Önizleme yazı tipi yüklenemedi.');
      }
    }
    return canvas;
  });
  library.catch(() => { library = undefined; });
  return library;
}

/**
 * Authors may enter any https address as a cover. The server only contacts the hosts
 * the site itself uses; any other picture is left out of the preview.
 */
export function previewPictureUrl(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  if (relayedCover(value) || /^lh[3-6]\.googleusercontent\.com$/.test(url.hostname)) return url;
  if (url.hostname !== 'res.cloudinary.com' || !url.pathname.includes('/image/upload/')) return null;
  // Large uploads are reduced by Cloudinary before they reach this server's memory.
  url.pathname = url.pathname.replace('/image/upload/', '/image/upload/c_limit,w_800,h_1200,f_jpg,q_85/');
  return url;
}

async function loadPicture(value) {
  const url = value && previewPictureUrl(value);
  if (!url) return { missing: false };
  try {
    const { body } = await downloadImage(url, { timeout: PICTURE_TIMEOUT });
    const size = imageSize(body);
    if (!size || size.width * size.height > MAX_PIXELS) return { missing: false };
    return { body };
  } catch { return { missing: true }; }
}

async function draw(card, pictureBody) {
  const { createCanvas, loadImage, Path2D } = await loadLibrary();
  const asset = async name => loadImage(await readFile(new URL(name, ASSETS)));
  const [scene, pencil, picture] = await Promise.all([
    asset(`${card.scene}.jpg`), card.scene === 'alinti' ? asset('kalem-cizgisi.png') : null,
    pictureBody ? loadImage(pictureBody).catch(() => null) : null,
  ]);
  const canvas = createCanvas(PREVIEW_FORMAT.width, PREVIEW_FORMAT.height);
  paintShareCard(canvas.getContext('2d'), card, PREVIEW_FORMAT, { scene, picture, pencil }, Path2D);
  return canvas.encode('jpeg', 86);
}

async function create(card, version) {
  const picture = await loadPicture(card.pictureUrl);
  // One at a time: decoding several covers together could exhaust a small server.
  const result = drawing.then(() => draw(card, picture.body));
  drawing = result.catch(() => {});
  const body = await result;
  if (!picture.missing) {
    finished.set(version, body);
    if (finished.size > CACHE_LIMIT) finished.delete(finished.keys().next().value);
  }
  // A cover that could not be read this time is tried again soon.
  return { body, complete: !picture.missing };
}

/** Resolves to { body, complete }; rejects when the image cannot be drawn or too many are waiting. */
export function renderSharePreview(card) {
  if (!isShareScene(card.scene)) return Promise.reject(new Error('Bu paylaşım için önizleme tasarımı yok.'));
  const version = previewVersion(card);
  if (finished.has(version)) {
    const body = finished.get(version);
    finished.delete(version); finished.set(version, body);
    return Promise.resolve({ body, complete: true });
  }
  if (!running.has(version)) {
    if (running.size >= WAITING_LIMIT) return Promise.reject(new Error('Önizleme sırası dolu.'));
    running.set(version, create(card, version).finally(() => running.delete(version)));
  }
  return running.get(version);
}
