import { createHash } from 'node:crypto';
import { GraphQLError } from 'graphql';
import SecurityRateBucket from '../models/securityRateBucket.js';

const digest = value => createHash('sha256').update(value).digest('hex');
const keyFor = (scope, identity, windowMs, now) => digest(`${scope}:${identity}:${Math.floor(now / windowMs)}`);
export const rateError = () => new GraphQLError('Çok fazla deneme yapıldı. Lütfen daha sonra tekrar deneyin.', { extensions: { code: 'RATE_LIMITED', http: { status: 429 } } });

// Shared, atomic fixed windows across workers. The window is part of the key:
// correctness does not depend on the asynchronous MongoDB TTL monitor.
export async function consumeRate(scope, identity, limit, windowMs, now = Date.now()) {
  const window = Math.floor(now / windowMs);
  const _id = keyFor(scope, identity, windowMs, now);
  let bucket;
  try {
    bucket = await SecurityRateBucket.findOneAndUpdate({ _id }, {
      $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 2) * windowMs) },
    }, { upsert: true, returnDocument: 'after' }).lean().exec();
  } catch (error) {
    if (error.code !== 11000) throw error; // Store outage fails closed.
    bucket = await SecurityRateBucket.findOneAndUpdate({ _id }, { $inc: { count: 1 } }, { returnDocument: 'after' }).lean().exec();
  }
  if (!bucket || bucket.count > limit) throw rateError();
}

export async function checkRate(scope, identity, limit, windowMs, now = Date.now()) {
  const bucket = await SecurityRateBucket.findById(keyFor(scope, identity, windowMs, now)).select('count').lean().exec();
  if (bucket && bucket.count >= limit) throw rateError();
}

const policies = {
  login: [20, 15 * 60000, 10], googleAuth: [20, 15 * 60000],
  sendRegistrationCode: [5, 15 * 60000, 3], register: [15, 15 * 60000, 5],
  forgotPassword: [5, 15 * 60000, 3], resetPassword: [10, 15 * 60000],
  completeGoogleRegistration: [10, 15 * 60000], requestEmailCode: [5, 15 * 60000], confirmEmailCode: [10, 15 * 60000], updateBirthDate: [10, 15 * 60000],
  changePassword: [10, 15 * 60000], changeEmail: [10, 15 * 60000],
  verifySessionAccessCode: [10, 15 * 60000], sendSuggestion: [5, 15 * 60000],
  checkUsernameAvailability: [60, 10 * 60000],
  createSharedHighlight: [40, 15 * 60000], saveNotebookEntry: [120, 15 * 60000], saveNotebookCollection: [40, 15 * 60000],
  offlineBook: [40, 60 * 60000], setPersonalRecommendations: [20, 15 * 60000], setReadingGoal: [40, 15 * 60000], muteHighlightSender: [20, 15 * 60000],
  reportContent: [30, 15 * 60000], appealModeration: [10, 15 * 60000],
  startSubscription: [10, 15 * 60000], resumeSubscription: [10, 15 * 60000], retrySubscriptionPayment: [5, 15 * 60000],
  requestStudentCode: [5, 15 * 60000], confirmStudentCode: [10, 15 * 60000],
  setPrintInterest: [60, 15 * 60000], voteRoadmapItem: [60, 15 * 60000],
  estimatePrint: [120, 15 * 60000], sendOfferRequest: [10, 60 * 60000], sendOfferMessage: [60, 15 * 60000], shareOfferContact: [10, 15 * 60000],
  sendPublisherOffer: [30, 60 * 60000], respondToOffer: [30, 15 * 60000], blockPublisher: [30, 15 * 60000], reportDealSigned: [20, 60 * 60000], confirmDealSigned: [20, 60 * 60000],
  requestManuscriptReview: [10, 15 * 60000], setManuscriptReviewConsent: [20, 15 * 60000],
};
export async function limitOperation(context, name, args, mutation) {
  if (name === 'registerAndLogin') name = 'register';
  const req = context.req || context.socketRequest;
  if (!req) return; // In-process service calls have no remote caller.
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  await consumeRate('api', ip, 600, 60000);
  const policy = policies[name];
  if (policy) {
    const [limit, windowMs, accountLimit] = policy;
    await consumeRate(`operation:${name}`, ip, limit, windowMs);
    if (accountLimit) await consumeRate(`account:${name}`, String(args.email || '').trim().toLowerCase(), accountLimit, windowMs);
  } else if (mutation) await consumeRate('mutation', context.user?.id || ip, 120, 60000);
}
