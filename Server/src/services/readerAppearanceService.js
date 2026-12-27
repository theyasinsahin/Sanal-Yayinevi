import User from '../models/user.js';
import { actor } from '../utils/serviceGuards.js';
import { getLoaders } from '../graphql/loaders.js';
import * as entitlements from './entitlementService.js';

const KEY = 'READER_THEMES';
/** Saves the look of the reader. Dark mode and the letter size are free and are not part of it. */
export async function updateReaderAppearance(context, { appearance }) {
  const user = await actor(context);
  await entitlements.require(context, KEY);
  return User.findByIdAndUpdate(user._id, { $set: { readerAppearance: { ...user.readerAppearance?.toObject?.(), ...appearance } } }, { returnDocument: 'after', runValidators: true });
}
/** The stored look, or null without the right. It is kept, so it returns together with the package. */
export async function readerAppearance(user, context) {
  if (!user.readerAppearance || !(await getLoaders(context).entitlements.load(String(user._id || user.id))).has(KEY)) return null;
  return user.readerAppearance;
}
