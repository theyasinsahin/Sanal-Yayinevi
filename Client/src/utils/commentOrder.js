export const FRESH_COMMENT_MS = 10 * 60 * 1000;

const time = comment => new Date(comment.date).getTime() || 0;
const likes = comment => comment.likedBy?.length || 0;

/**
 * Top-level comments, best first: anything posted in the last ten minutes leads (newest first, whatever its likes,
 * so a fresh comment is seen), then the rest by like count; equal likes put the newer comment first.
 */
export function orderComments(comments, now = Date.now()) {
  const fresh = comment => now - time(comment) < FRESH_COMMENT_MS;
  return [...comments].sort((a, b) => {
    if (fresh(a) !== fresh(b)) return fresh(a) ? -1 : 1;
    if (fresh(a)) return time(b) - time(a);
    return likes(b) - likes(a) || time(b) - time(a);
  });
}
