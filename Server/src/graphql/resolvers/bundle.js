import { earlyAccess, packageFrame, setBundleBadgeHidden, showsBundleBadge } from '../../services/bundleService.js';
import { adminRoadmap, deleteRoadmapItem, roadmap, saveRoadmapItem, voteRoadmapItem } from '../../services/roadmapService.js';

const pass = service => (_, args, context) => service(context, args);
const own = (profile, viewer) => Boolean(viewer) && String(profile._id || profile.id) === String(viewer._id || viewer.id);

export default {
  Query: { roadmap: pass(roadmap), earlyAccess, adminRoadmap: pass(adminRoadmap) },
  Mutation: { voteRoadmapItem: pass(voteRoadmapItem), setBundleBadgeHidden: pass(setBundleBadgeHidden), saveRoadmapItem: pass(saveRoadmapItem), deleteRoadmapItem: pass(deleteRoadmapItem) },
  User: {
    bundleBadge: (profile, _, context) => showsBundleBadge(profile, context),
    packageFrame: (profile, _, context) => packageFrame(profile, context),
    bundleBadgeHidden: (profile, _, { user }) => own(profile, user) ? profile.bundleBadgeHidden === true : null,
  },
};
