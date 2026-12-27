import * as access from '../../services/sessionAccessService.js';

export default {
  Query: {
    mySessionCreationAccess: (_, __, context) => access.getMySessionAccess(context),
    closedSessionHosts: (_, __, context) => access.closedSessionHosts(context),
    sessionAccessRequests: (_, args, context) => access.getSessionAccessRequests(context, args),
  },
  Mutation: {
    requestSessionCreationAccess: (_, { reason }, context) => access.requestSessionAccess(context, reason),
    setSessionHostClosed: (_, args, context) => access.setSessionHostClosed(context, args),
    reviewSessionCreationAccess: (_, args, context) => access.reviewSessionAccess(context, args),
  },
};
