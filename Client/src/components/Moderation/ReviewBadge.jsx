import React from 'react';

/** Shown on a text that waits for a moderator; other readers cannot see the text at all. */
export default function ReviewBadge({ item, own = true }) {
  if (!item?.underReview) return null;
  return <span className="review-badge" role="note">{own ? 'İncelemede · şimdilik yalnız sen görüyorsun' : 'İncelemede'}</span>;
}
