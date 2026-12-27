import { jest } from '@jest/globals';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';
import { iyzicoSandboxConfigured, PRICE_LIST, subscriptionConfigProblems, subscriptionProviderName } from '../src/services/payments/config.js';
import { iyzicoProvider } from '../src/services/payments/iyzicoProvider.js';
import { paymentProvider } from '../src/services/payments/index.js';
import { planName, syncIyzicoPlans } from '../src/scripts/syncIyzicoPlans.js';
import { iyzicoRequest, validCheckoutUrl, verifyIyzicoSignature } from '../src/services/payments/iyzicoClient.js';

// No request leaves this process: the SDK's transport is replaced in every test.
const Resource = createRequire(import.meta.url)('iyzipay/lib/IyzipayResource');
const settings = { IYZICO_API_KEY: 'sandbox-test-api', IYZICO_SECRET_KEY: 'sandbox-test-secret', IYZICO_BASE_URL: 'https://sandbox-api.iyzipay.com' };
const original = { ...process.env };
let create;
beforeEach(() => {
  Object.assign(process.env, settings);
  create = jest.spyOn(Resource.prototype, 'create').mockImplementation((request, callback) => callback(null, { status: 'success', echoed: request.conversationId }));
});
afterEach(() => {
  jest.restoreAllMocks();
  for (const key of Object.keys(settings)) { if (key in original) process.env[key] = original[key]; else delete process.env[key]; }
});

const sign = values => createHmac('sha256', settings.IYZICO_SECRET_KEY).update(values.join(':')).digest('hex');

test('only a complete sandbox configuration is accepted, never the live API', async () => {
  expect(iyzicoSandboxConfigured()).toBe(true);
  for (const url of ['https://api.iyzipay.com', 'http://sandbox-api.iyzipay.com', 'https://sandbox-api.iyzipay.com.evil.test', 'bozuk', undefined]) {
    expect(iyzicoSandboxConfigured({ ...settings, IYZICO_BASE_URL: url })).toBe(false);
  }
  for (const key of ['IYZICO_API_KEY', 'IYZICO_SECRET_KEY']) expect(iyzicoSandboxConfigured({ ...settings, [key]: '' })).toBe(false);
  process.env.IYZICO_BASE_URL = 'https://api.iyzipay.com';
  expect(() => iyzicoRequest('checkoutFormInitialize', 'create', {})).toThrow('yapılandırılmamış');
  expect(create).not.toHaveBeenCalled();
});

test('a request resolves with the provider answer and hides transport errors', async () => {
  await expect(iyzicoRequest('checkoutFormInitialize', 'create', { conversationId: 'c1' })).resolves.toMatchObject({ status: 'success', echoed: 'c1' });
  create.mockImplementation((_, callback) => callback(new Error('gizli bağlantı ayrıntısı')));
  await expect(iyzicoRequest('checkoutFormInitialize', 'create', {})).rejects.toMatchObject({ message: 'iyzico bağlantısı kurulamadı.', extensions: { code: 'PROVIDER_UNAVAILABLE' } });
});

test('signatures cover every named field and ignore trailing zeros in prices', () => {
  const fields = ['paymentId', 'price', 'conversationId'];
  const result = { paymentId: '12', price: '149.90', conversationId: 'c1', signature: sign(['12', '149.9', 'c1']) };
  expect(() => verifyIyzicoSignature(result, fields)).not.toThrow();
  for (const change of [{ paymentId: '13' }, { price: '1.00' }, { conversationId: 'c2' }, { signature: 'a'.repeat(64) }, { signature: '' }, { signature: undefined }, { signature: 'kısa' }]) {
    expect(() => verifyIyzicoSignature({ ...result, ...change }, fields)).toThrow('imzası doğrulanamadı');
  }
});

