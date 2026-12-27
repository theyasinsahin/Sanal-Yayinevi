// Who may open which room. Without the host package every member opens one room and then waits a month from the moment
// it was opened, also when it was closed or deleted; the package lifts the wait. docs/session-access.md
import { GraphQLError } from 'graphql';
import Session from '../models/session.js';
import User from '../models/user.js';
import { fail } from '../utils/serviceGuards.js';
import * as entitlements from './entitlementService.js';

const ISTANBUL = 3 * 3600000; // Turkey keeps UTC+3 all year.
/** The same day and hour one month later in Istanbul; the last day of a shorter month (31 January, 28 February). */
export function monthAfter(date) {
  const local = new Date(new Date(date).getTime() + ISTANBUL), day = local.getUTCDate();
  local.setUTCMonth(local.getUTCMonth() + 1);
  if (local.getUTCDate() !== day) local.setUTCDate(0);
  return new Date(local.getTime() - ISTANBUL);
}

async function allowance(userId, now) {
  const [user, rights] = await Promise.all([
    User.findOne({ _id: userId, isDeleted: false, isActive: { $ne: false } }).select('sessionCreationAccess').lean(),
    entitlements.list(userId, { now }),
  ]);
  const unlimited = rights.has('HOST_MULTI_ROOMS');
  // Closed and deleted rooms are looked at on purpose. A beta room comes with the author package and does not count.
  const last = unlimited ? null : await Session.findOne({ createdBy: userId, purpose: { $ne: 'BETA' } }).sort({ createdAt: -1, _id: -1 }).select('createdAt').lean();
  const next = last && monthAfter(last.createdAt);
  return { closed: Boolean(user?.sessionCreationAccess?.closedAt), known: Boolean(user), unlimited,
    privateRooms: rights.has('HOST_PRIVATE_ROOMS'), last, nextAt: next > now ? next : null };
}

/** What the signed-in member can open now, for the screens. */
export async function sessionAllowance(context, { now = new Date() } = {}) {
  const userId = context.user?._id || context.user?.id;
  if (!userId) throw new GraphQLError('Giriş yapmalısınız.', { extensions: { code: 'UNAUTHENTICATED' } });
  const { closed, known, unlimited, privateRooms, nextAt } = await allowance(userId, now);
  const allowed = known && !closed;
  return { canOpen: allowed && !nextAt, closed, unlimited, types: ['OPEN', ...(privateRooms ? ['FOLLOWERS_ONLY', 'PRIVATE'] : [])],
    nextAt: allowed ? nextAt : null };
}

const dayAndTime = date => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(date);
/** Throws unless the member may open a room of this type now. `freeAfter` is set when the monthly right is what allows it. */
export async function openingRight(userId, type, { now = new Date() } = {}) {
  const { closed, known, unlimited, privateRooms, last, nextAt } = await allowance(userId, now);
  if (!known) throw fail('Giriş yapmalısınız.', 'UNAUTHENTICATED');
  if (closed) throw fail('Oda açman yönetici tarafından kapatıldı.', 'FORBIDDEN');
  if (type !== 'OPEN' && !privateRooms) throw entitlements.lockedError('HOST_PRIVATE_ROOMS');
  if (unlimited) return {};
  const wait = until => entitlements.lockedError('HOST_MULTI_ROOMS', `Ayda bir oda açabilirsin. Yeni odanı ${dayAndTime(until)} itibarıyla açabilirsin.`);
  if (nextAt) throw wait(nextAt);
  return { freeAfter: last ? String(last._id) : 'first', used: () => wait(monthAfter(now)) };
}
