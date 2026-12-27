// The student price lasts as long as the verification. A month before it runs out the member is told; without a new
// verification the package goes on at the standard price from the first renewal after that date.
import StudentVerification from '../models/studentVerification.js';
import Subscription from '../models/subscription.js';
import SubscriptionNotice from '../models/subscriptionNotice.js';
import { priceOf } from '../config/plans.js';
import { DAY_MS } from './entitlementService.js';
import { paymentProvider, priceKey } from './payments/index.js';
import { record } from './subscriptionEvents.js';

export const NOTICE_DAYS = 30;
/** Nobody pays more without having been told at least this long before the charge. */
const LEAST_NOTICE_DAYS = 7;
/** The provider has to know the new price before it charges the next period. */
const MOVE_DAYS_BEFORE = 2;
const LIVE = ['TRIALING', 'ACTIVE'];
const standardPrice = subscription => priceOf(subscription.plan, subscription.period);

/** Until when the student price holds, and what the next charge will be. */
export async function studentTerms(subscription) {
  if (subscription.priceVariant !== 'STUDENT') return { until: null, renewalMinor: subscription.priceMinor, ends: false };
  const verification = await StudentVerification.findOne({ userId: subscription.userId, verifiedAt: { $ne: null } }).select('expiresAt').lean();
  const until = verification?.expiresAt || null;
  const ends = !(until > subscription.currentPeriodEnd) && Boolean(await SubscriptionNotice.exists({ subscriptionId: subscription._id, kind: 'STUDENT_END',
    ...(until && { periodEnd: until }), sentAt: { $lte: new Date(subscription.currentPeriodEnd.getTime() - LEAST_NOTICE_DAYS * DAY_MS) } }));
  return { until, renewalMinor: ends ? standardPrice(subscription) : subscription.priceMinor, ends };
}

/** Moves one package to the standard price from its next period on. Safe to repeat: the provider returns the same successor. */
export async function moveToStandard(subscription) {
  const amountMinor = standardPrice(subscription), old = subscription.providerRefs.subscription;
  const next = await paymentProvider(subscription.provider).changePrice(old, priceKey({ plan: subscription.plan, period: subscription.period }));
  const same = { _id: subscription._id, 'providerRefs.subscription': old };
  const { modifiedCount } = await Subscription.updateOne({ ...same, open: true, status: { $in: [...LIVE, 'PAST_DUE'] } },
    { $set: { 'providerRefs.subscription': next, priceVariant: 'STANDARD', priceMinor: amountMinor, priceFrom: subscription.currentPeriodEnd } });
  if (modifiedCount) await record({ eventId: `${subscription.id}:PRICE:${next}`, subscriptionId: subscription._id, type: 'PRICE_CHANGED', amountMinor, periodStart: subscription.currentPeriodEnd });
  // Canceled while the provider was answering: the successor must not be charged either.
  else await Subscription.updateOne(same, { $set: { 'providerRefs.subscription': next, providerCancelPending: true } });
  return Subscription.findById(subscription._id);
}

export async function moveEndedStudents({ now = new Date() } = {}) {
  const due = Subscription.find({ open: true, priceVariant: 'STUDENT', status: { $in: LIVE }, currentPeriodEnd: { $gt: now, $lte: new Date(now.getTime() + MOVE_DAYS_BEFORE * DAY_MS) } }).cursor();
  for await (const subscription of due) {
    try { if ((await studentTerms(subscription)).ends) await moveToStandard(subscription); }
    catch (error) { console.error('STUDENT_PRICE_CHANGE_FAILED', error.extensions?.code || error.name); }
  }
}
