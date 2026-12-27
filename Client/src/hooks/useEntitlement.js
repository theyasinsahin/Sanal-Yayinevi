import { gql, useQuery } from '@apollo/client';

export const MY_ENTITLEMENTS = gql`
  query MyEntitlements { me { id entitlements } }
`;

/** Whether to offer a feature. Unknown counts as yes: the server decides and names the package when it refuses. */
export default function useEntitlement(key) {
  const { data } = useQuery(MY_ENTITLEMENTS, { fetchPolicy: 'cache-and-network' });
  return data?.me?.entitlements?.includes(key) ?? true;
}
