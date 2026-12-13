import Badge from '../models/badge.js';
import { badgeSeed } from '../data/badges.js';

const COPY_FIELDS = ['name', 'description', 'icon'];

/**
 * Compares the wording of stored badges with the seed. Only name, description and icon are
 * considered: thresholds, stats and keys may have been tuned by an admin and are never touched,
 * and earned badges stay as they are.
 */
export async function syncBadgeCopy({ apply = false } = {}) {
  const stored = new Map((await Badge.find({ key: { $in: badgeSeed.map(badge => badge.key) } }).lean()).map(badge => [badge.key, badge]));
  const changes = [];
  const missing = [];
  for (const wanted of badgeSeed) {
    const current = stored.get(wanted.key);
    if (!current) { missing.push(wanted.key); continue; }
    const fields = Object.fromEntries(COPY_FIELDS.filter(field => current[field] !== wanted[field]).map(field => [field, { from: current[field], to: wanted[field] }]));
    if (Object.keys(fields).length) changes.push({ key: wanted.key, fields });
  }
  if (apply) {
    for (const { key, fields } of changes) {
      await Badge.updateOne({ key }, { $set: Object.fromEntries(Object.entries(fields).map(([field, { to }]) => [field, to])) }, { runValidators: true });
    }
  }
  return { applied: apply, changes, missing, unchanged: badgeSeed.length - changes.length - missing.length };
}
