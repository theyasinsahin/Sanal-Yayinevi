// What only Betik Yerlisi has: the "Yerli" badge and early access. The third right, voting, is in roadmapService.
import User from '../models/user.js';
import { earlyFeatureNames, featureEnabled } from '../config/environment.js';
import { EARLY_ACCESS } from '../config/earlyAccess.js';
import { getLoaders } from '../graphql/loaders.js';
import { actor, fail } from '../utils/serviceGuards.js';
import * as entitlements from './entitlementService.js';

const holds = async (userId, key, context) => (await getLoaders(context).entitlements.load(String(userId))).has(key);

/** Is the badge on this profile? Administrators hold every right without a package, so they do not wear it. */
export async function showsBundleBadge(profile, context) {
  // The parent may hold only a few fields; the choice to hide is read from the whole record.
  const user = await getLoaders(context).users.load(profile._id || profile.id);
  return Boolean(user) && !user.bundleBadgeHidden && user.role !== 'ADMIN' && holds(user._id, 'BUNDLE_BADGE', context);
}

/** Hiding always works; showing it needs the package. */
export async function setBundleBadgeHidden(context, { hidden }) {
  const user = await actor(context);
  if (!hidden) await entitlements.require(context, 'BUNDLE_BADGE');
  return User.findByIdAndUpdate(user._id, { $set: { bundleBadgeHidden: hidden } }, { returnDocument: 'after' });
}

const earlyNames = () => earlyFeatureNames().filter(name => EARLY_ACCESS[name]);
/** Features that are open early today. */
export const earlyAccess = () => earlyNames().map(name => ({ feature: name, ...EARLY_ACCESS[name] }));

/** True when the feature is open for everybody, or early for this member. */
export async function featureOpenFor(context, feature) {
  if (featureEnabled(feature)) return true;
  const userId = context.user?._id || context.user?.id;
  return Boolean(userId) && earlyNames().includes(feature) && holds(userId, 'EARLY_ACCESS', context);
}
/** Refuses with the package card while a feature is early, and with "not open yet" when it is closed for everybody. */
export async function requireFeature(context, feature, message) {
  if (featureEnabled(feature)) return;
  if (!earlyNames().includes(feature)) throw fail(message, 'FEATURE_DISABLED');
  await entitlements.require(context, 'EARLY_ACCESS');
}
