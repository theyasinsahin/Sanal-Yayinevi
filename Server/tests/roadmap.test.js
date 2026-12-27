import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import AdminAudit from '../src/models/adminAudit.js';
import RoadmapItem from '../src/models/roadmapItem.js';
import RoadmapVote from '../src/models/roadmapVote.js';
import User from '../src/models/user.js';
import { eraseLinkedRecords } from '../src/services/userService.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, onSale, subscription } from './subscriptionFixtures.js';

const FIELDS = 'id title description status votes voted';
const run = async (user, source, variableValues) => {
  const { data, errors } = await graphql({ schema, source, variableValues, contextValue: { user: user && await User.findById(user._id), User } });
  return errors ? { code: errors[0].extensions.code, extensions: errors[0].extensions } : Object.values(data)[0];
};
const read = user => run(user, `{ roadmap { canVote items { ${FIELDS} } } }`);
const vote = (user, id, voted = true) => run(user, `mutation($id: ID!, $voted: Boolean!) { voteRoadmapItem(id: $id, voted: $voted) { ${FIELDS} } }`, { id: String(id), voted });
const save = (user, input, id) => run(user, `mutation($id: ID, $input: RoadmapItemInput!) { saveRoadmapItem(id: $id, input: $input) { ${FIELDS} } }`, { id, input });
const item = (title, status = 'PLANNED') => RoadmapItem.create({ title, status });
const yerli = async () => { const user = await member(); await subscription(user, 'BUNDLE'); return user; };

beforeAll(connect, 60000);
afterAll(closeDatabase);
afterEach(clearDatabase);

test('visitors read it, only Yerli members vote', () => onSale(async () => {
  const planned = await item('Sesli kitap'), reader = await member(), local = await yerli(); await subscription(reader, 'READER');
  expect(await read(null)).toEqual({ canVote: false, items: [{ id: planned.id, title: 'Sesli kitap', description: '', status: 'PLANNED', votes: 0, voted: false }] });
  expect((await vote(null, planned.id)).code).toBe('UNAUTHENTICATED');
  expect((await vote(reader, planned.id)).extensions).toMatchObject({ code: 'ENTITLEMENT_REQUIRED', entitlement: 'ROADMAP_VOTE', plans: ['BUNDLE'] });
  expect(await vote(local, planned.id)).toMatchObject({ votes: 1, voted: true });
  expect(await read(local)).toMatchObject({ canVote: true, items: [{ votes: 1, voted: true }] });
  expect((await read(reader)).items[0]).toMatchObject({ votes: 1, voted: false });
}));

test('one vote per member, also when it is sent many times at once', () => onSale(async () => {
  const planned = await item('Sesli kitap'), local = await yerli();
  await Promise.all(Array.from({ length: 5 }, () => vote(local, planned.id)));
  expect(await RoadmapVote.countDocuments()).toBe(1);
  expect(await vote(local, planned.id, false)).toMatchObject({ votes: 0, voted: false });
}));

test('a vote stays after the package and can still be taken back, but not given again', () => onSale(async () => {
  const planned = await item('Sesli kitap'), local = await member(), package_ = await subscription(local, 'BUNDLE');
  await vote(local, planned.id); await package_.updateOne({ status: 'EXPIRED', open: false });
  expect(await read(local)).toMatchObject({ canVote: false, items: [{ votes: 1, voted: true }] });
  expect(await vote(local, planned.id, false)).toMatchObject({ votes: 0 });
  expect((await vote(local, planned.id)).code).toBe('ENTITLEMENT_REQUIRED');
}));

test('only planned items take votes; archived ones are gone; the most wanted comes first', () => onSale(async () => {
  const [quiet, wanted, building, done, archived] = [await item('Az istenen'), await item('Çok istenen'), await item('Yapılan', 'BUILDING'), await item('Biten', 'DONE'), await item('Kalkan', 'ARCHIVED')];
  const local = await yerli();
  await vote(local, wanted.id);
  for (const entry of [building, done]) expect((await vote(local, entry.id)).code).toBe('CONFLICT');
  expect((await vote(local, archived.id)).code).toBe('NOT_FOUND');
  expect((await vote(local, 'x')).code).toBe('BAD_USER_INPUT');
  expect((await read(local)).items.map(entry => entry.title)).toEqual(['Çok istenen', 'Az istenen', 'Yapılan', 'Biten']);
  expect(quiet.id).toBeTruthy();
}));

test('before packages are on sale only members who may vote see it', async () => {
  await item('Sesli kitap');
  expect((await read(null)).code).toBe('FEATURE_DISABLED');
  expect((await read(await member())).code).toBe('FEATURE_DISABLED');
  expect((await read(await yerli())).items).toHaveLength(1);
});

test('administrators write it and every change is in the audit log', () => onSale(async () => {
  const admin = await member({ role: 'ADMIN' }), local = await yerli();
  const input = { title: ' Sesli kitap ', description: 'Yazarın sesinden bölümler.', status: 'PLANNED' };
  expect((await save(local, input)).code).toBe('FORBIDDEN');
  const created = await save(admin, input);
  expect(created).toMatchObject({ title: 'Sesli kitap', votes: 0 });
  await vote(local, created.id);
  expect(await save(admin, { ...input, status: 'ARCHIVED' }, created.id)).toMatchObject({ status: 'ARCHIVED', votes: 1 });
  expect((await read(local)).items).toEqual([]);
  expect(await run(admin, `{ adminRoadmap { ${FIELDS} } }`)).toHaveLength(1);
  expect((await run(local, `{ adminRoadmap { ${FIELDS} } }`)).code).toBe('FORBIDDEN');
  expect((await save(admin, { ...input, title: 'x' })).code).toBe('BAD_USER_INPUT');
  expect((await save(admin, input, admin.id)).code).toBe('NOT_FOUND');
  expect((await AdminAudit.find().sort({ createdAt: 1 })).map(row => row.action)).toEqual(['ROADMAP_CREATE', 'ROADMAP_UPDATE']);
}));

test('an administrator deletes an item with its votes; the others stay', () => onSale(async () => {
  const admin = await member({ role: 'ADMIN' }), local = await yerli(), [wrong, kept] = [await item('Yanlış madde'), await item('Sesli kitap')];
  await vote(local, wrong.id); await vote(local, kept.id);
  const remove = (user, id) => run(user, 'mutation($id: ID!) { deleteRoadmapItem(id: $id) }', { id });
  expect((await remove(local, wrong.id)).code).toBe('FORBIDDEN'); expect((await remove(null, wrong.id)).code).toBe('FORBIDDEN');
  expect((await remove(admin, 'x')).code).toBe('BAD_USER_INPUT'); expect(await RoadmapItem.countDocuments()).toBe(2);
  expect(await remove(admin, wrong.id)).toBe(true);
  expect((await RoadmapVote.find()).map(row => String(row.itemId))).toEqual([kept.id]);
  expect((await read(local)).items.map(entry => entry.title)).toEqual(['Sesli kitap']);
  expect((await remove(admin, wrong.id)).code).toBe('NOT_FOUND');
  expect((await AdminAudit.find()).map(row => [row.action, row.recordId, row.reason])).toEqual([['ROADMAP_DELETE', wrong.id, '“Yanlış madde” oylarıyla birlikte silindi.']]);
}));

test('votes go with the account', () => onSale(async () => {
  const planned = await item('Sesli kitap'), [leaving, staying] = [await yerli(), await yerli()];
  await vote(leaving, planned.id); await vote(staying, planned.id);
  await eraseLinkedRecords(leaving._id);
  expect((await read(null)).items[0].votes).toBe(1);
}));
