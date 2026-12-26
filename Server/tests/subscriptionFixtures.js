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
