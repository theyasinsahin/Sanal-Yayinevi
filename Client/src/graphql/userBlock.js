import { gql } from '@apollo/client';

export const BLOCK_USER = gql`
  mutation BlockUser($userId: ID!) { blockUser(userId: $userId) { code message } }
`;
export const UNBLOCK_USER = gql`
  mutation UnblockUser($userId: ID!) { unblockUser(userId: $userId) { code message } }
`;
export const GET_BLOCKED_USERS = gql`
  query GetBlockedUsers($limit: Int, $offset: Int) {
    getBlockedUsers(limit: $limit, offset: $offset) { total items { id username fullName profilePicture blockedAt } }
  }
`;
export const SEARCH_FOLLOWED_PEOPLE = gql`
  query SearchFollowedPeople($search: String, $limit: Int) {
    searchFollowedPeople(search: $search, limit: $limit) { id username fullName profilePicture }
  }
`;
