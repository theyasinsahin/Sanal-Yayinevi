import * as blocks from '../../services/userBlockService.js';
import { GraphQLError } from 'graphql';

function authenticated(user) {
  if (!user) throw new GraphQLError('Giriş yapmalısınız.', { extensions: { code: 'UNAUTHENTICATED' } });
  return user._id;
}

export default {
  Query: {
    getBlockedUsers: (_, args, { user }) => blocks.getBlockedUsers(authenticated(user), args),
    searchFollowedPeople: (_, args, { user }) => blocks.searchFollowedPeople(authenticated(user), args),
  },
  Mutation: {
    blockUser: (_, { userId }, { user }) => blocks.blockUser(authenticated(user), userId),
    unblockUser: (_, { userId }, { user }) => blocks.unblockUser(authenticated(user), userId),
  },
  User: {
    blockedByMe: (profile, _, { user }) => user ? blocks.hasBlocked(user._id, profile._id ?? profile.id) : false,
  },
};
