// Answers, against the iyzico SANDBOX, the questions its documentation leaves open. Run it by hand;
// tests never do. It uses made-up buyers and stores nothing in the database.
//
//   npm run iyzico:verify -- durum                  Is the subscription add-on on for this account?
//   npm run iyzico:verify -- alanlar                Which buyer fields may be left out?
//   npm run iyzico:verify -- odeme <fiyat> [e-posta] Writes a payment page to a file; open it and pay with a test card.
//                                                   Pay twice with the same address to see if a second package is allowed.
//   npm run iyzico:verify -- sonuc <belirteç>       How the payment ended, and the subscription as Betik reads it.
//   npm run iyzico:verify -- fiyat <abonelik> <fiyat>  Moves to another price from the next period on, then shows old and new.
//   npm run iyzico:verify -- iptal <abonelik>       Cancels, then shows whether it ended at once or at the end of the period.
import 'dotenv/config';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { iyzicoPlanCodes, PRICE_LIST } from '../services/payments/config.js';
import { iyzicoRequest } from '../services/payments/iyzicoClient.js';
import { iyzicoProvider } from '../services/payments/iyzicoProvider.js';

const BUYER = 'betik-deneme@example.com', CALLBACK = 'http://localhost:5001/api/subscriptions/callback';
const show = value => console.log(JSON.stringify(value, null, 2));
const outcome = result => ({ status: result.status, errorCode: result.errorCode, errorMessage: result.errorMessage });

const commands = {
  async durum() { const result = await iyzicoRequest('subscriptionProduct', 'retrieveList', { locale: 'tr', page: 1, count: 10 }); show({ ...outcome(result), urunler: result.data?.items?.map(item => item.name) }); },
  async alanlar() {
    const address = { contactName: 'Deneme Alıcı', address: 'Örnek Mahallesi 1', city: 'İstanbul', country: 'Turkey' };
    const customer = { name: 'Deneme', surname: 'Alıcı', email: BUYER, identityNumber: '11111111111', gsmNumber: '+905350000000', billingAddress: address, shippingAddress: address };
    const pricingPlanReferenceCode = Object.values(iyzicoPlanCodes())[0];
    for (const field of [null, 'identityNumber', 'gsmNumber', 'billingAddress', 'shippingAddress']) {
      const { [field]: _, ...rest } = customer;
      const result = await iyzicoRequest('subscriptionCheckoutForm', 'initialize', { locale: 'tr', callbackUrl: CALLBACK, pricingPlanReferenceCode, subscriptionInitialStatus: 'ACTIVE', customer: rest });
      show({ eksikAlan: field || 'yok', ...outcome(result) });
    }
  },
  async odeme(priceKey, email = BUYER) {
    if (!PRICE_LIST.some(price => price.key === priceKey)) throw new Error(`Fiyat anahtarı seçin: ${PRICE_LIST.map(price => price.key).join(', ')}`);
    const { token, pageContent } = await iyzicoProvider.startCheckout({ checkoutId: `deneme-${Date.now()}`, priceKey, callbackUrl: CALLBACK, buyer: { name: 'Deneme Alıcı', email, address: 'Örnek Mahallesi 1' } });
    const file = path.join(tmpdir(), 'betik-iyzico-odeme.html');
    await writeFile(file, `<!doctype html><meta charset="utf-8"><title>iyzico deneme</title>${pageContent}`);
    show({ sayfa: file, belirtec: token });
  },
  async sonuc(token) {
    const result = await iyzicoProvider.retrieveCheckout(token);
    show(result.subscription ? { ...result, kayit: await iyzicoProvider.retrieveSubscription(result.subscription) } : result);
  },
  async fiyat(ref, priceKey) { const next = await iyzicoProvider.changePrice(ref, priceKey); show({ eski: await iyzicoProvider.retrieveSubscription(ref), yeni: await iyzicoProvider.retrieveSubscription(next) }); },
  async iptal(ref) { await iyzicoProvider.cancel(ref); show(await iyzicoProvider.retrieveSubscription(ref)); },
};

const [command, ...args] = process.argv.slice(2);
try {
  if (!Object.hasOwn(commands, command || '')) throw new Error(`Komut seçin: ${Object.keys(commands).join(', ')}`);
  await commands[command](...args);
} catch (error) { console.error(error.message); process.exitCode = 1; }
