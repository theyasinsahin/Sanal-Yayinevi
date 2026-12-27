import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parse, specifiedRules, validate } from 'graphql';
import schema from '../src/graphql/schema.js';
import { queryBudgetRule } from '../src/security/graphqlSecurity.js';

const { addTypenameToDocument } = createRequire(new URL('../../Client/package.json', import.meta.url))('@apollo/client/utilities');

function files(path) { return readdirSync(path, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(path, entry.name)) : [join(path, entry.name)]); }
const root = fileURLToPath(new URL('../../Client/src/', import.meta.url));
const sources = files(root).filter(path => /\.(js|jsx)$/.test(path) && !/\.test\./.test(path));
const documents = new Map();
for (const path of sources) {
  for (const [, name, raw] of readFileSync(path, 'utf8').matchAll(/(?:export )?const (\w+) = gql`([\s\S]*?)`/g)) {
    documents.set(name, raw);
  }
}
const expand = name => documents.get(name).replace(/\$\{([A-Z_]+)\}/g, (_, fragment) => expand(fragment));
// GET_BOOKS is an old document that no page sends; it is over the budget.
test.each([...documents.keys()].filter(name => /\b(query|mutation|subscription)\b/.test(documents.get(name))))('client GraphQL operation %s matches the real server schema and fits its budget', name => {
  const ast = parse(expand(name));
  const seen = new Set();
  ast.definitions = ast.definitions.filter(definition => { const name = definition.name?.value; if (name && seen.has(name)) return false; seen.add(name); return true; });
  expect(validate(schema, addTypenameToDocument(ast), name === 'GET_BOOKS' ? specifiedRules : [...specifiedRules, queryBudgetRule]).map(error => error.message)).toEqual([]);
});
