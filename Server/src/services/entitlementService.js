// The only place that decides who may use a paid feature. Nothing else reads the subscription records for that.
import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import User from '../models/user.js';
import Subscription from '../models/subscription.js';
import ComplimentaryGrant from '../models/complimentaryGrant.js';
import { featureEnabled } from '../config/environment.js';
import { APPROVED_HOST_UNTIL_SALE, ENTITLEMENTS, FREE_UNTIL_SALE, PAYMENT_GRACE_DAYS, PLANS, plansWith } from '../config/plans.js';
import { getLoaders } from '../graphql/loaders.js';

export const DAY_MS = 86400000;
/** When a subscription stops giving rights. A canceled one gets its paid time and credit, never the payment grace. */
export function accessEndsAt({ status, currentPeriodEnd, creditDays = 0 }) {
  const days = creditDays + (status === 'CANCELED' ? 0 : PAYMENT_GRACE_DAYS);
  return new Date(new Date(currentPeriodEnd).getTime() + days * DAY_MS);
}
export const givesAccess = (subscription, now = new Date()) => Boolean(subscription?.open) && subscription.status !== 'EXPIRED' && accessEndsAt(subscription) > now;

/** The member's open rights. Dates are compared here on every read, so a late expiry job never extends anything. */
export async function list(userId, { now = new Date(), session = null } = {}) {
  if (!mongoose.isObjectIdOrHexString(userId)) return new Set();
  const [member] = await User.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(String(userId)), isDeleted: false, isActive: { $ne: false } } },
    { $project: { role: 1, host: '$sessionCreationAccess.status' } },
    { $lookup: { from: Subscription.collection.name, localField: '_id', foreignField: 'userId', as: 'subscriptions',
      pipeline: [{ $match: { open: true } }, { $project: { plan: 1, status: 1, open: 1, currentPeriodEnd: 1, creditDays: 1 } }] } },
    { $lookup: { from: ComplimentaryGrant.collection.name, localField: '_id', foreignField: 'userId', as: 'grants',
      pipeline: [{ $match: { revokedAt: null, startsAt: { $lte: now }, endsAt: { $gt: now } } }, { $project: { plan: 1 } }] } },
  ]).session(session).exec();
  if (!member) return new Set();
  if (member.role === 'ADMIN') return new Set(ENTITLEMENTS);
  const plans = [...member.subscriptions.filter(item => givesAccess(item, now)), ...member.grants];
  const rights = new Set(plans.flatMap(item => PLANS[item.plan]?.entitlements || []));
  if (!featureEnabled('subscriptions')) {
    FREE_UNTIL_SALE.forEach(key => rights.add(key));
    if (member.host === 'APPROVED') APPROVED_HOST_UNTIL_SALE.forEach(key => rights.add(key));
  }
  return rights;
}

/** Everyone who has a right through a package, a complimentary package or as an administrator, one by one. For scheduled work. */
export async function* membersWith(key, { now = new Date() } = {}) {
  const plans = plansWith(key), ids = new Set();
  for (const [Model, field, filter] of [[User, '_id', { role: 'ADMIN', isDeleted: false, isActive: { $ne: false } }], [Subscription, 'userId', { open: true, plan: { $in: plans } }],
    [ComplimentaryGrant, 'userId', { plan: { $in: plans }, revokedAt: null, startsAt: { $lte: now }, endsAt: { $gt: now } }]]) {
    for await (const row of Model.find(filter).select(field).lean().cursor()) if (row[field]) ids.add(String(row[field]));
  }
  for (const userId of ids) if (await has(userId, key, { now })) yield userId;
}

export async function has(userId, key, options) {
  if (!ENTITLEMENTS.includes(key)) throw new Error(`Unknown entitlement: ${key}`);
  return (await list(userId, options)).has(key);
}

/** The refusal every locked feature answers with; clients show the package card for it. */
export const lockedError = (key, message = 'Bu özellik hesabında açık değil.') =>
  new GraphQLError(message, { extensions: { code: 'ENTITLEMENT_REQUIRED', entitlement: key, plans: plansWith(key) } });

/** For resolvers and services: throws unless the signed-in member has the right. Uses the per-request cache. */
export async function require(context, key) {
  if (!ENTITLEMENTS.includes(key)) throw new Error(`Unknown entitlement: ${key}`);
  const userId = context.user?._id || context.user?.id;
  if (!userId) throw new GraphQLError('Giriş yapmalısınız.', { extensions: { code: 'UNAUTHENTICATED' } });
  if ((await getLoaders(context).entitlements.load(userId)).has(key)) return;
  throw lockedError(key);
}
