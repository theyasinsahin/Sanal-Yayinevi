import { GraphQLError } from 'graphql';
import * as highlights from '../../services/sharedHighlightService.js';

function authenticated(user) {
  if (!user) throw new GraphQLError('Giriş yapmalısınız.', { extensions: { code: 'UNAUTHENTICATED' } });
  return user._id;
}

export default {
  Query: {
    getSharedHighlights: (_, { chapterId }, { user }) => highlights.getSharedHighlights(chapterId, user),
    getMutedHighlightSenders: (_, __, { user }) => highlights.getMutedHighlightSenders(authenticated(user)),
  },
  Mutation: {
    createSharedHighlight: (_, args, { user }) => highlights.createSharedHighlight(authenticated(user), args),
    deleteSharedHighlight: (_, { id }, { user }) => highlights.deleteSharedHighlight(authenticated(user), id),
    hideSharedHighlight: (_, { id }, { user }) => highlights.hideSharedHighlight(authenticated(user), id),
    muteHighlightSender: (_, { userId }, { user }) => highlights.muteHighlightSender(authenticated(user), userId),
    unmuteHighlightSender: (_, { userId }, { user }) => highlights.unmuteHighlightSender(authenticated(user), userId),
  },
};
