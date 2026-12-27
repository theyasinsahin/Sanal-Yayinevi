import { readerAppearance, updateReaderAppearance } from '../../services/readerAppearanceService.js';
import { offlineBook, offlineCheckIn } from '../../services/offlineBookService.js';
import { personalRecommendations, setPersonalRecommendations } from '../../services/personalRecommendationService.js';
import { readingGoals, removeReadingGoal, setReadingGoal } from '../../services/readingGoalService.js';

const pass = service => (_, args, context) => service(context, args);
const own = (profile, viewer) => Boolean(viewer) && String(profile._id || profile.id) === String(viewer._id || viewer.id);
export default {
  Query: { personalRecommendations: pass(personalRecommendations), readingGoals: pass(readingGoals), offlineBook: pass(offlineBook), offlineCheckIn: pass(offlineCheckIn) },
  Mutation: { setPersonalRecommendations: pass(setPersonalRecommendations), setReadingGoal: pass(setReadingGoal), removeReadingGoal: pass(removeReadingGoal), updateReaderAppearance: pass(updateReaderAppearance) },
  ReadingGoal: { id: goal => String(goal._id) },
  User: {
    personalRecommendations: (profile, _, { user }) => own(profile, user) ? profile.personalRecommendations === true : null,
    readerAppearance: (profile, _, context) => own(profile, context.user) ? readerAppearance(profile, context) : null,
  },
};
