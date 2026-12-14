import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import User from '../models/user.js';
import UsernameHold from '../models/usernameHold.js';
import { normalizeUsername, usernameError, usernameKey, usernameCandidates, legacyUsernamePattern, USERNAME_CHANGE_DAYS, USERNAME_HOLD_DAYS } from '../utils/usernamePolicy.js';

const DAY = 86400000;
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const usernameTaken = () => new GraphQLError('Bu kullanıcı adı alınmış.', { extensions: { code: 'USERNAME_TAKEN' } });
const invalidUsername = message => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const longDate = date => date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });

/** When the user may change their name again, or null when they may now. */
export function usernameChangeAvailableAt(user, now = new Date()) {
  if (!user?.usernameChangedAt) return null;
  const next = new Date(new Date(user.usernameChangedAt).getTime() + USERNAME_CHANGE_DAYS * DAY);
  return next > now ? next : null;
}

// Keys among `keys` that someone else already uses or holds. Accounts without a key yet (before the
// backfill) are matched by a case-insensitive name comparison.
async function unavailableKeys(keys, excludeUserId) {
  if (!keys.length) return new Set();
  const others = excludeUserId ? { _id: { $ne: excludeUserId } } : {};
  const [users, holds] = await Promise.all([
    User.find({ ...others, $or: [{ usernameKey: { $in: keys } }, { username: { $in: keys.map(key => new RegExp(`^${legacyUsernamePattern(key)}$`, 'i')) } }] })
      .select('username usernameKey').lean(),
    UsernameHold.find({ usernameKey: { $in: keys }, expiresAt: { $gt: new Date() }, ...(excludeUserId ? { userId: { $ne: excludeUserId } } : {}) })
      .select('usernameKey').lean(),
  ]);
  return new Set([...users.map(user => user.usernameKey || usernameKey(user.username)), ...holds.map(hold => hold.usernameKey)]);
}

export async function isUsernameAvailable(name, excludeUserId) {
  return !(await unavailableKeys([usernameKey(name)], excludeUserId)).size;
}

export async function suggestUsernames(source, excludeUserId, count = 3) {
  const candidates = usernameCandidates(source);
  const taken = await unavailableKeys(candidates, excludeUserId);
  return candidates.filter(candidate => !taken.has(candidate)).slice(0, count);
}

/** Live check for the registration and profile forms; suggestions only when the name cannot be used. */
export async function checkUsernameAvailability(raw, { fullName, viewer } = {}) {
  const username = normalizeUsername(raw);
  if (viewer && username === viewer.username) return { username, available: true, reason: null, suggestions: [] };
  const error = usernameError(username);
  const available = !error && await isUsernameAvailable(username, viewer?._id);
  const reason = error || (available ? null : 'Bu kullanıcı adı alınmış.');
  const suggestions = available ? [] : await suggestUsernames({ fullName: fullName || viewer?.fullName || '', base: error ? '' : username }, viewer?._id);
  return { username, available, reason, suggestions };
}

/** Normalizes, validates and checks a new name; throws a user-facing error otherwise. */
export async function requireNewUsername(raw, { excludeUserId } = {}) {
  const username = normalizeUsername(raw);
  const error = usernameError(username);
  if (error) throw invalidUsername(error);
  if (!await isUsernameAvailable(username, excludeUserId)) throw usernameTaken();
  return username;
}

/** A free name for an account created without one (Google sign-up). */
export async function generateAvailableUsername({ fullName, email }) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const [first] = await suggestUsernames({ fullName, email }, null, 1);
    if (first) return first;
  }
  return `okur_${crypto.randomInt(0, 1e6).toString().padStart(6, '0')}`;
}

/** Profile name change: once every 30 days; the old name is held for its owner for 30 days. */
export async function changeUsername(user, raw, now = new Date()) {
  const username = normalizeUsername(raw);
  if (username === user.username) return user;
  const error = usernameError(username);
  if (error) throw invalidUsername(error);
  const next = usernameChangeAvailableAt(user, now);
  if (next) throw new GraphQLError(`Kullanıcı adını ${USERNAME_CHANGE_DAYS} günde bir değiştirebilirsin. Bir sonraki değişiklik: ${longDate(next)}.`,
    { extensions: { code: 'USERNAME_CHANGE_TOO_SOON', availableAt: next.toISOString() } });
  if (!await isUsernameAvailable(username, user._id)) throw usernameTaken();
  const oldKey = user.usernameKey || usernameKey(user.username);
  await UsernameHold.init();
  try {
    await mongoose.connection.transaction(async session => {
      if (oldKey !== username) await UsernameHold.findOneAndUpdate({ usernameKey: oldKey },
        { $set: { userId: user._id, expiresAt: new Date(now.getTime() + USERNAME_HOLD_DAYS * DAY) } }, { upsert: true, session });
      // Taking back one's own held name releases the hold.
      await UsernameHold.deleteOne({ usernameKey: username, userId: user._id }, { session });
      user.username = username;
      user.usernameChangedAt = now;
      await user.save({ session });
    });
  } catch (failure) {
    if (failure?.code === 11000) throw usernameTaken();
    throw failure;
  }
  return user;
}
