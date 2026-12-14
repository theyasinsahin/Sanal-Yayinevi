import { graphql } from 'graphql';
import { connect, clearDatabase, closeDatabase } from './db.js';
import schema from '../src/graphql/schema.js';
import models from '../src/models/index.js';
import User from '../src/models/user.js';
import UserBlock from '../src/models/userBlock.js';
import * as blocks from '../src/services/userBlockService.js';

let me, ana, bora, can, deniz;
beforeAll(async () => { await connect(); await UserBlock.init(); });
afterAll(closeDatabase);
beforeEach(async () => {
  const make = (username, fullName, extra = {}) => User.create({ username, fullName, email: `${username}@example.test`, password: 'hash', ...extra });
  [ana, bora, can, deniz] = await Promise.all([make('ana', 'Ana Yılmaz'), make('bora', 'Bora Demir'), make('can', 'Can Ay'), make('deniz', 'Deniz Kaya')]);
  me = await make('ben', 'Ben Okur', { following: [ana._id, bora._id, can._id] });
});
afterEach(clearDatabase);
const run = (source, variables, viewer = me) => graphql({ schema, source, variableValues: variables, contextValue: { ...models, user: viewer } });
const names = people => people.map(person => person.username);

describe('blocking', () => {
  test('blocking is saved once, can be undone and shows on the profile only for the blocker', async () => {
    const block = 'mutation($id: ID!) { blockUser(userId: $id) { code message } }';
    expect((await run(block, { id: String(ana._id) })).data.blockUser.code).toBe(200);
    expect((await run(block, { id: String(ana._id) })).errors).toBeUndefined();
    expect(await UserBlock.countDocuments()).toBe(1);
    const status = 'query($id: ID!) { getUserById(id: $id) { blockedByMe } }';
    expect((await run(status, { id: String(ana._id) })).data.getUserById.blockedByMe).toBe(true);
    expect((await run(status, { id: String(me._id) }, ana)).data.getUserById.blockedByMe).toBe(false);
    expect((await run(status, { id: String(ana._id) }, null)).data.getUserById.blockedByMe).toBe(false);
    await run('mutation($id: ID!) { unblockUser(userId: $id) { code } }', { id: String(ana._id) });
    expect(await UserBlock.countDocuments()).toBe(0);
  });

  test('you cannot block yourself, strangers to the system or with a bad id, and guests cannot block at all', async () => {
    const block = 'mutation($id: ID!) { blockUser(userId: $id) { code } }';
    expect((await run(block, { id: String(me._id) })).errors[0].message).toBe('Kendinizi engelleyemezsiniz.');
    expect((await run(block, { id: 'nope' })).errors[0].message).toBe('Geçerli bir kullanıcı seçin.');
    expect((await run(block, { id: String(new User()._id) })).errors[0].extensions.code).toBe('NOT_FOUND');
    await User.updateOne({ _id: deniz._id }, { isActive: false });
    expect((await run(block, { id: String(deniz._id) })).errors[0].extensions.code).toBe('NOT_FOUND');
    expect((await run(block, { id: String(ana._id) }, null)).errors[0].extensions.code).toBe('UNAUTHENTICATED');
  });

  test('the blocked list is newest first, paged, and keeps a deleted account so it can be unblocked', async () => {
    for (const person of [ana, bora, can]) { await blocks.blockUser(me._id, person._id); await new Promise(resolve => setTimeout(resolve, 5)); }
    await User.deleteOne({ _id: bora._id });
    const query = 'query($limit: Int, $offset: Int) { getBlockedUsers(limit: $limit, offset: $offset) { total items { id username fullName blockedAt } } }';
    const first = (await run(query, { limit: 2, offset: 0 })).data.getBlockedUsers;
    expect(first.total).toBe(3);
    expect(names(first.items)).toEqual(['can', 'silinmiş-hesap']);
    expect(names((await run(query, { limit: 2, offset: 2 })).data.getBlockedUsers.items)).toEqual(['ana']);
    expect((await run(query, { limit: 101, offset: 0 })).errors).toBeDefined();
    expect((await run(query, { limit: 5, offset: 0 }, ana)).data.getBlockedUsers.total).toBe(0);
  });

  test('the number of blocks is bounded', async () => {
    const strangers = await User.insertMany(Array.from({ length: 501 }, (_, index) => ({ username: `s${index}`, fullName: 'S', email: `s${index}@example.test`, password: 'hash' })));
    await UserBlock.insertMany(strangers.slice(0, 500).map(person => ({ blockerId: me._id, blockedId: person._id })));
    await expect(blocks.blockUser(me._id, strangers[500]._id)).rejects.toThrow('En fazla 500');
    await expect(blocks.blockUser(me._id, strangers[0]._id)).resolves.toMatchObject({ code: 200 });
  });
});

