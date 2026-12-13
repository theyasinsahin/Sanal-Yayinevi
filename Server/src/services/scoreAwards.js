import mongoose from 'mongoose';
import UserScore from '../models/userScore.js';
import PointEvent from '../models/pointEvent.js';
import Badge from '../models/badge.js';
import UserBadge from '../models/userBadge.js';
import Notification from '../models/notification.js';
import { publishScoreUpdate } from './scoreUpdates.js';
import { topBadges } from './badgeTiers.js';

export const initializeScores = () => Promise.all([UserScore.init(), PointEvent.init(), Badge.init(), UserBadge.init(), Notification.init()]);

async function notifyPoints({ userId, points, message, meta, group, session }) {
  if (group) {
    const increments = Object.fromEntries(Object.entries({ ...meta, points }).filter(([, value]) => typeof value === 'number').map(([key, value]) => [`meta.${key}`, value]));
    const merged = await Notification.findOneAndUpdate({ userId, type: 'POINTS_EARNED', isRead: false, 'meta.group': group.key },
      { $inc: increments }, { new: true, session }).exec();
    if (merged) {
      await Notification.updateOne({ _id: merged._id }, { $set: { title: `+${merged.meta.points} Puan!`, message: group.message(merged.meta) } }, { session }).exec();
      return;
    }
  }
  await Notification.create([{ userId, type: 'POINTS_EARNED', title: `+${points} Puan!`, message, icon: '⭐',
    meta: { ...meta, points, ...(group ? { group: group.key } : {}) } }], { session });
}

export async function awardPoints(userId, points, action, options = {}) {
  // `group` merges repeated awards of one kind (reading minutes) into the reader's unread notification of
  // that kind, so a reading session shows "+7 Puan!" once instead of seven separate "+1 Puan!" entries.
  const { stat, amount = 1, sourceId, message, meta = {}, session: existingSession, group } = options;
  const operation = async session => {
    if (sourceId && await PointEvent.exists({ userId, action, sourceId }).session(session)) return UserScore.findOne({ userId }).session(session).exec();
    await PointEvent.create([{ userId, points, action, ...(sourceId ? { sourceId: String(sourceId) } : {}) }], { session });
    const increments = { totalPoints: points, ...(stat ? { [`stats.${stat}`]: amount } : {}) };
    const score = await UserScore.findOneAndUpdate({ userId }, { $inc: increments }, { upsert: true, new: true, session }).exec();
    await notifyPoints({ userId, points, message, meta, group, session });
    const eligible = (await Badge.find().session(session).exec()).filter(badge => (score.stats[badge.condition.stat] || 0) >= badge.condition.threshold);
    // Crossing several thresholds of one ladder at once (e.g. 90 -> 510 minutes) records the lower badges
    // quietly and announces only the highest, which is the one that replaces them.
    const announced = new Set(topBadges(eligible).map(badge => String(badge._id)));
    for (const badge of eligible) {
      const earned = await UserBadge.updateOne({ userId, badgeId: badge._id }, { $setOnInsert: { earnedAt: new Date() } }, { upsert: true, session }).exec();
      if (earned.upsertedCount && announced.has(String(badge._id))) await Notification.create([{
        userId, type: 'BADGE_EARNED', title: 'Yeni Rozet Kazandın! 🏅',
        message: `${badge.icon} ${badge.name} rozeti kazandın: ${badge.description}`, icon: badge.icon, meta: { badgeKey: badge.key },
      }], { session });
    }
    return score;
  };
  if (existingSession) return operation(existingSession);
  await initializeScores();
  try {
    const score = await mongoose.connection.transaction(operation);
    await publishScoreUpdate(userId);
    return score;
  }
  catch (error) {
    if (error.code === 11000 && sourceId && await PointEvent.exists({ userId, action, sourceId })) return UserScore.findOne({ userId }).exec();
    throw error;
  }
}

export const onQuoteCreated = (userId, sourceId) => awardPoints(userId, 10, 'quote', { stat: 'quotesCreated', sourceId: sourceId && String(sourceId), message: 'Alıntı yaptığın için puan kazandın.' });
export const onCommentCreated = (userId, sourceId) => awardPoints(userId, 5, 'comment', { stat: 'commentsCreated', sourceId: sourceId && String(sourceId), message: 'Yorum yaptığın için puan kazandın.' });
export const onRepostCreated = (userId, sourceId) => awardPoints(userId, 3, 'repost', { stat: 'repostsCreated', sourceId: sourceId && String(sourceId), message: 'Alıntıyı yeniden paylaştığın için puan kazandın.' });
export const onBookPublished = (userId, sourceId) => awardPoints(userId, 50, 'publish', { stat: 'booksPublished', sourceId: sourceId && String(sourceId), message: 'Kitap yayınladığın için puan kazandın.' });
export const onChapterAdded = (userId, sourceId) => awardPoints(userId, 15, 'chapter', { stat: 'chaptersAdded', sourceId: sourceId && String(sourceId), message: 'Bölüm eklediğin için puan kazandın.' });
export const onSessionEntryAdded = (userId, sourceId) => awardPoints(userId, 5, 'sessionEntry', { stat: 'sessionEntriesCreated', sourceId: sourceId && String(sourceId), message: 'Oturuma katkı sağladığın için puan kazandın.' });
