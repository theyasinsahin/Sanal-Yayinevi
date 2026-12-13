// Badges that count the same statistic form a ladder: the one with the highest
// threshold replaces the lower ones ("15 comments" makes "first comment" redundant).
// The ladder is derived from `condition.stat`, so a badge an admin adds for an
// existing statistic joins it automatically. Lower badges stay stored (earnedAt is
// history); they are only left out of what users see.

const stat = badge => badge?.condition?.stat;
const threshold = badge => Number(badge?.condition?.threshold) || 0;

/** Highest threshold per statistic among the given badges. */
export function topThresholds(badges) {
  const top = new Map();
  for (const badge of badges) {
    if (!badge || !stat(badge)) continue;
    top.set(stat(badge), Math.max(top.get(stat(badge)) ?? 0, threshold(badge)));
  }
  return top;
}

/** Badges that are not replaced by a higher one in the same list. */
export function topBadges(badges) {
  const top = topThresholds(badges);
  return badges.filter(badge => !badge || !stat(badge) || threshold(badge) >= top.get(stat(badge)));
}

/** Earned-badge entries (UserBadge with a populated `badgeId`) without the replaced ones. */
export function visibleUserBadges(entries) {
  const top = topThresholds(entries.map(entry => entry.badgeId));
  return entries.filter(entry => !entry.badgeId || !stat(entry.badgeId) || threshold(entry.badgeId) >= top.get(stat(entry.badgeId)));
}
