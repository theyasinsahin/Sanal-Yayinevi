import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { configureDockerDevelopment } from './dockerDevelopment.js';

// Deployment variables take precedence; production never loads development secrets.
if (process.env.BETIK_DOCKER_DEV === 'true') {
  configureDockerDevelopment();
} else if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: fileURLToPath(new URL(process.env.NODE_ENV === 'production' ? '../../.env.prod' : '../../.env', import.meta.url)) });
}

const FLAGS = Object.freeze({
  subscriptions: 'SUBSCRIPTIONS_ENABLED',
  publisherOffers: 'PUBLISHER_OFFERS_ENABLED',
  printInterest: 'PRINT_INTEREST_ENABLED',
  weeklyReport: 'WEEKLY_REPORT_ENABLED',
  aiRecommendations: 'AI_RECOMMENDATIONS_ENABLED',
  yearInReview: 'YEAR_IN_REVIEW_ENABLED',
  readingHistory: 'READING_HISTORY_ENABLED',
  roadmap: 'ROADMAP_ENABLED',
  packagePreview: 'PACKAGE_PREVIEW_ENABLED',
});
export const FEATURES = Object.freeze(Object.keys(FLAGS));
/** Every product flag is read here; AI_RECOMMENDATIONS_ENABLED also joins the AI budget and startup checks (aiAndModeration.js). Only the exact text "true" opens one, so a typo keeps it closed. */
export const featureEnabled = (feature, env = process.env) => {
  if (!FLAGS[feature]) throw new Error(`Unknown feature: ${feature}`);
  return env[FLAGS[feature]] === 'true';
};
/** Closed features that Betik Yerlisi members may already use: a comma separated list of the names above. Unknown names are ignored. */
export const earlyFeatureNames = (env = process.env) => [...new Set((env.EARLY_ACCESS_FEATURES || '').split(',').map(name => name.trim()))].filter(name => FLAGS[name] && !featureEnabled(name, env));
