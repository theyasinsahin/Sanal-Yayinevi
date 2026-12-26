// Every adjustable number of reader insights, manuscript review and moderation lives here (Yasin, 2026-12-24).
// An environment variable of the same name overrides the default without a code change.
import { isPricedModel } from './aiPricing.js';

const positive = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const settings = Object.freeze({
  // Monthly ceiling for all LLM calls together, in US dollars.
  get monthlyBudgetUsd() { return positive('AI_MONTHLY_BUDGET_USD', 20); },
  // Calls of one job are remembered this long, so a job that resumes does not pay for them again.
  get aiCallDays() { return positive('AI_CALL_CACHE_DAYS', 30); },
  // Numbers of a chapter stay hidden from its author below this many distinct readers.
  get insightsMinReaders() { return Math.ceil(positive('READER_INSIGHTS_MIN_READERS', 5)); },
  // A median reading speed above this many words a minute marks a chapter as skimmed.
  get insightsSkimWordsPerMinute() { return positive('READER_INSIGHTS_SKIM_WPM', 500); },
  // Comments are summarised again after this many new ones, or after a week if anything changed.
  get insightsNewComments() { return Math.ceil(positive('READER_INSIGHTS_NEW_COMMENTS', 5)); },
  // The most one run of comment summaries may cost for one book, in US dollars. Longer discussions are sampled.
  get insightsRunUsd() { return positive('READER_INSIGHTS_RUN_USD', 0.02); },
  // A manuscript review whose highest possible cost is above this, in US dollars, is not started.
  get reviewMaxUsd() { return positive('MANUSCRIPT_REVIEW_MAX_USD', 0.5); },
  // New texts one author may have reviewed in 30 days, so that one person cannot use up the monthly budget.
  get reviewsPerMonth() { return Math.ceil(positive('MANUSCRIPT_REVIEWS_PER_MONTH', 5)); },
  // This many different people reporting one short text hides it until an administrator decides.
  get reportsToHold() { return Math.ceil(positive('MODERATION_REPORTS_TO_HOLD', 3)); },
  // Short texts wait this long for others, because one request can check many of them.
  get textScanWaitSeconds() { return positive('MODERATION_TEXT_SCAN_WAIT_SECONDS', 120); },
  // A chapter is checked once its text has not changed for this long.
  get chapterScanWaitMinutes() { return positive('MODERATION_CHAPTER_SCAN_WAIT_MINUTES', 10); },
  // How sure the classifier must be (0 to 1) before a serious finding hides a short text, and before any finding reaches an administrator.
  get holdConfidence() { return positive('MODERATION_HOLD_CONFIDENCE', 0.7); },
  get reviewConfidence() { return positive('MODERATION_REVIEW_CONFIDENCE', 0.4); },
  get appealDays() { return positive('MODERATION_APPEAL_DAYS', 14); },
  // Copies of moderated text are erased after this long; the decision history itself stays.
  get evidenceDays() { return positive('MODERATION_EVIDENCE_DAYS', 180); },
});

// Each LLM feature has its own switch. Only the exact value "true" turns one on, so all of them are off by default.
const FLAGS = Object.freeze({ READER_INSIGHTS: 'AI_READER_INSIGHTS_ENABLED', MANUSCRIPT_REVIEW: 'AI_MANUSCRIPT_REVIEW_ENABLED', MODERATION: 'AI_MODERATION_ENABLED', RECOMMENDATIONS: 'AI_RECOMMENDATIONS_ENABLED' });
export const AI_FEATURES = Object.freeze(Object.keys(FLAGS));
export const aiFeatureEnabled = (feature, env = process.env) => Boolean(FLAGS[feature]) && env[FLAGS[feature]] === 'true';

// Tests can never reach a real provider, whatever the environment says.
export const aiProviderName = (env = process.env) => (env.NODE_ENV === 'test' ? 'fake' : env.AI_PROVIDER?.trim() || 'anthropic');
export const aiModels = (env = process.env) => {
  const fast = env.AI_MODEL_FAST?.trim() || 'claude-haiku-5-5';
  return { FAST: fast, DEEP: env.AI_MODEL_DEEP?.trim() || fast };
};

/** Problems that would only show once a job runs; checked at startup, and only when a feature is switched on. */
export function aiConfigProblems(env = process.env) {
  if (!AI_FEATURES.some(feature => aiFeatureEnabled(feature, env))) return [];
  const problems = [], provider = aiProviderName(env);
  if (!['anthropic', 'fake'].includes(provider)) problems.push('AI_PROVIDER anthropic veya fake olmalı.');
  if (provider === 'fake' && env.NODE_ENV === 'production') problems.push('Üretimde AI_PROVIDER=fake kullanılamaz; uydurma sonuçlar kullanıcılara gösterilir.');
  if (provider === 'anthropic' && !env.ANTHROPIC_API_KEY?.trim()) problems.push('Bir yapay zekâ özelliği açık ama ANTHROPIC_API_KEY eksik.');
  for (const model of new Set(Object.values(aiModels(env)))) {
    if (!isPricedModel(model)) problems.push(`${model} modelinin fiyatı Server/src/config/aiPricing.js içinde yok; bütçe hesaplanamaz.`);
  }
  if (env.AI_MONTHLY_BUDGET_USD?.trim() && !(Number(env.AI_MONTHLY_BUDGET_USD) > 0)) problems.push('AI_MONTHLY_BUDGET_USD sıfırdan büyük bir sayı olmalı.');
  return problems;
}
