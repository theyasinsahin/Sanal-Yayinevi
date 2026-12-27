import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';
import Book from '../src/models/book.js';
import Session from '../src/models/session.js';
import Subscription from '../src/models/subscription.js';
import User from '../src/models/user.js';

let author, reader;
beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => {
  [author, reader] = [await member(), await member()];
  await Book.create({ title: 'Taslak', authorId: author._id, status: 'DRAFT' });
});
const run = async (source, user, variableValues) => graphql({ schema, source, variableValues, contextValue: { user: user && await User.findById(user.id), User } });
const open = (user = author, input = {}) => run('mutation($input: CreateSessionInput!) { createSession(input: $input) { id type purpose } }', user,
  { input: { title: 'Son taslağım', type: 'PRIVATE', purpose: 'BETA', accessCode: 'fener7', ...input } });
const code = result => result.errors?.[0].extensions.code;
const listed = async user => (await run('{ getSessions { id title } }', user)).data.getSessions.map(room => room.title);

test('the author package opens one private room, and it does not use the monthly room', () => onSale(async () => {
  expect(code(await open())).toBe('ENTITLEMENT_REQUIRED');
  await subscription(author, 'AUTHOR');
  const first = await open();
  expect(first.data.createSession).toMatchObject({ type: 'PRIVATE', purpose: 'BETA' });
  expect(code(await open())).toBe('CONFLICT');
  expect(await Session.countDocuments()).toBe(1);
  // It is no way around the host package for ordinary private rooms.
  for (const purpose of ['ROOM', null]) expect((await open(author, { purpose })).errors[0].extensions).toMatchObject({ entitlement: 'HOST_PRIVATE_ROOMS' });
  expect((await open(author, { purpose: 'ROOM', type: 'OPEN' })).errors).toBeUndefined();
  await run('mutation($id: ID!) { closeSession(sessionId: $id) }', author, { id: first.data.createSession.id });
  expect((await open()).errors).toBeUndefined();
}));

test('two requests at once open one room', () => onSale(async () => {
  await subscription(author, 'AUTHOR');
  const results = await Promise.all([open(), open(), open()]);
  expect(results.map(code).filter(Boolean)).toEqual(['CONFLICT', 'CONFLICT']);
  expect(await Session.countDocuments()).toBe(1);
}));

test('it must be private, have a code and belong to somebody who writes', () => onSale(async () => {
  await subscription(author, 'AUTHOR'); await subscription(reader, 'AUTHOR');
  expect(code(await open(author, { type: 'OPEN' }))).toBe('BAD_USER_INPUT');
  expect((await open(author, { accessCode: 'abc' })).errors[0].message).toContain('en az 4 karakterli');
  expect(code(await open(reader))).toBe('BAD_USER_INPUT');
}));

test('only its owner finds it in the list, and readers enter with the code', () => onSale(async () => {
  await subscription(author, 'AUTHOR');
  const { id } = (await open()).data.createSession;
  await Session.create({ title: 'Açık oda', type: 'OPEN', createdBy: author._id });
  expect(await listed(author)).toEqual(['Açık oda', 'Son taslağım']);
  expect(await listed(reader)).toEqual(['Açık oda']);
  expect(await listed(null)).toEqual(['Açık oda']);
  const write = accessCode => run('mutation($id: ID!, $code: String) { addSessionEntry(sessionId: $id, content: "İkinci bölüm çok iyi", accessCode: $code) { content } }', reader, { id, code: accessCode });
  expect((await write('yanlis')).errors).toBeDefined();
  expect((await write('fener7')).errors).toBeUndefined();
}));

test('the room goes on when the package ends', () => onSale(async () => {
  await subscription(author, 'AUTHOR');
  const { id } = (await open()).data.createSession;
  await Subscription.updateMany({}, { status: 'EXPIRED', open: false });
  expect(await listed(author)).toEqual(['Son taslağım']);
  expect((await run('mutation($id: ID!) { addSessionEntry(sessionId: $id, content: "Devam", accessCode: "fener7") { content } }', author, { id })).errors).toBeUndefined();
  await run('mutation($id: ID!) { closeSession(sessionId: $id) }', author, { id });
  expect(code(await open())).toBe('ENTITLEMENT_REQUIRED');
}));
