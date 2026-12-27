// Who runs a room. The owner and the co-hosts manage its content; only the owner closes it or changes the co-hosts.
const idOf = value => String(value?._id ?? value?.id ?? value);
export const isSessionOwner = (session, userId) => Boolean(userId) && idOf(session.createdBy) === String(userId);
export const isSessionManager = (session, userId) => isSessionOwner(session, userId) || Boolean(userId) && (session.coHostIds || []).some(id => idOf(id) === String(userId));