test('only iyzico sandbox checkout pages are opened', () => {
  expect(validCheckoutUrl('https://sandbox-cpp.iyzipay.com/?token=1')).toBe(true);
  for (const url of ['javascript:alert(1)', 'http://sandbox-cpp.iyzipay.com', 'https://sandbox-cpp.iyzipay.com.evil.test', 'https://user@sandbox-cpp.iyzipay.com', 'https://sandbox-cpp.iyzipay.com:8443', 'https://cpp.iyzipay.com']) {
    expect(validCheckoutUrl(url)).toBe(false);
  }
});

describe('iyzico subscriptions', () => {
  const codes = Object.fromEntries(PRICE_LIST.map(price => [price.key, `plan-${price.key}`]));
  const calls = [];
  const answer = result => jest.spyOn(Resource.prototype, '_request').mockImplementation(function request(method, callback) {
    calls.push({ path: this._api[method].path, body: this._config.body }); callback(null, {}, typeof result === 'function' ? result(this._config.body) : result);
  });
  beforeEach(() => { calls.length = 0; process.env.IYZICO_PLAN_CODES = JSON.stringify(codes); process.env.IYZICO_MERCHANT_ID = '42'; });
  afterEach(() => { delete process.env.IYZICO_PLAN_CODES; delete process.env.IYZICO_MERCHANT_ID; });

  test('nine prices exist twice, with and without the trial', () => {
    expect(PRICE_LIST).toHaveLength(18);
    expect(PRICE_LIST.filter(price => price.trial).every(price => price.trialDays === 7)).toBe(true);
    expect(PRICE_LIST.find(price => price.key === 'READER_MONTHLY_STUDENT_TRIAL').amountMinor).toBe(2900);
  });

  test('a price change starts with the next period, and one whose answer was lost is found again', async () => {
    answer({ status: 'success', data: { referenceCode: 'yeni', parentReferenceCode: 'eski' } });
    expect(await iyzicoProvider.changePrice('eski', 'READER_MONTHLY_STANDARD')).toBe('yeni');
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ subscriptionReferenceCode: 'eski', newPricingPlanReferenceCode: 'plan-READER_MONTHLY_STANDARD', upgradePeriod: 'NEXT_PERIOD', useTrial: false });
    const items = [{ referenceCode: 'baska', parentReferenceCode: 'x', pricingPlanReferenceCode: 'plan-READER_MONTHLY_STANDARD' }];
    answer(body => body.parentReferenceCode ? { status: 'success', data: { items } } : { status: 'failure' });
    await expect(iyzicoProvider.changePrice('eski', 'READER_MONTHLY_STANDARD')).rejects.toMatchObject({ extensions: { code: 'PROVIDER_REFUSED' } });
    items.push({ referenceCode: 'yeni', parentReferenceCode: 'eski', pricingPlanReferenceCode: 'plan-READER_MONTHLY_STANDARD' });
    expect(await iyzicoProvider.changePrice('eski', 'READER_MONTHLY_STANDARD')).toBe('yeni');
  });

  test('a checkout sends our plan code and nothing but the buyer', async () => {
    answer({ status: 'success', token: 'belirtec', checkoutFormContent: '<script>1</script>' });
    const page = await iyzicoProvider.startCheckout({ checkoutId: 'c1', priceKey: 'READER_MONTHLY_STANDARD_TRIAL', callbackUrl: 'https://api.example.test/geri', buyer: { name: 'Ada', email: 'ada@example.test', address: 'Örnek Mahallesi 1' } });
    expect(page).toEqual({ token: 'belirtec', pageContent: '<div id="iyzipay-checkout-form" class="responsive"></div><script>1</script>' });
    expect(calls[0]).toMatchObject({ path: '/v2/subscription/checkoutform/initialize', body: { conversationId: 'c1', pricingPlanReferenceCode: 'plan-READER_MONTHLY_STANDARD_TRIAL', customer: { name: 'Ada', surname: 'Ada', email: 'ada@example.test' } } });
    expect(JSON.stringify(calls[0].body)).not.toMatch(/cardNumber|cvc|expire/i);
  });

  test('refusals and incomplete pages are errors without the provider message', async () => {
    const start = () => iyzicoProvider.startCheckout({ checkoutId: 'c1', priceKey: 'READER_MONTHLY_STANDARD', callbackUrl: 'x', buyer: { name: 'Ada Yaz', email: 'a@example.test', address: 'adres' } });
    answer({ status: 'failure', errorMessage: 'gizli ayrıntı' });
    await expect(start()).rejects.toMatchObject({ message: 'iyzico işlemi kabul etmedi.', extensions: { code: 'PROVIDER_REFUSED' } });
    answer({ status: 'success' });
    await expect(start()).rejects.toMatchObject({ extensions: { code: 'PROVIDER_UNAVAILABLE' } });
    process.env.IYZICO_PLAN_CODES = '{}';
    await expect(start()).rejects.toMatchObject({ extensions: { code: 'PAYMENTS_DISABLED' } });
  });

  test('a subscription record is read into our own words', async () => {
    const start = Date.parse('2027-01-01T00:00:00Z'), end = Date.parse('2027-02-01T00:00:00Z');
    const order = extra => ({ referenceCode: 'o1', price: 49, currencyCode: 'TRY', startPeriod: start, endPeriod: end, orderStatus: 'SUCCESS', paymentAttempts: [], ...extra });
    const item = orders => ({ referenceCode: 's1', customerReferenceCode: 'm1', pricingPlanReferenceCode: 'plan-READER_MONTHLY_STANDARD', subscriptionStatus: 'ACTIVE', trialDays: 0, startDate: start, customerEmail: 'ada@example.test', orders });
    answer({ status: 'success', data: { items: [item([order(), order({ referenceCode: 'o2', orderStatus: 'WAITING' }), order({ referenceCode: 'o3', orderStatus: 'WAITING', paymentAttempts: [{ paymentStatus: 'FAILED', errorMessage: 'gizli' }] })])] } });
    const record = await iyzicoProvider.retrieveSubscription('s1');
    expect(record).toMatchObject({ ref: 's1', customer: 'm1', priceKey: 'READER_MONTHLY_STANDARD', status: 'ACTIVE', trialEndsAt: null });
    expect(record.orders.map(entry => [entry.ref, entry.status, entry.amountMinor])).toEqual([['o1', 'PAID', 4900], ['o2', 'WAITING', 4900], ['o3', 'FAILED', 4900]]);
    expect(record.orders[0].endAt).toEqual(new Date(end));
    expect(JSON.stringify(record)).not.toMatch(/gizli|ada@/);
    answer({ status: 'success', data: { items: [] } });
    await expect(iyzicoProvider.retrieveSubscription('s1')).rejects.toMatchObject({ extensions: { code: 'PROVIDER_UNAVAILABLE' } });
  });

  test('a checkout result is only a success with a subscription in it', async () => {
    answer({ status: 'success', data: { referenceCode: 's1' } });
    expect(await iyzicoProvider.retrieveCheckout('t')).toEqual({ state: 'SUCCESS', subscription: 's1' });
    answer({ status: 'failure' });
    expect(await iyzicoProvider.retrieveCheckout('t')).toEqual({ state: 'UNFINISHED', subscription: null });
  });

  test('cancel and retry use the subscription and the failed order', async () => {
    answer({ status: 'success' });
    await iyzicoProvider.cancel('s1'); await iyzicoProvider.retryPayment('o1');
    expect(calls).toEqual([{ path: '/v2/subscription/subscriptions/{subscriptionReferenceCode}/cancel', body: { subscriptionReferenceCode: 's1' } }, { path: '/v2/subscription/operation/retry', body: { locale: 'tr', referenceCode: 'o1' } }]);
  });

  test('notifications follow the documented signature', () => {
    const body = { iyziEventType: 'subscription.order.success', iyziReferenceCode: 'b1', subscriptionReferenceCode: 's1', orderReferenceCode: 'o1', customerReferenceCode: 'm1' };
    const signature = createHmac('sha256', settings.IYZICO_SECRET_KEY).update(`${settings.IYZICO_SECRET_KEY}42subscription.order.successs1o1m1`).digest('hex');
    expect(iyzicoProvider.verifyWebhook(body, signature)).toEqual({ eventId: 'b1', type: 'PAYMENT', subscription: 's1', order: 'o1' });
    expect(() => iyzicoProvider.verifyWebhook({ ...body, orderReferenceCode: 'o2' }, signature)).toThrow('imzası doğrulanamadı');
    delete process.env.IYZICO_MERCHANT_ID;
    expect(() => iyzicoProvider.verifyWebhook(body, signature)).toThrow('imzası doğrulanamadı');
  });

  test('startup refuses production, missing keys and missing plan codes, but only when subscriptions are on', () => {
    const env = { ...settings, SUBSCRIPTIONS_ENABLED: 'true', IYZICO_PLAN_CODES: JSON.stringify(codes) };
    expect(subscriptionConfigProblems({})).toEqual([]);
    expect(subscriptionConfigProblems(env)).toEqual([]);
    expect(subscriptionConfigProblems({ ...env, NODE_ENV: 'production' })[0]).toContain('üretimde açılamaz');
    expect(subscriptionConfigProblems({ ...env, IYZICO_SECRET_KEY: '' })[0]).toContain('iyzico test ayarları eksik');
    expect(subscriptionConfigProblems({ ...env, IYZICO_PLAN_CODES: 'bozuk' })[0]).toContain('READER_MONTHLY_STANDARD');
    expect(subscriptionConfigProblems({ SUBSCRIPTIONS_ENABLED: 'true', SUBSCRIPTION_PROVIDER: 'fake' })).toEqual([]);
  });

  test('tests always get the fake provider, production never does', () => {
    expect(subscriptionProviderName({ NODE_ENV: 'test', SUBSCRIPTION_PROVIDER: 'iyzico' })).toBe('FAKE');
    expect(subscriptionProviderName({ NODE_ENV: 'production', SUBSCRIPTION_PROVIDER: 'fake' })).toBe('IYZICO_SANDBOX');
    expect(paymentProvider().name).toBe('FAKE');
    process.env.NODE_ENV = 'production';
    try { expect(() => paymentProvider('FAKE')).toThrow('production'); } finally { process.env.NODE_ENV = 'test'; }
  });

  test('plans are created once, and a new price becomes a new plan', async () => {
    create.mockRestore();
    const products = [], plans = [];
    jest.spyOn(Resource.prototype, '_request').mockImplementation(function request(method, callback) {
      const { path } = this._api[method], input = this._config.body || {}, list = path.includes('pricing-plans') ? plans : products;
      calls.push(method);
      if (method === 'create') { const item = { ...input, referenceCode: `kod-${list.length}-${input.name}` }; list.push(item); return callback(null, {}, { status: 'success', data: item }); }
      return callback(null, {}, { status: 'success', data: { items: list } });
    });
    const dry = await syncIyzicoPlans();
    expect([dry.missing.length, dry.codes, calls.includes('create')]).toEqual([22, {}, false]);
    const first = await syncIyzicoPlans({ apply: true });
    expect(Object.keys(first.codes).sort()).toEqual(PRICE_LIST.map(price => price.key).sort());
    expect(plans.find(plan => plan.name === 'READER_MONTHLY_STANDARD_TRIAL 4900')).toMatchObject({ price: '49.00', currencyCode: 'TRY', paymentInterval: 'MONTHLY', trialPeriodDays: 7, planPaymentType: 'RECURRING' });
    expect(await syncIyzicoPlans({ apply: true })).toMatchObject({ created: [], codes: first.codes });
    expect(planName({ key: 'A', amountMinor: 1 })).not.toBe(planName({ key: 'A', amountMinor: 2 }));
    answer({ status: 'failure', errorMessage: 'eklenti kapalı' });
    await expect(syncIyzicoPlans()).rejects.toThrow('eklenti kapalı');
  });
});
