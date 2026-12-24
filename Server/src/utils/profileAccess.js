export const sameUser = (profile, viewer) => Boolean(viewer &&
  String(profile?._id ?? profile?.id) === String(viewer._id ?? viewer.id));

const isFollower = (profile, viewer) => Boolean(viewer &&
  profile.followers?.some(id => String(id._id ?? id) === String(viewer._id ?? viewer.id)));

export const canViewProfile = (profile, viewer) => Boolean(profile && (
  sameUser(profile, viewer) || viewer?.role === 'ADMIN' || (
    profile.isActive !== false && !profile.isDeleted && (
      profile.privacySettings?.isProfilePublic !== false ||
      isFollower(profile, viewer)
    )
  )
));

export const canViewLibrary = (profile, viewer) => sameUser(profile, viewer) ||
  (canViewProfile(profile, viewer) && profile.privacySettings?.isLibraryPublic !== false);

export const canViewFollowList = (profile, viewer) => sameUser(profile, viewer) ||
  (canViewProfile(profile, viewer) && profile.privacySettings?.isFollowListPublic !== false);

/** Contact entries the viewer may see. A private profile still hides everything from non-followers. */
export const visibleContactDetails = (profile, viewer, { blocked = false } = {}) => {
  const details = profile?.contactDetails ?? [];
  if (profile && (sameUser(profile, viewer) || viewer?.role === 'ADMIN')) return details;
  if (blocked || !canViewProfile(profile, viewer)) return [];
  const follows = isFollower(profile, viewer);
  return details.filter(({ visibility }) => visibility === 'EVERYONE' || (visibility === 'FOLLOWERS' && follows));
};

export const canReceiveMessage = (recipient, senderId) => {
  if (!recipient || recipient.isActive === false || recipient.isDeleted || recipient.isOfficial) return false;
  const permission = recipient.privacySettings?.allowMessages ?? 'everyone';
  if (permission === 'none') return false;
  // "Sadece takipçiler": the recipient's followers may write to them.
  if (permission === 'followers') return recipient.followers?.some(id => String(id._id ?? id) === String(senderId));
  return true;
};
