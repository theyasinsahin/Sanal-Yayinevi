import { createHmac, timingSafeEqual } from 'node:crypto';
import { fail } from '../../utils/serviceGuards.js';

const TYPES = { 'subscription.order.success': 'PAYMENT', 'subscription.order.failure': 'PAYMENT_FAILED' };
const field = value => typeof value === 'string' && value.length > 0 && value.length <= 200 ? value : null;

/** iyzico's X-IYZ-SIGNATURE-V3 for subscription notifications. */
export const webhookSignature = (body, { secretKey, merchantId }) => createHmac('sha256', secretKey)
  .update(`${secretKey}${merchantId}${body.iyziEventType}${body.subscriptionReferenceCode}${body.orderReferenceCode}${body.customerReferenceCode}`).digest('hex');

/** The notification has no amount in it: it only says which subscription to ask the provider about. */
export function readWebhook(body, signature, keys) {
  const refused = () => fail('Bildirim imzası doğrulanamadı.', 'INVALID_SIGNATURE');
  if (!keys.secretKey || !keys.merchantId || !/^[a-f0-9]{64}$/i.test(signature || '') || !body || typeof body !== 'object') throw refused();
  if (!timingSafeEqual(Buffer.from(webhookSignature(body, keys), 'hex'), Buffer.from(signature, 'hex'))) throw refused();
  const event = { eventId: field(body.iyziReferenceCode), type: TYPES[body.iyziEventType] || null, subscription: field(body.subscriptionReferenceCode), order: field(body.orderReferenceCode) };
  if (!event.eventId || !event.subscription) throw fail('Bildirim eksik.', 'BAD_USER_INPUT');
  return event;
}
