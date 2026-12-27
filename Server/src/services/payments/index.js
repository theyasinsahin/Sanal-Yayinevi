// The payment provider behind one small interface, so that subscriptions never depend on iyzico's own words:
//   startCheckout({ checkoutId, priceKey, callbackUrl, buyer }) → { token, pageContent }
//   retrieveCheckout(token)      → { state: SUCCESS | FAILED | UNFINISHED, subscription }
//   retrieveSubscription(ref)    → { ref, customer, priceKey, status, startedAt, trialEndsAt, orders: [{ ref, status: PAID | WAITING | FAILED, currency, amountMinor, startAt, endAt }] }
//   changePrice(ref, priceKey)   → the ref of the successor, which charges the new price from the next period on
//   cancel(ref), retryPayment(orderRef), verifyWebhook(body, signature) → { eventId, type, subscription, order }
import { fakeProvider } from './fakeProvider.js';
import { iyzicoProvider } from './iyzicoProvider.js';
import { subscriptionProviderName } from './config.js';

export { priceKey, subscriptionConfigProblems, subscriptionProviderName } from './config.js';
const providers = { FAKE: fakeProvider, IYZICO_SANDBOX: iyzicoProvider };
/** The provider for new purchases, or the one an earlier purchase was made with. */
export function paymentProvider(name = subscriptionProviderName()) {
  if (name === 'FAKE' && process.env.NODE_ENV === 'production') throw new Error('The fake payment provider cannot run in production.');
  return providers[name];
}
