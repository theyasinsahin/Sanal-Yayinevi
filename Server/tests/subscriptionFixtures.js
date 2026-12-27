import { createHash } from 'node:crypto';
import SubscriptionCheckout from '../src/models/subscriptionCheckout.js';
import { LEGAL_DOCUMENTS, PURCHASE_CONSENTS } from '../src/config/legalVersions.js';
import { fakeBank } from '../src/services/payments/fakeProvider.js';
import { checkoutByToken, finishCheckout, startSubscription } from '../src/services/subscriptionService.js';
import User from '../src/models/user.js';
import Subscription from '../src/models/subscription.js';
import { priceOf } from '../src/config/plans.js';

export const DAY = 86400000;
let count = 0;
export const member = (extra = {}) => User.create({ username: `uye${++count}`, fullName: 'Deneme Üyesi', email: `uye${count}@example.test`, password: 'hash', isVerified: true, ...extra });
/** A stored subscription in any state, without going through a payment. */
export const subscription = (user, plan = 'READER', extra = {}) => Subscription.create({
  userId: user._id, plan, period: 'MONTHLY', priceMinor: priceOf(plan, 'MONTHLY'), status: 'ACTIVE', provider: 'FAKE',
  currentPeriodStart: new Date(Date.now() - 5 * DAY), currentPeriodEnd: new Date(Date.now() + 25 * DAY),
  providerRefs: { subscription: `sub-${++count}` }, ...extra,
});
/** Runs with subscriptions on sale and restores the environment afterwards. */
export async function onSale(run) {
  const before = process.env.SUBSCRIPTIONS_ENABLED;
  process.env.SUBSCRIPTIONS_ENABLED = 'true';
  try { return await run(); } finally { if (before === undefined) delete process.env.SUBSCRIPTIONS_ENABLED; else process.env.SUBSCRIPTIONS_ENABLED = before; }
}

/** An adult buyer whose birth date is known. */
export const buyer = (extra = {}) => member({ birthDate: '1990-05-20', birthDateSource: 'USER', ...extra });
export const consents = () => PURCHASE_CONSENTS.map(type => ({ type, version: LEGAL_DOCUMENTS[type].version }));
export const invoice = { type: 'INDIVIDUAL', name: 'Deneme Üyesi', address: 'Örnek Mahallesi 1, Ankara' };
export const tokenOf = async url => (await SubscriptionCheckout.findOne({ pageKeyHash: createHash('sha256').update(url.split('/').at(-1)).digest('hex') })).token;
/** Buys a package through the fake provider and returns the stored subscription. */
export async function buy(user, choice = {}, { now = new Date(), result = 'SUCCESS', changes } = {}) {
  const { url } = await startSubscription({ user }, { plan: 'READER', period: 'MONTHLY', consents: consents(), invoice, ...choice }, { now });
  const token = await tokenOf(url);
  fakeBank.decide(token, result, changes);
  const checkout = await finishCheckout(await checkoutByToken(token), { now });
  return { checkout, subscription: checkout.subscriptionId && await Subscription.findById(checkout.subscriptionId) };
}
