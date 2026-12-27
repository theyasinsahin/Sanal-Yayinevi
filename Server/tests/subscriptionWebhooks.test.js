import { jest } from '@jest/globals';
import express from 'express';
import { once } from 'node:events';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { buy, buyer, consents, invoice, subscription as stored, tokenOf } from './subscriptionFixtures.js';
import Subscription from '../src/models/subscription.js';
import SubscriptionEvent from '../src/models/subscriptionEvent.js';
import SecurityRateBucket from '../src/models/securityRateBucket.js';
import * as service from '../src/services/subscriptionService.js';
import { fakeBank } from '../src/services/payments/fakeProvider.js';
import routes, { subscriptionWebhook } from '../src/routes/subscriptionRoutes.js';

let server, base, now, user;
const clientUrl = process.env.CLIENT_URL;
beforeAll(async () => {
  Object.assign(process.env, { SUBSCRIPTIONS_ENABLED: 'true', CLIENT_URL: 'https://client.example.test' });
  await connect(); await Promise.all([Subscription, SubscriptionEvent, SecurityRateBucket].map(model => model.init()));
  const app = express();
  app.post('/api/subscriptions/webhook', subscriptionWebhook);
  app.use(express.urlencoded({ extended: false })); app.use('/api/subscriptions', routes);
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/subscriptions`;
});
afterAll(async () => {
  delete process.env.SUBSCRIPTIONS_ENABLED; if (clientUrl === undefined) delete process.env.CLIENT_URL; else process.env.CLIENT_URL = clientUrl;
  server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await closeDatabase();
});
beforeEach(async () => { jest.spyOn(console, 'error').mockImplementation(() => {}); now = new Date(); fakeBank.reset(); fakeBank.setClock(() => now); user = await buyer(); });
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });

const body = (item, extra = {}) => ({ iyziEventType: 'subscription.order.success', iyziReferenceCode: 'bildirim-1', subscriptionReferenceCode: item.providerRefs.subscription, orderReferenceCode: 'siparis-1', customerReferenceCode: 'musteri-1', ...extra });
const notify = (payload, signature = fakeBank.sign(payload)) => fetch(`${base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', ...(signature ? { 'x-iyz-signature-v3': signature } : {}) }, body: JSON.stringify(payload) });
const form = (path, values) => fetch(`${base}${path}`, { method: 'POST', redirect: 'manual', body: new URLSearchParams(values) });
const paidReader = async () => { await stored(user, 'READER', { open: false, status: 'EXPIRED' }); return (await buy(user, {}, { now })).subscription; };

describe('notifications', () => {
  test('a renewal notification moves the period; the same one again changes nothing', async () => {
    const item = await paidReader(); now = new Date(item.currentPeriodEnd.getTime() + 1000);
    expect((await notify(body(item))).status).toBe(200);
    const renewed = await Subscription.findById(item._id);
    expect(renewed.currentPeriodEnd > item.currentPeriodEnd).toBe(true);
    const count = await SubscriptionEvent.countDocuments();
    for (const response of await Promise.all([notify(body(item)), notify(body(item))])) expect(response.status).toBe(200);
    expect(await SubscriptionEvent.countDocuments()).toBe(count);
    expect((await Subscription.findById(item._id)).currentPeriodEnd).toEqual(renewed.currentPeriodEnd);
  });

  test('two different notifications about one payment count it once', async () => {
    const item = await paidReader(); now = new Date(item.currentPeriodEnd.getTime() + 1000);
    await Promise.all(['a', 'b', 'c'].map(name => notify(body(item, { iyziReferenceCode: name }))));
    expect(await SubscriptionEvent.countDocuments({ subscriptionId: item._id, type: 'PAYMENT' })).toBe(2);
  });

  test('a notification that claims success opens nothing by itself', async () => {
    const item = await paidReader(); fakeBank.decline(item.providerRefs.subscription);
    now = new Date(item.currentPeriodEnd.getTime() + 1000);
    await notify(body(item));
    expect(await Subscription.findById(item._id)).toMatchObject({ status: 'PAST_DUE', currentPeriodEnd: item.currentPeriodEnd });
  });

  test('a late failure does not take back a paid period', async () => {
    const item = await paidReader();
    await notify(body(item, { iyziEventType: 'subscription.order.failure' }));
    expect(await Subscription.findById(item._id)).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: item.currentPeriodEnd });
  });

  test.each([['missing', null], ['wrong', 'a'.repeat(64)], ['malformed', 'kısa']])('a %s signature is refused and leaves no trace', async (_, signature) => {
    const item = await paidReader(), count = await SubscriptionEvent.countDocuments();
    expect((await notify(body(item), signature && encodeURI(signature))).status).toBe(401);
    expect(await SubscriptionEvent.countDocuments()).toBe(count);
  });

  test('a signature covers the named subscription', async () => {
    const item = await paidReader(), payload = body(item);
    expect((await notify({ ...payload, subscriptionReferenceCode: 'baska' }, fakeBank.sign(payload))).status).toBe(401);
  });

  test('while the provider cannot be asked the answer is not 200, and the repeat does the work', async () => {
    const item = await paidReader(); now = new Date(item.currentPeriodEnd.getTime() + 1000);
    fakeBank.setOffline(true); expect((await notify(body(item))).status).toBe(503);
    fakeBank.setOffline(false); expect((await notify(body(item))).status).toBe(200);
    expect((await Subscription.findById(item._id)).currentPeriodEnd > now).toBe(true);
  });

  test('an unknown subscription is acknowledged; oversized and broken bodies are refused', async () => {
    expect((await notify(body({ providerRefs: { subscription: 'bilinmeyen' } }))).status).toBe(200);
    expect((await fetch(`${base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })).status).toBe(400);
    expect((await fetch(`${base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: 'x'.repeat(20000) }) })).status).toBe(400);
  });
});

