import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { DAY, member, onSale, subscription } from './subscriptionFixtures.js';
import ComplimentaryGrant from '../src/models/complimentaryGrant.js';
import * as entitlements from '../src/services/entitlementService.js';
import { ENTITLEMENTS, PLANS, plansWith } from '../src/config/plans.js';

// Which root field refuses without the right. A key without a guard, or a guard that is not in the schema, fails here.
// EARLY_ACCESS has no action of its own: `earlyAccess` lists what it opens and every such service asks requireFeature (bundle.test.js).
const GUARDS = {
  AUTHOR_NAMED_READERS: ['getBookReaders'],
  AUTHOR_CHAPTER_ANALYTICS: ['bookReaderInsights'],
  AUTHOR_MANUSCRIPT_REVIEW: ['requestManuscriptReview'],
  AUTHOR_BETA_ROOM: ['createSession'],
  AUTHOR_SCHEDULED_CHAPTERS: ['scheduleChapter'],
  AUTHOR_PRINT_EXPORT: ['requestBookExport'],
  AUTHOR_PUBLISHER_REQUESTS: ['estimatePrint', 'sendOfferRequest'],
  HOST_MULTI_ROOMS: ['createSession'],
  HOST_PRIVATE_ROOMS: ['createSession'],
  HOST_SCHEDULE: ['scheduleSessionEvent'],
  HOST_COHOST: ['setSessionCoHosts'],
  HOST_ROOM_STATS: ['sessionStats'],
  HOST_ARCHIVE: ['saveSessionNote', 'sessionArchive'],
  HOST_ROOM_PAGE: ['updateSessionPage'],
  READER_UNDERLINE: ['createSharedHighlight'],
  READER_QUOTE_NOTEBOOK: ['createSharedHighlight', 'saveNotebookEntry', 'saveNotebookCollection'],
  READER_WEEKLY_REPORT: ['weeklyReport'],
  READER_AI_RECOMMENDATIONS: ['personalRecommendations'],
  READER_GOALS: ['setReadingGoal'],
  READER_OFFLINE: ['offlineBook', 'offlineCheckIn'],
  READER_THEMES: ['updateReaderAppearance'],
  BUNDLE_BADGE: ['setBundleBadgeHidden'],
  EARLY_ACCESS: ['earlyAccess'],
  ROADMAP_VOTE: ['voteRoadmapItem'],
};

beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);

test('every right in plans.js has a guard', () => {
  expect(Object.keys(GUARDS).sort()).toEqual([...ENTITLEMENTS].sort());
  const fields = { ...schema.getQueryType().getFields(), ...schema.getMutationType().getFields() };
  for (const names of Object.values(GUARDS)) for (const name of names) expect(fields[name]).toBeDefined();
});

const singles = ['READER', 'AUTHOR', 'HOST'];
const day = days => new Date(Date.now() + days * DAY);
const states = [
  ['no package', async () => {}, () => false],
  ['the right package', (user, key) => subscription(user, plansWith(key)[0]), () => true],
  ['a wrong package', (user, key) => subscription(user, singles.find(plan => !PLANS[plan].entitlements.includes(key))), () => false],
  ['the bundle', user => subscription(user, 'BUNDLE'), () => true],
  ['a trial', (user, key) => subscription(user, plansWith(key)[0], { status: 'TRIALING', trialEndsAt: day(2), currentPeriodEnd: day(2) }), () => true],
  ['canceled, period not over', (user, key) => subscription(user, plansWith(key)[0], { status: 'CANCELED', cancelAtPeriodEnd: true, currentPeriodEnd: day(2) }), () => true],
  ['expired', (user, key) => subscription(user, plansWith(key)[0], { status: 'EXPIRED', open: false, currentPeriodEnd: day(-1) }), () => false],
  ['a complimentary package', (user, key) => ComplimentaryGrant.create({ userId: user._id, plan: plansWith(key)[0], startsAt: day(-1), endsAt: day(1), reason: 'Deneme', grantedBy: user._id }), () => true],
];

describe.each(states)('%s', (_, prepare, expected) => {
  test.each(ENTITLEMENTS.map(key => [key]))('%s', key => onSale(async () => {
    const user = await member(); await prepare(user, key);
    const refused = await entitlements.require({ user }, key).then(() => null, error => error.extensions.code);
    expect(refused).toBe(expected() ? null : 'ENTITLEMENT_REQUIRED');
  }));
});
