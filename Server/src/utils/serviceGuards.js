// Small input, identity and transaction guards shared by services that change important records.
import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { GraphQLError } from 'graphql';
import User from '../models/user.js';

export const fail = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });
export function id(value, field = 'id', message = 'Geçerli bir kayıt kimliği gerekli.') {
  if (!mongoose.isObjectIdOrHexString(value)) throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });
  return value;
}
export function int(value, label, min = 0, max = 100000000000) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw fail(`${label}: ${min}–${max} arası tam sayı gerekli.`);
  return value;
}
export function text(value, label, min = 1, max = 2000) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) throw fail(`${label}: ${min}–${max} karakter gerekli.`);
  return value.trim();
}
export const page = (value = 1) => int(value, 'Sayfa', 1, 10000);

const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' && !(value instanceof Date) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
/** The same digest for the same content, whatever the order of its keys. */
export const hash = value => createHash('sha256').update(Buffer.isBuffer(value) ? value : JSON.stringify(canonical(value))).digest('hex');

/** The signed-in account as it is in the database now, not as it was when the token was issued. */
export async function actor(context, session = null, admin = false) {
  const userId = context.user?._id || context.user?.id;
  const user = userId && await User.findOne({ _id: id(userId, 'userId', 'Oturum kullanıcı kimliği geçersiz. Yeniden giriş yapın.'), isDeleted: false, isActive: { $ne: false }, ...(admin ? { role: 'ADMIN' } : {}) }).session(session).exec();
  if (!user) throw fail(admin ? 'Aktif yönetici yetkisi gerekli.' : 'Giriş yapmalısınız.', admin ? 'FORBIDDEN' : 'UNAUTHENTICATED');
  return user;
}
export const transact = fn => mongoose.connection.transaction(fn, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary', maxCommitTimeMS: 15000 });
