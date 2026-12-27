// Erases the personal part of finished talks: after 24 months, and at once when the author's account is deleted.
import OfferMessage from '../models/offerMessage.js';
import OfferRequest from '../models/offerRequest.js';
import Publisher from '../models/publisher.js';
import PublisherBlock from '../models/publisherBlock.js';
import PublisherOffer from '../models/publisherOffer.js';
import { OFFER_RETENTION_MONTHS } from '../config/publishing.js';

const KINDS = [
  { Model: OfferRequest, personal: { dossierSnapshot: 1, contactShare: 1 }, ended: 'CLOSED', kept: { dossierSnapshot: { $exists: true } } },
  { Model: PublisherOffer, personal: { bookTitle: 1, contactShare: 1, 'terms.notes': 1 }, ended: 'WITHDRAWN', kept: { bookTitle: { $exists: true } } },
];

/** The status rows stay without a name, so that a publisher's numbers do not change. */
export async function eraseOfferRecords(userId) {
  const now = new Date();
  for (const { Model, personal, ended } of KINDS) {
    const mine = await Model.distinct('_id', { authorId: userId });
    await OfferMessage.deleteMany({ parentId: { $in: mine } });
    await Model.updateMany({ _id: { $in: mine }, open: true, status: { $ne: 'ACCEPTED_FOR_TALKS' } }, { $set: { status: ended }, $push: { statusHistory: { status: ended, at: now, by: 'SYSTEM' } } });
    await Model.updateMany({ _id: { $in: mine }, open: true }, { $set: { open: false, closedAt: now } });
    await Model.updateMany({ _id: { $in: mine } }, { $unset: { ...personal, authorId: 1 } });
  }
  await PublisherBlock.deleteMany({ authorId: userId });
  // A member of a publisher wrote for the company: the text stays, the person does not.
  await OfferMessage.updateMany({ senderId: userId }, { $unset: { senderId: 1 } });
  await Publisher.updateMany({ memberIds: userId }, { $pull: { memberIds: userId } });
}

export async function eraseOldOffers({ now = new Date() } = {}) {
  const limit = new Date(now); limit.setUTCMonth(limit.getUTCMonth() - OFFER_RETENTION_MONTHS);
  let erased = 0;
  for (const { Model, personal, kept } of KINDS) {
    const ids = await Model.distinct('_id', { open: false, closedAt: { $lte: limit }, ...kept });
    // Messages first: if the job stops in between, the next run still finds the record.
    await OfferMessage.deleteMany({ parentId: { $in: ids } });
    await Model.updateMany({ _id: { $in: ids } }, { $unset: personal });
    erased += ids.length;
  }
  return erased;
}
