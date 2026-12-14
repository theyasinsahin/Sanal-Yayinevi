import { graphql } from 'graphql';
import { connect, clearDatabase, closeDatabase } from './db.js';
import schema from '../src/graphql/schema.js';
import User from '../src/models/user.js';
import Badge from '../src/models/badge.js';
import UserBadge from '../src/models/userBadge.js';
import UserScore from '../src/models/userScore.js';
import Notification from '../src/models/notification.js';
import * as scores from '../src/services/scoreService.js';
import { awardPoints } from '../src/services/scoreAwards.js';
import { seedBadges } from '../src/services/developmentReferenceData.js';
import { badgeSeed } from '../src/data/badges.js';
import { syncBadgeCopy } from '../src/services/badgeCopySync.js';
import { topBadges, visibleUserBadges } from '../src/services/badgeTiers.js';

let user;
beforeAll(async () => { await connect(); await scores.initializeScores(); });
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => {
  user = await User.create({ username: 'reader', fullName: 'Reader', email: 'reader@example.test', password: 'test' });
  await seedBadges();
});

const shownKeys = async () => {
  const result = await graphql({
    schema, contextValue: { UserBadge },
    source: `query($userId: ID!) { getUserBadges(userId: $userId) { badge { key } } }`, variableValues: { userId: user.id },
  });
  expect(result.errors).toBeUndefined();
  return result.data.getUserBadges.map(entry => entry.badge.key).sort();
};
const earnedKeys = async () => (await UserBadge.find({ userId: user.id }).populate('badgeId')).map(entry => entry.badgeId.key).sort();
const comment = n => scores.onCommentCreated(user.id, `comment-${n}`);
const announced = async () => (await Notification.find({ type: 'BADGE_EARNED' }).sort({ createdAt: 1 })).map(entry => entry.meta.badgeKey);

test('a higher badge replaces the lower ones of the same statistic when shown', async () => {
  await comment(1);
  expect(await shownKeys()).toEqual(['first_comment']);
  for (let n = 2; n <= 15; n += 1) await comment(n);
  expect(await shownKeys()).toEqual(['comments_15']);
  // The lower badge is kept as history, only hidden.
  expect(await earnedKeys()).toEqual(['comments_15', 'first_comment']);
  expect(await announced()).toEqual(['first_comment', 'comments_15']);
});

test('ladders are independent: quotes, comments and reading do not hide each other', async () => {
  await comment(1);
  await scores.onQuoteCreated(user.id, 'quote-1');
  await awardPoints(user.id, 1, 'reading', { stat: 'minutesRead', amount: 100, message: 'Okuma', sourceId: 'read-1' });
  expect(await shownKeys()).toEqual(['first_comment', 'first_quote', 'reading_100']);
  await awardPoints(user.id, 1, 'reading', { stat: 'minutesRead', amount: 400, message: 'Okuma', sourceId: 'read-2' });
  expect(await shownKeys()).toEqual(['first_comment', 'first_quote', 'reading_500']);
});

test('crossing several thresholds at once announces only the highest badge', async () => {
  await awardPoints(user.id, 1, 'reading', { stat: 'minutesRead', amount: 510, message: 'Okuma', sourceId: 'read-1' });
  expect(await earnedKeys()).toEqual(['reading_100', 'reading_500']);
  expect(await shownKeys()).toEqual(['reading_500']);
  expect(await announced()).toEqual(['reading_500']);
  expect((await UserScore.findOne({ userId: user.id })).stats.minutesRead).toBe(510);
});

test('existing users who already hold both badges see only the highest one, without a migration', async () => {
  const badges = await Badge.find({ key: { $in: ['first_quote', 'quotes_10'] } });
  await UserBadge.create(badges.map(badge => ({ userId: user.id, badgeId: badge.id })));
  expect(await shownKeys()).toEqual(['quotes_10']);
});

test('ladder helpers keep equal thresholds and badges with no ladder', () => {
  const make = (key, stat, threshold) => ({ key, condition: { stat, threshold } });
  const list = [make('a1', 'x', 1), make('a2', 'x', 5), make('b', 'y', 1), make('c1', 'z', 3), make('c2', 'z', 3)];
  expect(topBadges(list).map(badge => badge.key)).toEqual(['a2', 'b', 'c1', 'c2']);
  expect(visibleUserBadges([{ badgeId: null }, { badgeId: make('a1', 'x', 1) }, { badgeId: make('a2', 'x', 5) }]).map(entry => entry.badgeId?.key)).toEqual([undefined, 'a2']);
});

test('sync dry run lists wording changes and writes nothing', async () => {
  await Badge.updateOne({ key: 'first_comment' }, { $set: { name: 'İlk Adım', description: 'İlk yorumunu yaptın!', icon: '📖' } });
  await Badge.deleteOne({ key: 'chapters_5' });
  const before = await Badge.find().lean();
  const report = await syncBadgeCopy();
  expect(report).toMatchObject({ applied: false, missing: ['chapters_5'], unchanged: 8 });
  expect(report.changes).toHaveLength(1);
  expect(Object.keys(report.changes[0].fields).sort()).toEqual(['description', 'icon', 'name']);
  expect(await Badge.find().lean()).toEqual(before);
});

test('sync apply updates only wording and keeps thresholds, stats and earned badges', async () => {
  await Badge.updateOne({ key: 'first_comment' }, { $set: { name: 'İlk Adım', icon: '📖', 'condition.threshold': 2 } });
  await UserBadge.create({ userId: user.id, badgeId: (await Badge.findOne({ key: 'first_comment' })).id });
  const report = await syncBadgeCopy({ apply: true });
  expect(report.applied).toBe(true);
  const badge = await Badge.findOne({ key: 'first_comment' }).lean();
  const wanted = badgeSeed.find(entry => entry.key === 'first_comment');
  expect(badge).toMatchObject({ name: wanted.name, description: wanted.description, icon: wanted.icon, condition: { stat: 'commentsCreated', threshold: 2 } });
  expect(await UserBadge.countDocuments()).toBe(1);
  expect((await syncBadgeCopy()).changes).toEqual([]);
});
