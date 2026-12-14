import User from '../../models/user.js';
import * as Subscriptions from '../../services/authorSubscriptionService.js';

export default {
  Query: {
    myAuthorSubscription: (_, { authorId }, { user }) => Subscriptions.getAuthorSubscription(user, authorId),
    myAuthorSubscriptions: (_, __, { user }) => Subscriptions.getMyAuthorSubscriptions(user),
  },
  Mutation: {
    subscribeToAuthor: (_, { authorId }, { user }) => Subscriptions.subscribeToAuthor(user, authorId),
    updateAuthorSubscription: (_, { authorId, input }, { user }) => Subscriptions.updateAuthorSubscription(user, authorId, input),
    unsubscribeFromAuthor: (_, { authorId }, { user }) => Subscriptions.unsubscribeFromAuthor(user, authorId),
  },
  AuthorSubscription: {
    author: async subscription => subscription.author || User.findById(subscription.authorId),
    books: subscription => Subscriptions.getSubscribableBooks(subscription.authorId),
  },
};
