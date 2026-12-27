// A payment provider that lives in memory: tests and local development only, never production (index.js).
// It renews by its own clock, like the real one, and forgets everything when the server restarts.
import { randomUUID } from 'node:crypto';
import { fail } from '../../utils/serviceGuards.js';
import { PRICE_LIST } from './config.js';
import { readWebhook, webhookSignature } from './webhookSignature.js';

const DAY_MS = 86400000;
const KEYS = { secretKey: 'fake-provider-secret', merchantId: 'fake-merchant' };
const checkouts = new Map(), subscriptions = new Map();
let clock = () => new Date(), offline = false;

export function addPeriod(date, period) {
  const next = new Date(date), day = next.getUTCDate();
  next.setUTCDate(1); next.setUTCMonth(next.getUTCMonth() + (period === 'YEARLY' ? 12 : 1));
  next.setUTCDate(Math.min(day, new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate()));
  return next;
}
const reachable = () => { if (offline) throw fail('Ödeme sağlayıcısına ulaşılamadı.', 'PROVIDER_UNAVAILABLE'); };
const known = ref => { const record = subscriptions.get(ref); if (!record) throw fail('Ödeme sağlayıcısı bu aboneliği tanımıyor.', 'PROVIDER_UNAVAILABLE'); return record; };
const charge = (record, startAt) => record.orders.push({ ref: randomUUID(), status: record.declined ? 'FAILED' : 'PAID', currency: 'TRY', amountMinor: record.amountMinor, startAt, endAt: addPeriod(startAt, record.period) });

/** Charges every period that has begun, until a charge is declined or the subscription is canceled. */
function advance(record) {
  const now = clock();
  if (['CANCELED', 'UPGRADED'].includes(record.status)) return;
  const first = record.firstChargeAt || record.trialEndsAt;
  if (!record.orders.length && first <= now) charge(record, first);
  let last = record.orders.at(-1);
  while (last?.status === 'PAID' && last.endAt <= now) { charge(record, last.endAt); last = record.orders.at(-1); }
  record.status = last?.status === 'FAILED' ? 'UNPAID' : 'ACTIVE';
}

export const fakeProvider = {
  name: 'FAKE',
  pageSources: { script: null, style: "'unsafe-inline'", other: null },
  async startCheckout({ checkoutId, priceKey }) {
    reachable();
    const token = randomUUID();
    checkouts.set(token, { checkoutId, priceKey, state: 'UNFINISHED', subscription: null });
    const choice = (result, label) => `<form method="post" action="/api/subscriptions/fake"><input type="hidden" name="token" value="${token}"><input type="hidden" name="result" value="${result}"><button>${label}</button></form>`;
    return { token, pageContent: `<p>Bu sahte bir ödeme sayfasıdır. Kart bilgisi istenmez, para çekilmez.</p>${choice('SUCCESS', 'Ödemeyi onayla')}${choice('FAILED', 'Ödemeyi reddet')}` };
  },
  async retrieveCheckout(token) {
    reachable();
    const { state, subscription } = checkouts.get(token) || { state: 'UNFINISHED', subscription: null };
    return { state, subscription };
  },
  async retrieveSubscription(ref) {
    reachable();
    const record = known(ref); advance(record);
    return { ref, customer: record.customer, priceKey: record.priceKey, status: record.status, startedAt: record.startedAt, trialEndsAt: record.trialEndsAt, orders: record.orders.map(order => ({ ...order })) };
  },
  async changePrice(ref, priceKey) {
    reachable();
    const record = known(ref); advance(record);
    if (record.successor) return record.successor;
    if (record.status === 'CANCELED') throw fail('Abonelik iptal edilmiş.', 'PROVIDER_REFUSED');
    const price = PRICE_LIST.find(item => item.key === priceKey), successor = randomUUID();
    subscriptions.set(successor, { ...record, priceKey, amountMinor: price.amountMinor, orders: [], firstChargeAt: record.orders.at(-1)?.endAt || record.trialEndsAt });
    Object.assign(record, { status: 'UPGRADED', successor });
    return successor;
  },
  async cancel(ref) { reachable(); const record = known(ref); advance(record); record.status = 'CANCELED'; },
  async retryPayment(order) {
    reachable();
    const failed = [...subscriptions.values()].flatMap(record => record.orders.map(item => ({ record, item }))).find(({ item }) => item.ref === order && item.status === 'FAILED');
    if (!failed || failed.record.declined) throw fail('Ödeme alınamadı.', 'PROVIDER_REFUSED');
    failed.item.status = 'PAID'; failed.record.status = 'ACTIVE';
  },
  verifyWebhook: (body, signature) => readWebhook(body, signature, KEYS),
};

/** What the buyer, the bank and the calendar do. Used by the fake payment page and by tests. */
export const fakeBank = {
  decide(token, result, changes = {}) {
    const checkout = checkouts.get(token);
    if (!checkout || checkout.state !== 'UNFINISHED') return;
    if (result !== 'SUCCESS') { checkout.state = 'FAILED'; return; }
    const price = PRICE_LIST.find(item => item.key === checkout.priceKey), now = clock(), ref = randomUUID();
    const record = { priceKey: price.key, period: price.period, amountMinor: price.amountMinor, customer: randomUUID(), startedAt: now, status: 'ACTIVE', declined: false, orders: [],
      trialEndsAt: price.trial ? new Date(now.getTime() + price.trialDays * DAY_MS) : null, ...changes };
    if (!record.trialEndsAt) charge(record, now);
    subscriptions.set(ref, record);
    Object.assign(checkout, { state: 'SUCCESS', subscription: ref });
  },
  decline(ref, declined = true) { known(ref).declined = declined; },
  record: ref => subscriptions.get(ref),
  setClock(now) { clock = now; },
  setOffline(value) { offline = value; },
  sign: body => webhookSignature(body, KEYS),
  reset() { checkouts.clear(); subscriptions.clear(); clock = () => new Date(); offline = false; },
};
