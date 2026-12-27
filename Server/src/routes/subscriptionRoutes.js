import express, { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { consumeRate } from '../security/rateLimit.js';
import { featureEnabled } from '../config/environment.js';
import { subscriptionProviderName } from '../services/payments/index.js';
import { fakeBank } from '../services/payments/fakeProvider.js';
import { checkoutByToken, finishCheckout, handleWebhook, openCheckoutPage } from '../services/subscriptionService.js';

const router = Router();
const clientUrl = path => new URL(path, process.env.CLIENT_URL || 'http://localhost:3000').href;
const page = (title, body) => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} — Betik</title><style>body{margin:0 auto;max-width:640px;padding:32px 16px;font:17px/1.7 Georgia,serif;color:#1a1a1a;background:#fafaf8}button{font:inherit;padding:12px 20px;margin:6px 0;cursor:pointer}</style></head><body><h1>${title}</h1>${body}</body></html>`;
const ip = req => req.ip || req.socket.remoteAddress;

router.use((req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }); next(); });

// The payment page. The card is typed into the provider's own form; Betik never receives it.
router.get('/checkout/:pageKey', async (req, res) => {
  try {
    await consumeRate('subscription-page', ip(req), 60, 15 * 60000);
    const checkout = featureEnabled('subscriptions') && await openCheckoutPage(req.params.pageKey);
    if (!checkout) return res.status(410).type('html').send(page('Bu ödeme sayfası artık açık değil', `<p>Ödeme sayfası bir kez ve 30 dakika içinde açılır. Kartından para çekilmediyse yeniden başlayabilirsin.</p><p><a href="${clientUrl('/paketler')}">Paketlere dön</a></p>`));
    // Browsers apply form-action to every redirect, and the callback ends on the web app.
    const forms = `form-action 'self' ${new URL(clientUrl('/')).origin}`;
    const { script, style, other } = checkout.sources, nonce = randomBytes(16).toString('base64');
    // Replaces the closed policy of the API for this one page.
    res.set('Content-Security-Policy', [`default-src 'none'`, `script-src 'nonce-${nonce}'${script ? ` ${script}` : ''}`, `style-src ${style}`, ...(other ? [`frame-src ${other}`, `connect-src ${other}`, `img-src ${other} data:`, `font-src ${other}`, `${forms} ${other}`] : [forms]), `base-uri 'none'`, `frame-ancestors 'none'`].join('; '));
    return res.type('html').send(page('Güvenli ödeme', checkout.content.replaceAll('<script', `<script nonce="${nonce}"`)));
  } catch (error) {
    const limited = error.extensions?.code === 'RATE_LIMITED';
    return res.status(limited ? 429 : 503).type('html').send(page('Ödeme sayfası açılamadı', '<p>Lütfen biraz sonra yeniden dene.</p>'));
  }
});

// The provider sends the buyer's browser here. It only carries a token; the result is asked from the provider.
router.post('/callback', async (req, res) => {
  const done = (result, plan) => res.redirect(303, clientUrl(`/abonelik/sonuc?durum=${result}${plan ? `&paket=${plan}` : ''}`));
  try {
    await consumeRate('subscription-callback', ip(req), 30, 15 * 60000);
    const checkout = await checkoutByToken(req.body?.token);
    if (!checkout) return done('basarisiz');
    const finished = await finishCheckout(checkout);
    return done({ COMPLETED: 'basarili', PENDING: 'bekliyor', MISMATCH: 'inceleniyor' }[finished?.state] || 'basarisiz', checkout.plan);
  } catch (error) {
    // The hourly job finishes it: a provider that is slow now must not look like a refused card.
    console.error('SUBSCRIPTION_CALLBACK_FAILED', error.extensions?.code || error.name);
    return done('bekliyor');
  }
});

// Decides the fake payment page's outcome. Does not exist while the real provider is configured.
router.post('/fake', (req, res) => {
  if (subscriptionProviderName() !== 'FAKE') return res.status(404).json({ error: 'NOT_FOUND' });
  fakeBank.decide(req.body?.token, req.body?.result);
  return res.redirect(307, '/api/subscriptions/callback');
});
export default router;

const readBody = express.json({ limit: '16kb', inflate: false });
/** Mounted before the general body parser, so that nothing larger is ever read for an unsigned caller. */
export function subscriptionWebhook(req, res) {
  readBody(req, res, async failure => {
    if (failure) return res.status(400).json({ error: 'BAD_REQUEST' });
    try {
      await consumeRate('subscription-webhook', ip(req), 300, 15 * 60000);
      await handleWebhook(req.body, req.get('x-iyz-signature-v3'));
      return res.json({ status: 'ok' });
    } catch (error) {
      const code = error.extensions?.code;
      if (code === 'INVALID_SIGNATURE') { console.error('SUBSCRIPTION_WEBHOOK_REFUSED'); return res.status(401).json({ error: 'INVALID_SIGNATURE' }); }
      if (code === 'BAD_USER_INPUT') return res.status(400).json({ error: 'BAD_REQUEST' });
      if (code === 'RATE_LIMITED') return res.status(429).json({ error: 'RATE_LIMITED' });
      // Not 200: the provider sends it again.
      return res.status(503).json({ error: 'TRY_AGAIN' });
    }
  });
}