describe('payment page and return', () => {
  const begin = () => service.startSubscription({ user }, { plan: 'READER', period: 'MONTHLY', consents: consents(), invoice });

  test('the page has its own narrow policy, opens once and is never cached', async () => {
    const key = (await begin()).url.split('/').at(-1), response = await fetch(`${base}/checkout/${key}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-security-policy')).toMatch(/default-src 'none'.*form-action 'self' https:\/\/client\.example\.test.*frame-ancestors 'none'/);
    expect(await response.text()).toContain('Kart bilgisi istenmez');
    expect((await fetch(`${base}/checkout/${key}`)).status).toBe(410);
    expect((await fetch(`${base}/checkout/bozuk`)).status).toBe(410);
  });

  test.each([['SUCCESS', 'basarili'], ['FAILED', 'basarisiz']])('%s returns to the result page', async (result, shown) => {
    const token = await tokenOf((await begin()).url);
    const step = await form('/fake', { token, result });
    expect(step.status).toBe(307);
    const done = await form('/callback', { token });
    expect(done.status).toBe(303);
    expect(done.headers.get('location')).toBe(`https://client.example.test/abonelik/sonuc?durum=${shown}&paket=READER`);
    expect(await Subscription.countDocuments({ open: true })).toBe(result === 'SUCCESS' ? 1 : 0);
  });

  test('a return without a payment, with a foreign token or while the provider is down opens nothing', async () => {
    const token = await tokenOf((await begin()).url);
    expect((await form('/callback', { token, durum: 'basarili' })).headers.get('location')).toContain('durum=bekliyor');
    expect((await form('/callback', { token: 'uydurma' })).headers.get('location')).toContain('durum=basarisiz');
    fakeBank.setOffline(true);
    expect((await form('/callback', { token })).headers.get('location')).toContain('durum=bekliyor');
    expect(await Subscription.countDocuments()).toBe(0);
  });

  test('the fake bank does not exist next to the real provider', async () => {
    process.env.NODE_ENV = 'development';
    try { expect((await form('/fake', { token: 'x', result: 'SUCCESS' })).status).toBe(404); } finally { process.env.NODE_ENV = 'test'; }
  });
});
