import AiUsage from '../../models/aiUsage.js';
import Notification from '../../models/notification.js';
import User from '../../models/user.js';
import { settings } from '../../config/aiAndModeration.js';
import { AiError } from './errors.js';

// The provider bills by UTC month.
export const monthStart = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

export async function spentThisMonth() {
  const [total] = await AiUsage.aggregate([{ $match: { createdAt: { $gte: monthStart() } } }, { $group: { _id: null, usd: { $sum: '$costUsd' } } }]);
  return total?.usd || 0;
}

const dollars = value => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
async function notifyAdmins() {
  const month = monthStart().toISOString().slice(0, 7);
  const admins = await User.find({ role: 'ADMIN', isDeleted: false, isActive: { $ne: false } }).select('_id').lean();
  for (const admin of admins) {
    const dedupKey = `ai-budget:${month}:${admin._id}`;
    // Once a month is enough, also when several jobs reach the limit together.
    await Notification.updateOne({ dedupKey }, { $setOnInsert: { dedupKey, userId: admin._id, type: 'AI_BUDGET', icon: '💸', title: 'Aylık yapay zekâ bütçesi doldu',
      message: `Bu ayki ${dollars(settings.monthlyBudgetUsd)} USD sınırına ulaşıldı. Yeni yapay zekâ işleri ay başına veya sınır yükseltilene kadar bekliyor.` } }, { upsert: true })
      .catch(error => { if (error.code !== 11000) throw error; });
  }
}

/** Throws unless the month can still pay for the most this request can cost, so the limit is never passed. */
export async function requireBudget(worstCaseUsd) {
  if (await spentThisMonth() + worstCaseUsd <= settings.monthlyBudgetUsd) return;
  await notifyAdmins();
  throw new AiError('BUDGET_REACHED', 'budget');
}
