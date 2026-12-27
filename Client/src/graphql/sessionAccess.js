import { gql } from '@apollo/client';

const ACCESS_FIELDS = gql`
  fragment SessionHostAccessFields on SessionHostAccess { closedAt user { id username fullName } }
`;

export const CLOSED_HOSTS = gql`
  ${ACCESS_FIELDS}
  query ClosedSessionHosts { closedSessionHosts { ...SessionHostAccessFields } }
`;

export const SET_HOST_CLOSED = gql`
  ${ACCESS_FIELDS}
  mutation SetSessionHostClosed($username: String!, $closed: Boolean!, $reason: String!) {
    setSessionHostClosed(username: $username, closed: $closed, reason: $reason) { ...SessionHostAccessFields }
  }
`;
