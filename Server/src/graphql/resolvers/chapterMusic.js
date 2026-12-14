import { musicAvailable } from '../../services/chapterMusic.js';

export default {
  Query: {
    chapterMusicAvailable: () => musicAvailable(),
  },
};
