// Short texts under review are hidden from everyone but their author. Every list, count, aggregate and single read of
// such texts spreads heldFilter() into its query (or asks isHeldFrom), so a new read point needs only this one line.
export const HELD = 'HELD';
export const moderationStateField = { type: String, enum: ['VISIBLE', HELD], default: 'VISIBLE' };

const idOf = value => value?._id ?? value?.id ?? value;

// Uses `$nor` for signed-in viewers so it can be spread next to an existing `$or`.
export const heldFilter = viewer => (idOf(viewer)
  ? { $nor: [{ moderationState: HELD, userId: { $ne: idOf(viewer) } }] }
  : { moderationState: { $ne: HELD } });

export const isHeldFrom = (record, viewer) => record?.moderationState === HELD
  && (!idOf(viewer) || String(idOf(record.userId)) !== String(idOf(viewer)));

// Tells an author that their own text is waiting; nobody else learns that it exists.
export const underReview = (record, _, context) => record.moderationState === HELD && !isHeldFrom(record, context?.user);
