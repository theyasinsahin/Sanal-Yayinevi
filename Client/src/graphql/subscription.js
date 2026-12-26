import { gql } from '@apollo/client';

const GRANT_FIELDS = gql`
  fragment ComplimentaryGrantFields on ComplimentaryGrant {
    id plan startsAt endsAt reason revokedAt status
    user { id username fullName }
    grantedBy { id username }
  }
`;

export const COMPLIMENTARY_GRANTS = gql`
  ${GRANT_FIELDS}
  query ComplimentaryGrants($page: Int!) {
    complimentaryGrants(page: $page) {
      items { ...ComplimentaryGrantFields }
      total page totalPages
    }
  }
`;

export const GRANT_COMPLIMENTARY = gql`
  ${GRANT_FIELDS}
  mutation GrantComplimentary($username: String!, $plan: PackageCode!, $days: Int!, $reason: String!) {
    grantComplimentary(username: $username, plan: $plan, days: $days, reason: $reason) { ...ComplimentaryGrantFields }
  }
`;

export const REVOKE_COMPLIMENTARY = gql`
  ${GRANT_FIELDS}
  mutation RevokeComplimentary($id: ID!, $reason: String!) {
    revokeComplimentary(id: $id, reason: $reason) { ...ComplimentaryGrantFields }
  }
`;

export const SUBSCRIPTION_ISSUES = gql`
  query SubscriptionIssues {
    subscriptionIssues {
      total
      checkouts { id plan period amountMinor problem providerSubscription createdAt }
      cancellations { id plan providerSubscription error updatedAt }
    }
  }
`;

export const CLOSE_SUBSCRIPTION_ISSUE = gql`
  mutation CloseSubscriptionIssue($id: ID!, $reason: String!) { closeSubscriptionIssue(id: $id, reason: $reason) }
`;
