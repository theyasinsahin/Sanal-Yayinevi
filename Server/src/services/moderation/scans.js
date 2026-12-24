import ModerationScan from '../../models/moderationScan.js';
import { aiFeatureEnabled, settings } from '../../config/aiAndModeration.js';

/**
 * Notes that a public text is new or has changed. The classifier picks it up later in the background; a failure here
 * is logged and never reaches the writer, whose text has already passed the dictionary.
 */
export async function requestScan(targetType, targetId, authorId) {
  if (!aiFeatureEnabled('MODERATION')) return;
  const wait = targetType === 'CHAPTER' ? settings.chapterScanWaitMinutes * 60000 : settings.textScanWaitSeconds * 1000;
  const key = { targetType, targetId };
  const mark = () => ModerationScan.updateOne(key, { $set: { ...key, authorId, dueAt: new Date(Date.now() + wait) }, $unset: { batchId: 1, result: 1 } }, { upsert: true });
  try {
    await ModerationScan.init();
    await mark().catch(error => { if (error.code !== 11000) throw error; return mark(); });
  } catch (error) { console.error('Moderation scan could not be queued:', error.name); }
}
