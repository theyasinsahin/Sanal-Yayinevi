// Erases the personal part of finished talks: after 24 months, and at once when the author's account is deleted.
import OfferMessage from '../models/offerMessage.js';
import OfferRequest from '../models/offerRequest.js';
import Publisher from '../models/publisher.js';
import { OFFER_RETENTION_MONTHS } from '../config/publishing.js';
import { defineScheduledJob } from './scheduler.js';

const PERSONAL = { dossierSnapshot: 1, contactShare: 1 };

/** The status rows stay without a name, so that a publisher's numbers do not change. */
export async function eraseOfferRecords(userId) {
  const now = new Date(), mine = await OfferRequest.distinct('_id', { authorId: userId });
  await OfferMessage.deleteMany({ parentId: { $in: mine } });
  await OfferRequest.updateMany({ _id: { $in: mine }, open: true }, { $set: { status: 'CLOSED', open: false, closedAt: now }, $push: { statusHistory: { status: 'CLOSED', at: now, by: 'SYSTEM' } } });
  await OfferRequest.updateMany({ _id: { $in: mine } }, { $unset: { ...PERSONAL, authorId: 1 } });
  // A member of a publisher wrote for the company: the text stays, the person does not.
  await OfferMessage.updateMany({ senderId: userId }, { $unset: { senderId: 1 } });
  await Publisher.updateMany({ memberIds: userId }, { $pull: { memberIds: userId } });
}

export async function eraseOldOffers({ now = new Date() } = {}) {
  const limit = new Date(now); limit.setUTCMonth(limit.getUTCMonth() - OFFER_RETENTION_MONTHS);
  const old = { open: false, closedAt: { $lte: limit }, dossierSnapshot: { $exists: true } };
  const ids = await OfferRequest.distinct('_id', old);
  // Messages first: if the job stops in between, the next run still finds the request.
  await OfferMessage.deleteMany({ parentId: { $in: ids } });
  await OfferRequest.updateMany({ _id: { $in: ids } }, { $unset: PERSONAL });
  return ids.length;
}
defineScheduledJob('offer-retention', { key: now => now.toISOString().slice(0, 10), run: now => eraseOldOffers({ now }) });
