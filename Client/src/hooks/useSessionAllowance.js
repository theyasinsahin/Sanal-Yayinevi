import { useQuery } from '@apollo/client';
import { SESSION_ALLOWANCE } from '../graphql/sessionHost';

/** What the member can open now: the monthly right and the host package together. */
export default function useSessionAllowance(user) {
  const { data, error, refetch } = useQuery(SESSION_ALLOWANCE, { skip: !user, fetchPolicy: 'network-only' });
  return { allowance: user ? data?.sessionAllowance || null : null, error, refetch: () => refetch().catch(() => {}) };
}
