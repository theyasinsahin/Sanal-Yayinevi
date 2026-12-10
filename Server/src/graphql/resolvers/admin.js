import { GraphQLError } from 'graphql';
import * as admin from '../../services/adminService.js';
import { requireAdmin } from '../../utils/adminAccess.js';
import { networkDiagnostics } from '../../security/httpSecurity.js';

export default {
  Query: {
    getAdminResources: (_, __, context) => admin.getAdminResources(context),
    getAdminOverview: (_, __, context) => admin.getAdminOverview(context),
    getAdminRecords: (_, args, context) => admin.getAdminRecords(context, args),
    getAdminRecord: (_, args, context) => admin.getAdminRecord(context, args),
    getAdminNetworkDiagnostics: async (_, __, context) => {
      await requireAdmin(context);
      if (!context.req) throw new GraphQLError('Ağ teşhisi yalnız HTTP isteğiyle çalışır.', { extensions: { code: 'BAD_USER_INPUT' } });
      return networkDiagnostics(context.req);
    },
  },
  Mutation: { saveAdminRecord: (_, args, context) => admin.saveAdminRecord(context, args) },
};
