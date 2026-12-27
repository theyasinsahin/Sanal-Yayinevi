// The roadmap: administrators list what may come next, Betik Yerlisi members say what they want first.
// A vote is a wish, not a promise; votes never give points.
import AdminAudit from '../models/adminAudit.js';
import RoadmapItem, { ROADMAP_STATUSES } from '../models/roadmapItem.js';
import RoadmapVote from '../models/roadmapVote.js';
import { featureEnabled } from '../config/environment.js';
import { getLoaders } from '../graphql/loaders.js';
import { requireAdmin } from '../utils/adminAccess.js';
import { actor, fail, id, text, transact } from '../utils/serviceGuards.js';
import * as entitlements from './entitlementService.js';

const LIMIT = 100;
const viewerId = context => context.user?._id || context.user?.id;

async function views(items, userId) {
  const ids = items.map(item => item._id);
  const [counts, mine] = await Promise.all([
    RoadmapVote.aggregate([{ $match: { itemId: { $in: ids } } }, { $group: { _id: '$itemId', count: { $sum: 1 } } }]),
    userId ? RoadmapVote.find({ itemId: { $in: ids }, userId }).select('itemId').lean() : [],
  ]);
  const votes = new Map(counts.map(row => [String(row._id), row.count])), voted = new Set(mine.map(vote => String(vote.itemId)));
  return items.map(item => ({ id: item.id, title: item.title, description: item.description, status: item.status, createdAt: item.createdAt, votes: votes.get(item.id) || 0, voted: voted.has(item.id) }))
    .sort((a, b) => ROADMAP_STATUSES.indexOf(a.status) - ROADMAP_STATUSES.indexOf(b.status) || b.votes - a.votes || b.createdAt - a.createdAt);
}

/** Anyone reads the roadmap once packages are on sale; before that, only members who may vote. */
export async function roadmap(context) {
  const userId = viewerId(context), canVote = Boolean(userId) && (await getLoaders(context).entitlements.load(String(userId))).has('ROADMAP_VOTE');
  if (!featureEnabled('subscriptions') && !canVote) throw fail('Yol haritası henüz açık değil.', 'FEATURE_DISABLED');
  const items = await RoadmapItem.find({ status: { $ne: 'ARCHIVED' } }).sort({ createdAt: -1 }).limit(LIMIT).exec();
  return { canVote, items: await views(items, userId) };
}

/** Taking a vote back works after the package has ended; a new vote needs it, and an item that is still only planned. */
export async function voteRoadmapItem(context, { id: itemId, voted }) {
  const user = await actor(context);
  if (voted) await entitlements.require(context, 'ROADMAP_VOTE');
  const item = await RoadmapItem.findOne({ _id: id(itemId), status: { $ne: 'ARCHIVED' } });
  if (!item) throw fail('Bu madde artık listede değil.', 'NOT_FOUND');
  if (!voted) await RoadmapVote.deleteOne({ itemId: item._id, userId: user._id });
  else {
    if (item.status !== 'PLANNED') throw fail('Bu madde için oylama bitti.', 'CONFLICT');
    await RoadmapVote.init();
    try { await RoadmapVote.updateOne({ itemId: item._id, userId: user._id }, { $setOnInsert: { itemId: item._id, userId: user._id } }, { upsert: true }); }
    catch (error) { if (error.code !== 11000) throw error; }
  }
  return (await views([item], user._id))[0];
}

export async function adminRoadmap(context) {
  await requireAdmin(context);
  return views(await RoadmapItem.find().sort({ createdAt: -1 }).limit(LIMIT).exec(), null);
}

/** Archiving takes an item off the list and keeps its votes; deleteRoadmapItem removes both for good. */
export async function saveRoadmapItem(context, { id: itemId, input }) {
  if (itemId) id(itemId);
  const values = { title: text(input.title, 'Başlık', 3, 120), description: text(input.description || '', 'Açıklama', 0, 1000), status: input.status };
  await Promise.all([AdminAudit.init(), RoadmapItem.init()]);
  const saved = await transact(async session => {
    const admin = await requireAdmin(context, session);
    if (!itemId && await RoadmapItem.countDocuments().session(session) >= LIMIT) throw fail(`Yol haritasında en fazla ${LIMIT} madde olabilir.`, 'CONFLICT');
    const item = itemId ? await RoadmapItem.findByIdAndUpdate(itemId, { $set: values }, { returnDocument: 'after', runValidators: true, session })
      : (await RoadmapItem.create([values], { session }))[0];
    if (!item) throw fail('Madde bulunamadı.', 'NOT_FOUND');
    await AdminAudit.create([{ actorId: admin._id, resource: 'RoadmapItem', recordId: item.id, action: itemId ? 'ROADMAP_UPDATE' : 'ROADMAP_CREATE', reason: 'Yol haritası düzenlendi.', fields: Object.keys(values) }], { session });
    return item;
  });
  return (await views([saved], null))[0];
}

/** Removes an item together with its votes. The audit keeps its title. */
export async function deleteRoadmapItem(context, { id: itemId }) {
  id(itemId);
  await AdminAudit.init();
  return transact(async session => {
    const admin = await requireAdmin(context, session);
    const item = await RoadmapItem.findByIdAndDelete(itemId, { session });
    if (!item) throw fail('Madde bulunamadı.', 'NOT_FOUND');
    await RoadmapVote.deleteMany({ itemId: item._id }, { session });
    await AdminAudit.create([{ actorId: admin._id, resource: 'RoadmapItem', recordId: item.id, action: 'ROADMAP_DELETE', reason: `“${item.title}” oylarıyla birlikte silindi.`, fields: [] }], { session });
    return true;
  });
}
