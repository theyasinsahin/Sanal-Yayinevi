import { aiUsageSummary } from '../../services/ai/usageSummary.js';

export default { Query: { aiUsageSummary: (_, __, context) => aiUsageSummary(context) } };
