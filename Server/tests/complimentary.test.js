import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale } from './subscriptionFixtures.js';
import AdminAudit from '../src/models/adminAudit.js';
import ComplimentaryGrant from '../src/models/complimentaryGrant.js';
import { eraseLinkedRecords } from '../src/services/userService.js';
import * as entitlements from '../src/services/entitlementService.js';

let admin, user;
beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);
beforeEach(async () => { admin = await member({ role: 'ADMIN' }); user = await member(); });
const run = (source, variableValues, actor = admin) => graphql({ schema, source, variableValues, contextValue: { user: actor } });
const GIVE = 'mutation($u:String!,$p:PackageCode!,$d:Int!,$r:String!){ grantComplimentary(username:$u,plan:$p,days:$d,reason:$r){ id plan status reason endsAt user { username } grantedBy { username } } }';
const TAKE = 'mutation($id:ID!,$r:String!){ revokeComplimentary(id:$id,reason:$r){ id status revokedAt } }';
const give = (extra = {}, actor) => run(GIVE, { u: user.username, p: 'AUTHOR', d: 30, r: 'Beta yazarı', ...extra }, actor);

test('an administrator gives a package, it opens the rights, and taking it back closes them', () => onSale(async () => {
  const given = await give({ u: `@${user.username.toUpperCase()}` });
  expect(given.errors).toBeUndefined();
  const grant = given.data.grantComplimentary;
  expect(grant).toMatchObject({ plan: 'AUTHOR', status: 'ACTIVE', reason: 'Beta yazarı', user: { username: user.username }, grantedBy: { username: admin.username } });
  expect(Math.round((new Date(grant.endsAt) - Date.now()) / 86400000)).toBe(30);
  expect(await entitlements.has(user._id, 'AUTHOR_BETA_ROOM')).toBe(true);
  const mine = '{ myComplimentaryPackages { plan endsAt } }';
  expect((await run(mine, undefined, user)).data.myComplimentaryPackages).toEqual([{ plan: 'AUTHOR', endsAt: grant.endsAt }]);
  const taken = await run(TAKE, { id: grant.id, r: 'Beta dönemi bitti' });
  expect(taken.data.revokeComplimentary.status).toBe('REVOKED');
  expect(await entitlements.has(user._id, 'AUTHOR_BETA_ROOM')).toBe(false);
  expect((await run(mine, undefined, user)).data.myComplimentaryPackages).toEqual([]);
  expect((await run(TAKE, { id: grant.id, r: 'İkinci deneme' })).errors[0].extensions.code).toBe('CONFLICT');
  expect((await AdminAudit.find().sort({ _id: 1 }).lean()).map(entry => [entry.action, entry.reason, entry.recordId])).toEqual([
    ['COMPLIMENTARY_GRANT', 'Beta yazarı', grant.id], ['COMPLIMENTARY_REVOKE', 'Beta dönemi bitti', grant.id],
  ]);
}));

test.each([
  ['no reason', { r: '  ' }, 'BAD_USER_INPUT'], ['zero days', { d: 0 }, 'BAD_USER_INPUT'], ['too long', { d: 731 }, 'BAD_USER_INPUT'], ['an unknown name', { u: 'yok_boyle_biri' }, 'NOT_FOUND'],
])('refuses %s and leaves no record', async (_, input, code) => {
  expect((await give(input)).errors[0].extensions.code).toBe(code);
  expect(await ComplimentaryGrant.countDocuments()).toBe(0);
  expect(await AdminAudit.countDocuments()).toBe(0);
});

test('members can neither give, take back nor list packages', async () => {
  const id = (await give()).data.grantComplimentary.id;
  for (const result of [await give({}, user), await run(TAKE, { id, r: 'Kötü niyetli' }, user), await run('{ complimentaryGrants { total } }', {}, user)]) expect(result.errors[0].extensions.code).toBe('FORBIDDEN');
  const list = await run('{ complimentaryGrants(page:1) { total totalPages items { id status } } }');
  expect(list.data.complimentaryGrants).toEqual({ total: 1, totalPages: 1, items: [{ id, status: 'ACTIVE' }] });
});

test('deleting the account deletes the package but keeps the audit entry', async () => {
  await give(); await eraseLinkedRecords(user._id);
  expect(await ComplimentaryGrant.countDocuments()).toBe(0);
  expect(await AdminAudit.countDocuments()).toBe(1);
});