describe('the person picker', () => {
  const search = (variables = {}, viewer = me) => run('query($search: String, $limit: Int) { searchFollowedPeople(search: $search, limit: $limit) { id username fullName } }', variables, viewer);

  test('only people you follow are offered, never strangers', async () => {
    expect(names((await search()).data.searchFollowedPeople)).toEqual(['ana', 'bora', 'can']);
  });

  test('search matches the start of the username or a word of the full name', async () => {
    expect(names((await search({ search: 'bo' })).data.searchFollowedPeople)).toEqual(['bora']);
    expect(names((await search({ search: 'yıl' })).data.searchFollowedPeople)).toEqual(['ana']);
    expect(names((await search({ search: 'demir' })).data.searchFollowedPeople)).toEqual(['bora']);
    expect((await search({ search: 'deniz' })).data.searchFollowedPeople).toEqual([]);
    expect(names((await search({ search: '.*' })).data.searchFollowedPeople)).toEqual([]);
  });

  test('anyone blocked in either direction, and inactive accounts, disappear', async () => {
    await blocks.blockUser(me._id, ana._id);
    await blocks.blockUser(bora._id, me._id);
    await User.updateOne({ _id: can._id }, { isActive: false });
    expect((await search()).data.searchFollowedPeople).toEqual([]);
  });

  test('the result is bounded and guests are refused', async () => {
    expect((await search({ limit: 2 })).data.searchFollowedPeople).toHaveLength(2);
    expect((await search({ limit: 21 })).errors[0].message).toBe('Geçersiz sayı.');
    expect((await search({ search: 'x'.repeat(51) })).errors[0].message).toMatch(/50 karakter/);
    expect((await search({}, null)).errors[0].extensions.code).toBe('UNAUTHENTICATED');
  });
});

describe('validating a chosen list (for shared underlines and private comments)', () => {
  test('accepts followed people once each and returns object ids', async () => {
    const ids = await blocks.validatePickedPeople(me._id, [String(ana._id), String(ana._id), String(bora._id)]);
    expect(ids.map(String)).toEqual([String(ana._id), String(bora._id)]);
    expect(await blocks.validatePickedPeople(me._id, [])).toEqual([]);
  });

  test('refuses strangers, yourself, blocked people, missing accounts, bad ids and more than ten', async () => {
    const attempt = ids => blocks.validatePickedPeople(me._id, ids);
    await expect(attempt([String(deniz._id)])).rejects.toThrow('Yalnızca takip ettiğiniz');
    await expect(attempt([String(me._id)])).rejects.toThrow('Yalnızca takip ettiğiniz');
    await expect(attempt(['nope'])).rejects.toThrow('Geçerli bir kullanıcı seçin.');
    await expect(attempt('x')).rejects.toThrow('Kişi listesi geçersiz.');
    const many = Array.from({ length: 11 }, () => String(new User()._id));
    await expect(attempt(many)).rejects.toThrow('En fazla 10 kişi');
    await blocks.blockUser(bora._id, me._id);
    await expect(attempt([String(bora._id)])).rejects.toThrow('Yalnızca takip ettiğiniz');
    await blocks.blockUser(me._id, ana._id);
    await expect(attempt([String(ana._id)])).rejects.toThrow('Yalnızca takip ettiğiniz');
    await User.updateOne({ _id: can._id }, { isDeleted: true });
    await expect(attempt([String(can._id)])).rejects.toThrow('Yalnızca takip ettiğiniz');
  });

  test('block helpers answer in both directions', async () => {
    await blocks.blockUser(ana._id, me._id);
    expect(await blocks.isBlockedBetween(me._id, ana._id)).toBe(true);
    expect(await blocks.isBlockedBetween(ana._id, me._id)).toBe(true);
    expect(await blocks.isBlockedBetween(me._id, bora._id)).toBe(false);
    expect(await blocks.usersBlocking(me._id)).toEqual([String(ana._id)]);
    expect(await blocks.blockedByUser(me._id)).toEqual([]);
  });
});
