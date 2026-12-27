import * as access from '../../services/sessionAccessService.js';

export default {
  Query: { closedSessionHosts: (_, __, context) => access.closedSessionHosts(context) },
  Mutation: { setSessionHostClosed: (_, args, context) => access.setSessionHostClosed(context, args) },
};
