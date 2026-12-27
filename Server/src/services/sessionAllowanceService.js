// Who may open which room. Without the host package a member needs an administrator's approval and opens one public
// room per Istanbul month; with it there is no approval, no limit and the closed room types. docs/session-access.md
import { GraphQLError } from 'graphql';
import Session from '../models/session.js';
import User from '../models/user.js';
import { getPeriodStart } from '../utils/scorePeriod.js';
import { fail } from '../utils/serviceGuards.js';
import * as entitlements from './entitlementService.js';

const DAY = 86400000;
const monthOf = start => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit' }).format(start);
const nextMonth = start => getPeriodStart('monthly', new Date(start.getTime() + 32 * DAY));

async function allowance(userId, now) {
  const [user, rights] = await Promise.all([
    User.findOne({ _id: userId, isDeleted: false, isActive: { $ne: false } }).select('sessionCreationAccess').lean(),
    entitlements.list(userId, { now }),
  ]);
  const start = getPeriodStart('monthly', now), unlimited = rights.has('HOST_MULTI_ROOMS');
  // Counted by the day the room was opened: closing or deleting a room does not give the month back.
  const used = unlimited ? 0 : await Session.countDocuments({ createdBy: userId, purpose: { $ne: 'BETA' }, createdAt: { $gte: start } });
  return { status: user?.sessionCreationAccess?.status || 'NONE', closed: Boolean(user?.sessionCreationAccess?.closedAt), known: Boolean(user),
    unlimited, privateRooms: rights.has('HOST_PRIVATE_ROOMS'), used, start };
}

/** What the signed-in member can open now, for the screens. */
export async function sessionAllowance(context, { now = new Date() } = {}) {
  const userId = context.user?._id || context.user?.id;
  if (!userId) throw new GraphQLError('Giriş yapmalısınız.', { extensions: { code: 'UNAUTHENTICATED' } });
  const { status, closed, known, unlimited, privateRooms, used, start } = await allowance(userId, now);
  const allowed = known && !closed && (unlimited || status === 'APPROVED');
  return { canOpen: allowed && (unlimited || used === 0), needsApproval: !closed && !unlimited && status !== 'APPROVED', closed, unlimited,
    types: ['OPEN', ...(privateRooms ? ['FOLLOWERS_ONLY', 'PRIVATE'] : [])],
    nextAt: allowed && !unlimited && used > 0 ? nextMonth(start) : null };
}

/** Throws unless the member may open a room of this type now. `freeMonth` is set when the monthly right is what allows it. */
export async function openingRight(userId, type, { now = new Date() } = {}) {
  const { status, closed, known, unlimited, privateRooms, used, start } = await allowance(userId, now);
  if (closed) throw fail('Oda açma iznin yönetici tarafından kapatıldı.', 'FORBIDDEN');
  if (!known || (!unlimited && status !== 'APPROVED')) throw new Error('Oda açmak için yönetici onaylı oda açma izni gerekir.');
  if (type !== 'OPEN' && !privateRooms) throw entitlements.lockedError('HOST_PRIVATE_ROOMS');
  if (unlimited) return {};
  const monthUsed = () => entitlements.lockedError('HOST_MULTI_ROOMS', 'Bu ayki oda hakkını kullandın. Yeni hakkın ayın 1’inde açılır.');
  if (used) throw monthUsed();
  return { freeMonth: monthOf(start), used: monthUsed };
}
