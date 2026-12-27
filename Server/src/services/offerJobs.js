// Work around requests and offers that nobody is waiting for.
import { featureEnabled } from '../config/environment.js';
import { eraseOldOffers } from './offerRetention.js';
import { refreshDiscovery } from './publisherDiscoveryService.js';
import { expireOffers } from './publisherOfferService.js';
import { defineScheduledJob, hourly } from './scheduler.js';
import { recordMissingFees } from './successFeeService.js';

defineScheduledJob('offers', { key: hourly, async run(now) {
  await expireOffers({ now });
  await recordMissingFees();
  if (featureEnabled('publisherOffers')) await refreshDiscovery({ now });
} });
// Erasing goes on while the feature is switched off.
defineScheduledJob('offer-retention', { key: now => now.toISOString().slice(0, 10), run: now => eraseOldOffers({ now }) });
