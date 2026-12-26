import Iyzipay from 'iyzipay';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { fail } from '../../utils/serviceGuards.js';
import { IYZICO_SANDBOX_URL, iyzicoSandboxConfigured } from './config.js';

export function assertIyzicoSandbox() {
  if (!iyzicoSandboxConfigured()) throw fail('iyzico test ödemeleri yapılandırılmamış.', 'PAYMENTS_DISABLED');
}

// A fresh SDK instance per request avoids its mutable request-body configuration
// crossing concurrent payments.
export function iyzicoRequest(resource, method, input) {
  assertIyzicoSandbox();
  const client = new Iyzipay({ apiKey: process.env.IYZICO_API_KEY, secretKey: process.env.IYZICO_SECRET_KEY, uri: IYZICO_SANDBOX_URL });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(fail('iyzico yanıtı alınamadı. Aynı işlemi yeniden sorgulayın.', 'PROVIDER_UNAVAILABLE')), 20000);
    client[resource][method](input, (error, result) => {
      clearTimeout(timer);
      if (error || !result) reject(fail('iyzico bağlantısı kurulamadı.', 'PROVIDER_UNAVAILABLE'));
      else resolve(result);
    });
  });
}

export function verifyIyzicoSignature(result, fields) {
  const values = fields.map(field => ['price', 'paidPrice'].includes(field) && result[field] != null ? String(Number(result[field])) : String(result[field] ?? ''));
  const expected = createHmac('sha256', process.env.IYZICO_SECRET_KEY).update(values.join(':')).digest('hex');
  if (!/^[a-f0-9]{64}$/i.test(result.signature || '') || !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(result.signature, 'hex'))) {
    throw fail('iyzico yanıt imzası doğrulanamadı.', 'PAYMENT_MISMATCH');
  }
}

export function validCheckoutUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && ['sandbox-cpp.iyzipay.com', 'sandbox-api.iyzipay.com'].includes(url.hostname);
  } catch { return false; }
}
