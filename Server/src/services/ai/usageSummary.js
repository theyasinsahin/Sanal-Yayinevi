import AiJob from '../../models/aiJob.js';
import AiUsage from '../../models/aiUsage.js';
import { AI_FEATURES, aiFeatureEnabled, aiModels, settings } from '../../config/aiAndModeration.js';
import { requireAdmin } from '../../utils/adminAccess.js';
import { monthStart } from './budget.js';

export async function aiUsageSummary(context) {
  await requireAdmin(context);
  const [usage, jobs] = await Promise.all([
    AiUsage.aggregate([{ $match: { createdAt: { $gte: monthStart() } } }, { $group: { _id: '$feature', requests: { $sum: 1 }, inputTokens: { $sum: '$inputTokens' }, outputTokens: { $sum: '$outputTokens' }, costUsd: { $sum: '$costUsd' } } }]),
    AiJob.aggregate([{ $group: { _id: '$state', count: { $sum: 1 } } }]),
  ]);
  const jobCount = state => jobs.find(item => item._id === state)?.count || 0;
  return {
    monthStart: monthStart(), budgetUsd: settings.monthlyBudgetUsd, spentUsd: usage.reduce((sum, item) => sum + item.costUsd, 0), model: aiModels().FAST,
    features: AI_FEATURES.map(feature => ({ requests: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, ...usage.find(item => item._id === feature), feature, enabled: aiFeatureEnabled(feature) })),
    waitingJobs: jobCount('PENDING') + jobCount('RUNNING'), pausedJobs: jobCount('BUDGET_PAUSED'), failedJobs: jobCount('FAILED'),
  };
}
