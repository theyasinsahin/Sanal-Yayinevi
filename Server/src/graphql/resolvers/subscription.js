import { featureEnabled } from '../../config/environment.js';
import { PLAN_CODES, PLANS, TRIAL_DAYS } from '../../config/plans.js';
import { LEGAL_DOCUMENTS, PURCHASE_CONSENTS } from '../../config/legalVersions.js';
import { featureOpenFor } from '../../services/bundleService.js';
import * as subscriptions from '../../services/subscriptionService.js';
import * as students from '../../services/studentVerificationService.js';
import * as complimentary from '../../services/complimentaryService.js';

const features = ['subscriptions', 'publisherOffers', 'printInterest', 'weeklyReport', 'aiRecommendations', 'yearInReview', 'roadmap'];

export default {
  Query: {
    // A feature in early access is open for Betik Yerlisi members only.
    appFeatures: async (_, __, context) => ({
      ...Object.fromEntries(await Promise.all(features.map(async name => [name, await featureOpenFor(context, name)]))),
      // Only shows the packages; it opens neither the sale nor a right, and a real sale replaces it.
      packagePreview: featureEnabled('packagePreview') && !featureEnabled('subscriptions'),
    }),
    plans: () => PLAN_CODES.map(code => ({ code, name: PLANS[code].name, monthlyMinor: PLANS[code].prices.MONTHLY, yearlyMinor: PLANS[code].prices.YEARLY,
      studentMonthlyMinor: PLANS[code].prices.STUDENT_MONTHLY ?? null, trialDays: TRIAL_DAYS, entitlements: PLANS[code].entitlements,
      onSale: featureEnabled('subscriptions') && PLANS[code].onSale })),
    purchaseDocuments: () => PURCHASE_CONSENTS.map(type => ({ type, ...LEGAL_DOCUMENTS[type] })),
    mySubscriptions: (_, __, context) => subscriptions.mySubscriptions(context),
    myComplimentaryPackages: (_, __, context) => complimentary.myComplimentaryPackages(context),
    availableTrials: (_, __, context) => subscriptions.availableTrials(context),
    myStudentStatus: (_, __, context) => students.studentStatus(context),
    subscriptionIssues: (_, args, context) => subscriptions.subscriptionIssues(context, args),
    complimentaryGrants: (_, args, context) => complimentary.complimentaryGrants(context, args),
  },
  Mutation: {
    startSubscription: (_, args, context) => subscriptions.startSubscription(context, args),
    cancelSubscription: (_, { id }, context) => subscriptions.cancelSubscription(context, id),
    resumeSubscription: (_, args, context) => subscriptions.resumeSubscription(context, args),
    retrySubscriptionPayment: (_, { id }, context) => subscriptions.retrySubscriptionPayment(context, id),
    requestStudentCode: (_, { schoolEmail }, context) => students.requestStudentCode(context, schoolEmail),
    confirmStudentCode: (_, { code }, context) => students.confirmStudentCode(context, code),
    closeSubscriptionIssue: (_, args, context) => subscriptions.closeSubscriptionIssue(context, args),
    grantComplimentary: (_, args, context) => complimentary.grantComplimentary(context, args),
    revokeComplimentary: (_, args, context) => complimentary.revokeComplimentary(context, args),
  },
};
