import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { previewVersion, renderSharePreview } from '../services/sharePreviewService.js';
import { PREVIEW_FORMAT } from '../services/shareCardPaint.js';
import { DEFAULT_SESSION_COVER } from '../utils/sessionCover.js';
import { getRelayedCover, getSocialShare, shareWebOrigin } from '../services/socialShareService.js';

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const router = Router();
// Must stay above `/:type/:id`.
router.get('/cover/:id', async (req, res) => {
  try {
    const cover = await getRelayedCover(req.params.id);
    res.set({ 'Content-Type': cover.type, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    res.send(cover.body);
  } catch { res.status(404).set('Cache-Control', 'no-store').end(); }
});
// The picture in link previews. Privacy is checked again on every request.
router.get('/:type/:id/onizleme.jpg', async (req, res) => {
  let card;
  try { card = await (await getSocialShare(req.params.type.toUpperCase(), req.params.id)).card(); }
  catch { return res.status(404).set('Cache-Control', 'no-store').end(); }
  try {
    const { body, complete } = await renderSharePreview(card);
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': `public, max-age=${complete ? 3600 : 60}`, 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' });
    return res.send(body);
  } catch (error) {
    console.error('Paylaşım önizlemesi hazırlanamadı:', error.message);
    return res.set('Cache-Control', 'no-store').redirect(302, new URL('/social-share/link-preview.jpg', shareWebOrigin()).href);
  }
});
router.get('/:type/:id', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  try {
    const item = await getSocialShare(req.params.type.toUpperCase(), req.params.id);
    const origin = shareWebOrigin(req.query.webOrigin);
    const destination = new URL(item.path, origin).href;
    // Production is only reachable over https, also where the proxy is not trusted.
    const protocol = process.env.NODE_ENV === 'production' ? 'https' : req.protocol;
    const preview = new URL(`/share/${item.type.toLowerCase()}/${encodeURIComponent(item.shareKey)}`, `${protocol}://${req.get('host')}`);
    preview.searchParams.set('webOrigin', origin);
    // A room keeps the photo its owner chose; everything else gets its own drawn image.
    const ownPhoto = item.type === 'SESSION' && item.imagePath !== DEFAULT_SESSION_COVER;
    const drawn = new URL(`${preview.pathname}/onizleme.jpg`, preview.origin);
    if (!ownPhoto) drawn.searchParams.set('v', previewVersion(await item.card()));
    const image = ownPhoto ? new URL(item.imagePath, origin).href : drawn.href;
    const size = ownPhoto ? '' : `<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="${PREVIEW_FORMAT.width}"><meta property="og:image:height" content="${PREVIEW_FORMAT.height}">`;
    const nonce = randomBytes(16).toString('base64');
    res.set('Content-Security-Policy', `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`);
    res.type('html').send(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(item.title)}</title><meta name="description" content="${escapeHtml(item.description)}"><meta property="og:site_name" content="Betik"><meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(item.title)}"><meta property="og:description" content="${escapeHtml(item.description)}"><meta property="og:url" content="${escapeHtml(preview.href)}"><meta property="og:image" content="${escapeHtml(image)}">${size}<meta property="og:image:alt" content="Betik paylaşım görseli"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(item.title)}"><meta name="twitter:description" content="${escapeHtml(item.description)}"><meta name="twitter:image" content="${escapeHtml(image)}"></head><body><h1>${escapeHtml(item.title)}</h1><p>${escapeHtml(item.description)}</p><a href="${escapeHtml(destination)}">Betik’te aç</a><script nonce="${nonce}">window.location.replace(${JSON.stringify(destination).replace(/</g, '\\u003c')});</script></body></html>`);
  } catch {
    res.status(404).type('html').send('<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>İçerik bulunamadı — Betik</title></head><body><p>Bu paylaşım artık mevcut değil veya herkese açık değil.</p></body></html>');
  }
});
export default router;
