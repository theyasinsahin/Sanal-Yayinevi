import { getMobileAppConfig } from '../../services/mobileAppService.js';

export default {
  Query: {
    mobileAppConfig: () => getMobileAppConfig(),
  },
};
