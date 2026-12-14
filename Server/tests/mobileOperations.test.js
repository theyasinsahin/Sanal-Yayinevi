import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Kind, NoUnusedFragmentsRule, parse, specifiedRules, validate } from 'graphql';
import schema from '../src/graphql/schema.js';
import { queryBudgetRule } from '../src/security/graphqlSecurity.js';

// Contract check for the Flutter app: every GraphQL operation written in the
// Dart sources must still be valid against the server schema and must stay
// within the server's query budget. A schema change that breaks the mobile app
// fails here instead of in the store build.
const libDirectory = fileURLToPath(new URL('../../Client/mobile/lib/', import.meta.url));

function dartFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? dartFiles(join(directory, entry.name)) : entry.name.endsWith('.dart') ? [join(directory, entry.name)] : []);
}

// Dart string literals: r'''…''', '''…''', r'…', '…' (documents use single quotes only).
const literal = /(r?)'''([\s\S]*?)'''|(r?)'((?:[^'\\\n]|\\.)*)'/g;
const constants = /^const (?:String )?(\w+) =\s*((?:r?'''[\s\S]*?'''|r?'(?:[^'\\\n]|\\.)*'|\s)+);/gm;

const strings = [];
const parts = new Map();
for (const file of dartFiles(libDirectory)) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(literal)) {
    strings.push({ file, source, index: match.index, raw: (match[1] ?? match[3]) === 'r', body: match[2] ?? match[4] });
  }
  for (const match of source.matchAll(constants)) {
    parts.set(match[1], [...match[2].matchAll(literal)].map(part => ({ raw: (part[1] ?? part[3]) === 'r', body: part[2] ?? part[4] })));
  }
}

const resolved = new Map();
function resolveConstant(name, seen = new Set()) {
  if (resolved.has(name)) return resolved.get(name);
  if (!parts.has(name) || seen.has(name)) return null;
  seen.add(name);
  const text = parts.get(name).map(part => resolveBody(part, seen)).join('');
  const value = text.includes('\u0000') ? null : text;
  resolved.set(name, value);
  return value;
}
function resolveBody({ raw, body }, seen = new Set()) {
  if (raw) return body;
  return body
    .replace(/\\\$/g, '\u0001')
    .replace(/\$\{([^}]*)\}|\$(\w+)/g, (_, expression, identifier) => {
      const name = identifier ?? (/^\w+$/.test(expression) ? expression : null);
      return (name ? resolveConstant(name, seen) : null) ?? '\u0000';
    })
    .replace(/\u0001/g, '$')
    .replace(/\\'/g, "'")
    .replace(/\\n/g, '\n');
}

const documents = new Map();
const dynamic = [];
for (const entry of strings) {
  const text = resolveBody(entry).trim();
  if (!/^(query|mutation|subscription)\b/.test(text) || !text.includes('{')) continue;
  const line = entry.source.slice(0, entry.index).split('\n').length;
  const where = `${entry.file.slice(libDirectory.length)}:${line}`;
  if (text.includes('\u0000')) { dynamic.push(where); continue; }
  if (!documents.has(text)) documents.set(text, where);
}

test('the Flutter sources contain GraphQL documents to check', () => {
  expect(readdirSync(libDirectory).length).toBeGreaterThan(0);
  expect(documents.size).toBeGreaterThan(100);
  // Documents assembled from other values at runtime cannot be checked statically.
  expect(dynamic.length).toBeLessThan(10);
});

test.each([...documents].map(([text, where]) => [where, text]))('mobile document %s is valid against the server schema and query budget', (_where, text) => {
  const document = parse(text);
  expect(document.definitions.some(definition => definition.kind === Kind.OPERATION_DEFINITION)).toBe(true);
  const rules = [...specifiedRules.filter(rule => rule !== NoUnusedFragmentsRule), queryBudgetRule];
  expect(validate(schema, document, rules).map(error => error.message)).toEqual([]);
});
