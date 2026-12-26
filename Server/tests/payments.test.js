import { jest } from '@jest/globals';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';
import { iyzicoSandboxConfigured } from '../src/services/payments/config.js';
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
