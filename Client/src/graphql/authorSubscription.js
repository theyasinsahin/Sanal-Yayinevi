import { gql } from '@apollo/client';

const SUBSCRIPTION_FIELDS = gql`
  fragment AuthorSubscriptionFields on AuthorSubscription {
    id authorId newBook newChapter campaign publicRoom chapterBookIds
  }
`;

// The bell of one author, with the author's published books for the "selected books" choice.
export const MY_AUTHOR_SUBSCRIPTION = gql`
  ${SUBSCRIPTION_FIELDS}
  query MyAuthorSubscription($authorId: ID!) {
    myAuthorSubscription(authorId: $authorId) { ...AuthorSubscriptionFields books { id title } }
  }
`;

export const MY_AUTHOR_SUBSCRIPTIONS = gql`
  ${SUBSCRIPTION_FIELDS}
  query MyAuthorSubscriptions {
    myAuthorSubscriptions { ...AuthorSubscriptionFields author { id username fullName profilePicture } books { id title } }
  }
`;

export const SUBSCRIBE_TO_AUTHOR = gql`
  ${SUBSCRIPTION_FIELDS}
  mutation SubscribeToAuthor($authorId: ID!) { subscribeToAuthor(authorId: $authorId) { ...AuthorSubscriptionFields } }
`;

export const UPDATE_AUTHOR_SUBSCRIPTION = gql`
  ${SUBSCRIPTION_FIELDS}
  mutation UpdateAuthorSubscription($authorId: ID!, $input: AuthorSubscriptionInput!) {
    updateAuthorSubscription(authorId: $authorId, input: $input) { ...AuthorSubscriptionFields }
  }
`;

export const UNSUBSCRIBE_FROM_AUTHOR = gql`
  mutation UnsubscribeFromAuthor($authorId: ID!) { unsubscribeFromAuthor(authorId: $authorId) }
`;
