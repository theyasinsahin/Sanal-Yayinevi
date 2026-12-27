import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import User from '../src/models/user.js';
import ComplimentaryGrant from '../src/models/complimentaryGrant.js';
import { earlyFeatureNames } from '../src/config/environment.js';
import { featureOpenFor, requireFeature } from '../src/services/bundleService.js';
import { list } from '../src/services/entitlementService.js';
import { ENTITLEMENTS } from '../src/config/plans.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { DAY, buy, buyer, member, onSale, subscription } from './subscriptionFixtures.js';

const run = async (user, source, variableValues) => graphql({ schema, source, variableValues, contextValue: { user: user && await User.findById(user._id), User } });
const badge = async (viewer, profile) => (await run(viewer, 'query($id: ID!) { getUserById(id: $id) { bundleBadge packageFrame bundleBadgeHidden } }', { id: profile.id })).data.getUserById;
const hide = async (user, hidden) => run(user, 'mutation($hidden: Boolean!) { setBundleBadgeHidden(hidden: $hidden) { bundleBadge packageFrame bundleBadgeHidden } }', { hidden });
const early = async (value, work) => {
  process.env.EARLY_ACCESS_FEATURES = value;
  try { return await work(); } finally { delete process.env.EARLY_ACCESS_FEATURES; }
};
const refusal = promise => promise.then(() => null, error => error.extensions.code);

beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);

test('the bundle can be bought and opens every right', () => onSale(async () => {
  const user = await buyer();
  const { subscription: bought } = await buy(user, { plan: 'BUNDLE' });
  expect(bought).toMatchObject({ plan: 'BUNDLE', status: 'TRIALING' });
  expect([...await list(user._id)].sort()).toEqual([...ENTITLEMENTS].sort());
}));

describe('badge', () => {
  const none = { bundleBadge: false, packageFrame: null, bundleBadgeHidden: null };
  test('everybody sees the frame of the package; the badge belongs to Yerli members, and administrators have neither', () => onSale(async () => {
    const admin = await member({ role: 'ADMIN' }), free = await member();
    for (const plan of ['READER', 'AUTHOR', 'HOST', 'BUNDLE']) {
      const user = await member(); await subscription(user, plan);
      expect(await badge(null, user)).toEqual({ bundleBadge: plan === 'BUNDLE', packageFrame: plan, bundleBadgeHidden: null });
      expect((await badge(free, user)).packageFrame).toBe(plan);
    }
    expect(await badge(free, admin)).toEqual(none);
    expect(await badge(admin, free)).toEqual(none);
  }));

  test('a gift counts; of several packages one is shown, always the same', () => onSale(async () => {
    const user = await member(), admin = await member({ role: 'ADMIN' });
    await ComplimentaryGrant.create({ userId: user._id, plan: 'READER', startsAt: new Date(), endsAt: new Date(Date.now() + DAY), reason: 'Deneme üyesi', grantedBy: admin._id });
    expect((await badge(null, user)).packageFrame).toBe('READER');
    await subscription(user, 'HOST'); expect((await badge(null, user)).packageFrame).toBe('HOST');
    await subscription(user, 'AUTHOR'); expect((await badge(null, user)).packageFrame).toBe('AUTHOR');
  }));

  test('what is free until the sale gives nobody a frame', async () => {
    expect(await badge(null, await member({ sessionCreationAccess: { status: 'APPROVED' } }))).toEqual(none);
  });

  test('it can be hidden and shown again; when the package ends it is gone', () => onSale(async () => {
    const user = await member(), stranger = await member(), item = await subscription(user, 'AUTHOR');
    expect((await hide(user, true)).data.setBundleBadgeHidden).toEqual({ ...none, bundleBadgeHidden: true });
    expect(await badge(stranger, user)).toEqual(none);
    expect((await hide(user, false)).data.setBundleBadgeHidden.packageFrame).toBe('AUTHOR');
    await item.updateOne({ status: 'EXPIRED', open: false });
    expect(await badge(stranger, user)).toEqual(none);
    expect((await hide(user, false)).data.setBundleBadgeHidden.packageFrame).toBeNull();
    expect((await hide(null, true)).errors[0].extensions.code).toBe('UNAUTHENTICATED');
  }));

  test('a parent with only a few fields does not uncover a hidden badge', () => onSale(async () => {
    const user = await member({ bundleBadgeHidden: true }); await subscription(user, 'BUNDLE');
    const field = schema.getType('User').getFields().bundleBadge;
    expect(await field.resolve({ _id: user._id }, {}, {}, {})).toBe(false);
    expect(await schema.getType('User').getFields().packageFrame.resolve({ _id: user._id }, {}, {}, {})).toBeNull();
  }));
});

describe('early access', () => {
  const names = async () => (await run(null, '{ earlyAccess { feature name } }')).data.earlyAccess;

  test('nothing is early by default; unknown, unlisted and already open names are ignored', async () => {
    expect(await names()).toEqual([]);
    await early('yearInReview, typo ,publisherOffers', async () => expect(await names()).toEqual([{ feature: 'yearInReview', name: 'Yılın özeti' }]));
    expect(earlyFeatureNames({ EARLY_ACCESS_FEATURES: 'yearInReview', YEAR_IN_REVIEW_ENABLED: 'true' })).toEqual([]);
  });

  test('an early feature is open for Yerli members only and shows the package card to the rest', () => onSale(() => early('yearInReview', async () => {
    const yerli = await member(), given = await member(), reader = await member();
    await subscription(yerli, 'BUNDLE'); await subscription(reader, 'READER');
    await ComplimentaryGrant.create({ userId: given._id, plan: 'BUNDLE', startsAt: new Date(Date.now() - DAY), endsAt: new Date(Date.now() + DAY), reason: 'Deneme', grantedBy: given._id });
    for (const user of [yerli, given]) { expect(await featureOpenFor({ user }, 'yearInReview')).toBe(true); expect(await refusal(requireFeature({ user }, 'yearInReview', 'x'))).toBeNull(); }
    expect(await featureOpenFor({ user: reader }, 'yearInReview')).toBe(false);
    expect(await featureOpenFor({}, 'yearInReview')).toBe(false);
    expect(await refusal(requireFeature({ user: reader }, 'yearInReview', 'x'))).toBe('ENTITLEMENT_REQUIRED');
  })));

  test('a closed feature stays closed for Yerli members too, an open one is open for everybody', () => onSale(async () => {
    const yerli = await member(); await subscription(yerli, 'BUNDLE');
    expect(await refusal(requireFeature({ user: yerli }, 'yearInReview', 'x'))).toBe('FEATURE_DISABLED');
    process.env.YEAR_IN_REVIEW_ENABLED = 'true';
    try { expect(await refusal(requireFeature({}, 'yearInReview', 'x'))).toBeNull(); } finally { delete process.env.YEAR_IN_REVIEW_ENABLED; }
  }));
});
