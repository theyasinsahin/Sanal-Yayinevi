import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import User from '../models/user.js';
import UserBlock from '../models/userBlock.js';

export const MAX_PICKED_PEOPLE = 10;
const MAX_BLOCKS = 500;
const active = { isDeleted: false, isActive: { $ne: false } };
const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });
const objectId = (value, message = 'Geçerli bir kullanıcı seçin.') => {
  if (!mongoose.isObjectIdOrHexString(value)) throw fail(message);
  return new mongoose.Types.ObjectId(String(value));
};
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Everyone the person has blocked. */
export const blockedByUser = async userId => (await UserBlock.find({ blockerId: userId }).select('blockedId').lean()).map(row => String(row.blockedId));
/** Everyone who has blocked the person. */
export const usersBlocking = async userId => (await UserBlock.find({ blockedId: userId }).select('blockerId').lean()).map(row => String(row.blockerId));
/** True when either of the two has blocked the other. */
export const isBlockedBetween = async (a, b) => Boolean(await UserBlock.exists({ $or: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] }));
export const hasBlocked = (blockerId, blockedId) => UserBlock.exists({ blockerId, blockedId }).then(Boolean);

export async function blockUser(blockerId, targetId) {
  const id = objectId(targetId);
  if (String(id) === String(blockerId)) throw fail('Kendinizi engelleyemezsiniz.');
  if (!await User.exists({ _id: id, ...active })) throw fail('Kullanıcı bulunamadı.', 'NOT_FOUND');
  if (await UserBlock.countDocuments({ blockerId }) >= MAX_BLOCKS && !await hasBlocked(blockerId, id)) throw fail(`En fazla ${MAX_BLOCKS} kişiyi engelleyebilirsiniz.`);
  await UserBlock.updateOne({ blockerId, blockedId: id }, { $setOnInsert: { blockerId, blockedId: id } }, { upsert: true });
  return { code: 200, message: 'Kullanıcı engellendi.' };
}

export async function unblockUser(blockerId, targetId) {
  const id = objectId(targetId);
  await UserBlock.deleteOne({ blockerId, blockedId: id });
  return { code: 200, message: 'Engel kaldırıldı.' };
}

export async function getBlockedUsers(blockerId, { limit = 20, offset = 0 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0) throw fail('Geçersiz sayfa.');
  const [rows, total] = await Promise.all([
    UserBlock.find({ blockerId }).sort({ createdAt: -1, _id: -1 }).skip(offset).limit(limit).lean(),
    UserBlock.countDocuments({ blockerId }),
  ]);
  const users = await User.find({ _id: { $in: rows.map(row => row.blockedId) } }).select('username fullName profilePicture').lean();
  const byId = new Map(users.map(user => [String(user._id), user]));
  // A blocked account that was deleted since still appears, so it can be unblocked and the list stays honest.
  const items = rows.map(row => {
    const user = byId.get(String(row.blockedId));
    return { id: String(row.blockedId), username: user?.username || 'silinmiş-hesap', fullName: user?.fullName || '', profilePicture: user?.profilePicture || '', blockedAt: row.createdAt };
  });
  return { items, total };
}

/**
 * People the user follows, for the shared person picker. Blocked in either direction and inactive accounts never appear.
 * With a search text it matches the start of the username or any word of the full name.
 */
export async function searchFollowedPeople(userId, { search = '', limit = MAX_PICKED_PEOPLE } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw fail('Geçersiz sayı.');
  const text = String(search ?? '').trim();
  if (text.length > 50) throw fail('Arama metni en fazla 50 karakter olabilir.');
  const me = await User.findOne({ _id: userId, ...active }).select('following').lean();
  if (!me) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  const excluded = new Set([...await blockedByUser(userId), ...await usersBlocking(userId)]);
  const candidates = (me.following || []).filter(id => !excluded.has(String(id)));
  if (!candidates.length) return [];
  const filter = { _id: { $in: candidates }, ...active };
  if (text) {
    const pattern = new RegExp(`(^|\\s)${escapeRegExp(text)}`, 'iu');
    filter.$or = [{ username: new RegExp(`^${escapeRegExp(text)}`, 'iu') }, { fullName: pattern }];
  }
  const people = await User.find(filter).select('username fullName profilePicture').sort({ username: 1, _id: 1 }).limit(limit).lean();
  return people.map(person => ({ id: String(person._id), username: person.username, fullName: person.fullName || '', profilePicture: person.profilePicture || '' }));
}

/**
 * Checks a chosen list of people for features that share something with a few followed people.
 * Returns the unique ids; throws a plain message when the list is too long or contains someone who may not be chosen.
 */
export async function validatePickedPeople(ownerId, ids, { max = MAX_PICKED_PEOPLE } = {}) {
  if (!Array.isArray(ids)) throw fail('Kişi listesi geçersiz.');
  const unique = [...new Set(ids.map(String))];
  if (unique.length > max) throw fail(`En fazla ${max} kişi seçebilirsiniz.`);
  unique.forEach(id => objectId(id));
  if (!unique.length) return [];
  const [me, people, blocking, blocked] = await Promise.all([
    User.findOne({ _id: ownerId, ...active }).select('following').lean(),
    User.find({ _id: { $in: unique }, ...active }).select('_id').lean(),
    usersBlocking(ownerId), blockedByUser(ownerId),
  ]);
  if (!me) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  const following = new Set((me.following || []).map(String));
  const found = new Set(people.map(person => String(person._id)));
  const refused = new Set([...blocking, ...blocked]);
  for (const id of unique) {
    if (id === String(ownerId) || !found.has(id) || !following.has(id) || refused.has(id)) throw fail('Yalnızca takip ettiğiniz ve seçilebilir kişileri ekleyebilirsiniz.');
  }
  return unique.map(id => new mongoose.Types.ObjectId(id));
}
