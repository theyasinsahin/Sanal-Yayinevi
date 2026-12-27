// An administrator can stop a member from opening rooms. Nobody asks for permission: docs/session-access.md
import { GraphQLError } from 'graphql';
import User from '../models/user.js';
import AdminAudit from '../models/adminAudit.js';
import { text, transact } from '../utils/serviceGuards.js';
import { usernameKey } from '../utils/usernamePolicy.js';
import { requireAdmin } from '../utils/adminAccess.js';

const active = { isDeleted: false, isActive: { $ne: false } };
const fields = 'username fullName email sessionCreationAccess';
const view = user => ({ user, closedAt: user.sessionCreationAccess?.closedAt?.toISOString() || null });

/** Members an administrator has closed room opening for, newest first. */
export async function closedSessionHosts(context) {
  await requireAdmin(context);
  const users = await User.find({ ...active, 'sessionCreationAccess.closedAt': { $type: 'date' } }).select(fields).sort({ 'sessionCreationAccess.closedAt': -1 }).limit(100).exec();
  return users.map(view);
}

/** Stops a member from opening rooms, or lets them again. It outranks the monthly right and the host package. */
export async function setSessionHostClosed(context, { username, closed, reason }) {
  reason = text(reason, 'Gerekçe', 5, 500);
  const name = text(username, 'Kullanıcı adı', 1, 60).replace(/^@/, '');
  await AdminAudit.init();
  return transact(async session => {
    const admin = await requireAdmin(context, session);
    const user = await User.findOneAndUpdate({ $or: [{ username: name }, { usernameKey: usernameKey(name) }], ...active },
      { $set: { 'sessionCreationAccess.closedAt': closed ? new Date() : null } }, { returnDocument: 'after', session }).select(fields).exec();
    if (!user) throw new GraphQLError('Bu kullanıcı adıyla açık bir hesap bulunamadı.', { extensions: { code: 'NOT_FOUND' } });
    await AdminAudit.create([{ actorId: admin._id, resource: 'User', recordId: user.id, action: closed ? 'SESSION_HOST_CLOSE' : 'SESSION_HOST_REOPEN', reason, fields: ['sessionCreationAccess'] }], { session });
    return view(user);
  });
}
