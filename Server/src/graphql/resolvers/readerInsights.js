import { bookReaderInsights } from '../../services/readerInsightsService.js';

export default { Query: { bookReaderInsights: (_, args, context) => bookReaderInsights(context, args) } };
