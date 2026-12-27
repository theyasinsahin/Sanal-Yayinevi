import AdminAudit from '../models/adminAudit.js';
import ComplimentaryGrant from '../models/complimentaryGrant.js';
import User from '../models/user.js';
import { PLANS } from '../config/plans.js';
import { usernameKey } from '../utils/usernamePolicy.js';
import { requireAdmin } from '../utils/adminAccess.js';
import { actor, fail, id, int, page as pageNumber, text, transact } from '../utils/serviceGuards.js';
import { DAY_MS } from './entitlementService.js';

const PAGE_SIZE = 20;
const active = { isDeleted: false, isActive: { $ne: false } };
const status = (grant, now) => grant.revokedAt ? 'REVOKED' : grant.endsAt <= now ? 'ENDED' : 'ACTIVE';
const view = (grant, now = new Date()) => ({ id: grant.id, user: grant.userId, plan: grant.plan, startsAt: grant.startsAt, endsAt: grant.endsAt,
  reason: grant.reason, grantedBy: grant.grantedBy, revokedAt: grant.revokedAt, status: status(grant, now) });
const people = [{ path: 'userId', select: 'username fullName' }, { path: 'grantedBy', select: 'username fullName' }];

export async function grantComplimentary(context, { username, plan, days, reason }) {
  if (!Object.hasOwn(PLANS, plan)) throw fail('Geçerli bir paket seçin.');
  int(days, 'Süre (gün)', 1, 730);
  reason = text(reason, 'Gerekçe', 5, 500);
  const name = text(username, 'Kullanıcı adı', 1, 60).replace(/^@/, '');
  await Promise.all([AdminAudit.init(), ComplimentaryGrant.init()]);
  return transact(async session => {
    const admin = await requireAdmin(context, session);
    const user = await User.findOne({ $or: [{ username: name }, { usernameKey: usernameKey(name) }], ...active }).select('_id').session(session).exec();
    if (!user) throw fail('Bu kullanıcı adıyla açık bir hesap bulunamadı.', 'NOT_FOUND');
    const now = new Date();
    const [grant] = await ComplimentaryGrant.create([{ userId: user._id, plan, startsAt: now, endsAt: new Date(now.getTime() + days * DAY_MS), reason, grantedBy: admin._id }], { session });
    await AdminAudit.create([{ actorId: admin._id, resource: 'ComplimentaryGrant', recordId: grant.id, action: 'COMPLIMENTARY_GRANT', reason, fields: ['plan', 'endsAt'] }], { session });
    return view(await grant.populate(people));
  });
}

export async function revokeComplimentary(context, { id: grantId, reason }) {
  id(grantId); reason = text(reason, 'Gerekçe', 5, 500);
  await AdminAudit.init();
  return transact(async session => {
    const admin = await requireAdmin(context, session), now = new Date();
    const grant = await ComplimentaryGrant.findOneAndUpdate({ _id: grantId, revokedAt: null, endsAt: { $gt: now } }, { $set: { revokedAt: now } }, { returnDocument: 'after', session }).populate(people).exec();
    if (!grant) throw fail('Paket daha önce kaldırılmış ya da süresi dolmuş. Listeyi yenileyin.', 'CONFLICT');
    await AdminAudit.create([{ actorId: admin._id, resource: 'ComplimentaryGrant', recordId: grant.id, action: 'COMPLIMENTARY_REVOKE', reason, fields: ['revokedAt'] }], { session });
    return view(grant);
  });
}

export async function complimentaryGrants(context, { page = 1 } = {}) {
  await requireAdmin(context); pageNumber(page);
  const [items, total] = await Promise.all([
    ComplimentaryGrant.find().sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).populate(people).exec(),
    ComplimentaryGrant.countDocuments().exec(),
  ]);
  return { items: items.map(grant => view(grant)), total, page, totalPages: Math.ceil(total / PAGE_SIZE) };
}

/** Packages given to the signed-in member that are still open. */
export async function myComplimentaryPackages(context, { now = new Date() } = {}) {
  const user = await actor(context);
  return ComplimentaryGrant.find({ userId: user._id, revokedAt: null, startsAt: { $lte: now }, endsAt: { $gt: now } }).select('plan endsAt').sort({ endsAt: 1 }).limit(50).exec();
}
