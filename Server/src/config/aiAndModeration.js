// Every adjustable number of reader insights, manuscript review and moderation lives here (Yasin, 2026-12-24).
// An environment variable of the same name overrides the default without a code change.
const positive = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const settings = Object.freeze({
  // Monthly ceiling for all LLM calls together, in US dollars.
  get monthlyBudgetUsd() { return positive('AI_MONTHLY_BUDGET_USD', 20); },
  // Numbers of a chapter stay hidden from its author below this many distinct readers.
  get insightsMinReaders() { return Math.ceil(positive('READER_INSIGHTS_MIN_READERS', 5)); },
  // This many different people reporting one short text hides it until an administrator decides.
  get reportsToHold() { return Math.ceil(positive('MODERATION_REPORTS_TO_HOLD', 3)); },
  get appealDays() { return positive('MODERATION_APPEAL_DAYS', 14); },
  // Copies of moderated text are erased after this long; the decision history itself stays.
  get evidenceDays() { return positive('MODERATION_EVIDENCE_DAYS', 180); },
});
