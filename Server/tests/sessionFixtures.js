import { apolloRun } from './apolloRun.js';
import User from '../src/models/user.js';
import { member } from './subscriptionFixtures.js';

export const run = async (source, user, variableValues) => {
  const { data, errors } = await apolloRun({ source, variableValues, contextValue: { user: user && await User.findById(user.id), User } });
  return { data, error: errors?.[0], code: errors?.[0].extensions.code };
};
export const approved = extra => member({ sessionCreationAccess: { status: 'APPROVED' }, ...extra });
export const openRoom = (user, input = {}) => run('mutation($input: CreateSessionInput!) { createSession(input: $input) { id type } }', user, { input: { title: 'Okuma odası', type: 'OPEN', ...input } });
/** A room id, for tests that only need one. */
export const roomOf = async (user, input) => { const result = await openRoom(user, input); if (result.error) throw new Error(result.error.message); return result.data.createSession.id; };
export const write = (user, sessionId, content = 'Merhaba') => run('mutation($sessionId: ID!, $content: String!) { addSessionEntry(sessionId: $sessionId, content: $content) { id } }', user, { sessionId, content });
