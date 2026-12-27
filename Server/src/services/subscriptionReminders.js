// E-mails about a package: before each renewal, before the trial ends and after a payment that failed.
import Subscription from '../models/subscription.js';
import SubscriptionNotice from '../models/subscriptionNotice.js';
import User from '../models/user.js';
import transporter from '../config/smtp.js';
import { PLANS, priceOf } from '../config/plans.js';
import { subscriptionNoticeEmail } from '../emails/templates.js';
import { NOTICE_DAYS, studentTerms } from './studentPriceService.js';
import StudentVerification from '../models/studentVerification.js';
import { accessEndsAt, DAY_MS } from './entitlementService.js';

const DAYS_BEFORE = { MONTHLY: 3, YEARLY: 7 };
const TRIAL_DAYS_BEFORE = 2;

async function send(subscription, kind, date, { periodEnd = subscription.currentPeriodEnd, amountMinor = subscription.priceMinor } = {}) {
  const user = await User.findOne({ _id: subscription.userId, isDeleted: false, isActive: { $ne: false } }).select('email').lean();
  if (!user) return;
  const key = { subscriptionId: subscription._id, kind, periodEnd };
  // The record comes first: two servers can never send the same reminder. A failed delivery takes it back.
  try { await SubscriptionNotice.create({ ...key, sentAt: new Date() }); } catch (error) { if (error.code === 11000) return; throw error; }
  try {
    const delivery = await transporter.sendMail({ from: { name: 'Betik', address: process.env.EMAIL_USER }, to: user.email,
      ...subscriptionNoticeEmail({ kind, plan: PLANS[subscription.plan].name, period: subscription.period, amountMinor, date, settingsUrl: `${process.env.CLIENT_URL || 'http://localhost:3000'}/profile?sekme=settings&bolum=abonelik` }) });
    if (!delivery.accepted?.length) throw new Error('not accepted');
  } catch { console.error('SUBSCRIPTION_NOTICE_FAILED'); await SubscriptionNotice.deleteOne(key); }
}

export async function sendReminders({ now = new Date() } = {}) {
  await SubscriptionNotice.init();
  const soon = days => ({ $gt: now, $lte: new Date(now.getTime() + days * DAY_MS) });
  const due = async (filter, kind, date = item => item.currentPeriodEnd) => {
    // No upper limit: with one, those already told would keep the rest from ever being reached.
    for await (const item of Subscription.find({ open: true, userId: { $ne: null }, ...filter }).sort({ currentPeriodEnd: 1 }).cursor()) await send(item, kind, date(item), { amountMinor: (await studentTerms(item)).renewalMinor });
  };
  for (const [period, days] of Object.entries(DAYS_BEFORE)) await due({ status: 'ACTIVE', period, currentPeriodEnd: soon(days) }, 'RENEWAL');
  await due({ status: 'TRIALING', currentPeriodEnd: soon(TRIAL_DAYS_BEFORE) }, 'TRIAL_END');
  await due({ status: 'PAST_DUE' }, 'PAYMENT_FAILED', accessEndsAt);
  await tellStudents(now);
}

/** Once per verification: the student price is about to end, how to keep it and what comes after it. */
async function tellStudents(now) {
  for await (const item of Subscription.find({ open: true, userId: { $ne: null }, priceVariant: 'STUDENT', status: { $in: ['TRIALING', 'ACTIVE'] } }).cursor()) {
    const verification = await StudentVerification.findOne({ userId: item.userId, verifiedAt: { $ne: null } }).select('expiresAt').lean();
    const until = verification?.expiresAt || item.currentPeriodEnd;
    if (until - now <= NOTICE_DAYS * DAY_MS) await send(item, 'STUDENT_END', until, { periodEnd: until, amountMinor: priceOf(item.plan, item.period) });
  }
}
