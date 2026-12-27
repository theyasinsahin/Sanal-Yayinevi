import express, { Router } from 'express';
import { consumeRate } from '../security/rateLimit.js';
import { renderRecapImage, weeklyReportImage, yearCards } from '../services/recapImage.js';
import { isUnsubscribeToken, reportByImageToken, unsubscribe } from '../services/weeklyReportService.js';
import { yearByImageToken } from '../services/yearInReviewService.js';
import { clientUrl } from '../utils/serverUrl.js';

const router = Router(), TOKEN = /^[\w-]{32}$/u;
const ip = req => req.ip || req.socket.remoteAddress;
const page = (title, body) => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} — Betik</title></head><body><h1>${title}</h1>${body}</body></html>`;
router.use((req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' }); next(); });

// Opening the link changes nothing: mail programs open links to check them. The button does, and so does the one-click request of the mail program.
router.get('/unsubscribe', async (req, res) => {
  try {
    await consumeRate('report-unsubscribe', ip(req), 60, 15 * 60000);
    if (!await isUnsubscribeToken(req.query.token)) return res.status(404).type('html').send(page('Bağlantı geçersiz', `<p>Karne e-postasını <a href="${clientUrl('/profile?sekme=settings&bolum=bildirimler')}">Ayarlar › Bildirimler</a> bölümünden kapatabilirsin.</p>`));
    res.set('Content-Security-Policy', "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    return res.type('html').send(page('Karne e-postasını kapat', '<p>Haftalık okuma karnesi artık e-postana gelmeyecek. Karnelerin sitede durur.</p><form method="post"><button type="submit">E-postayı kapat</button></form>'));
  } catch (error) { return res.status(error.extensions?.code === 'RATE_LIMITED' ? 429 : 503).type('html').send(page('Şu anda açılamadı', '<p>Lütfen biraz sonra yeniden dene.</p>')); }
});
router.post('/unsubscribe', express.urlencoded({ extended: false, limit: '1kb' }), async (req, res) => {
  try {
    await consumeRate('report-unsubscribe', ip(req), 60, 15 * 60000);
    if (!await unsubscribe(req.query.token)) return res.status(404).type('html').send(page('Bağlantı geçersiz', '<p>Bu bağlantı artık çalışmıyor.</p>'));
    return res.type('html').send(page('Kapatıldı', '<p>Haftalık karne artık e-postana gelmeyecek. İstersen Ayarlar › Bildirimler bölümünden yeniden açabilirsin.</p>'));
  } catch (error) { return res.status(error.extensions?.code === 'RATE_LIMITED' ? 429 : 503).type('html').send(page('Şu anda kapatılamadı', '<p>Lütfen biraz sonra yeniden dene.</p>')); }
});

/** Whoever has the random address may see the picture; it says nothing about whose week it was. */
async function picture(req, res, token, draw) {
  if (!TOKEN.test(token || '')) return res.status(404).end();
  try {
    await consumeRate('report-image', ip(req), 120, 15 * 60000);
    const image = await draw(token);
    if (!image) return res.status(404).end();
    return res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin' }).send(image);
  } catch (error) {
    if (error.extensions?.code !== 'RATE_LIMITED') console.error('Report image failed:', error.name);
    return res.status(error.extensions?.code === 'RATE_LIMITED' ? 429 : 503).end();
  }
}
router.get('/yil/:token/:card.png', (req, res) => picture(req, res, req.params.token, async token => {
  const record = Object.hasOwn(yearCards, req.params.card) && await yearByImageToken(token), card = record && yearCards[req.params.card](record);
  return card && renderRecapImage(card);
}));
router.get('/:file', (req, res) => picture(req, res, /^(.+)\.png$/u.exec(req.params.file)?.[1], async token => {
  const report = await reportByImageToken(token);
  return report && weeklyReportImage(report);
}));
export default router;
