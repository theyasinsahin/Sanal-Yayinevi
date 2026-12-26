import * as exports from '../../services/bookExportService.js';

export default {
  Query: { bookExports: (_, args, context) => exports.bookExports(context, args) },
  Mutation: {
    requestBookExport: async (_, args, context) => {
      const record = await exports.requestBookExport(context, args);
      // Not waited for: the client asks again. The scheduler finishes what a restart cuts off.
      if (record.state === 'QUEUED') exports.runQueuedExports().catch(error => console.error('Book exports unavailable:', error.name));
      return record;
    },
  },
  BookExport: { id: record => String(record._id), includeHidden: record => record.includeHidden === true },
};
