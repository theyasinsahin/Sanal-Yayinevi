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
