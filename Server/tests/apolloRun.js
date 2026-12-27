import { ApolloServer } from '@apollo/server';
import schema from '../src/graphql/schema.js';

const server = new ApolloServer({ schema, includeStacktraceInErrorResponses: false });
/** Like graphql(), but through Apollo as in production: it also awaits what a resolver returns, so a bare Mongoose query fails here too. */
export async function apolloRun({ source, variableValues, contextValue }) {
  const { body } = await server.executeOperation({ query: source, variables: variableValues }, { contextValue });
  return body.singleResult;
}
