import SubscriptionEvent from '../models/subscriptionEvent.js';

/** Stores a fact once. False when it was already known. */
export async function record(event, session = null) {
  const { upsertedCount } = await SubscriptionEvent.updateOne({ eventId: event.eventId }, { $setOnInsert: { processedAt: new Date(), ...event } }, { upsert: true, session });
  return upsertedCount === 1;
}
