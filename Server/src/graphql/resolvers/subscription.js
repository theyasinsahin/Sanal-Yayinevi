import { featureEnabled } from '../../config/environment.js';
import { PLAN_CODES, PLANS, TRIAL_DAYS } from '../../config/plans.js';
import * as complimentary from '../../services/complimentaryService.js';

const features = ['subscriptions', 'publisherOffers', 'printInterest', 'weeklyReport', 'aiRecommendations', 'yearInReview'];

export default {
  Query: {
    appFeatures: () => Object.fromEntries(features.map(name => [name, featureEnabled(name)])),
    plans: () => PLAN_CODES.map(code => ({ code, name: PLANS[code].name, monthlyMinor: PLANS[code].prices.MONTHLY, yearlyMinor: PLANS[code].prices.YEARLY,
      studentMonthlyMinor: PLANS[code].prices.STUDENT_MONTHLY ?? null, trialDays: TRIAL_DAYS, entitlements: PLANS[code].entitlements,
      onSale: featureEnabled('subscriptions') && PLANS[code].onSale })),
    complimentaryGrants: (_, args, context) => complimentary.complimentaryGrants(context, args),
  },
  Mutation: {
    grantComplimentary: (_, args, context) => complimentary.grantComplimentary(context, args),
    revokeComplimentary: (_, args, context) => complimentary.revokeComplimentary(context, args),
  },
};
