import { graphql } from 'graphql';
import schema from '../src/graphql/schema.js';
import { connect, clearDatabase, closeDatabase } from './db.js';
import { member, subscription } from './subscriptionFixtures.js';
import AiJob from '../src/models/aiJob.js';
import Book from '../src/models/book.js';
import ClassificationTerm from '../src/models/classificationTerm.js';
import Genre from '../src/models/genre.js';
import PersonalRecommendation from '../src/models/personalRecommendation.js';
import ReadingDay from '../src/models/readingDay.js';
import User from '../src/models/user.js';
import UserBlock from '../src/models/userBlock.js';
import { fakeCalls, setFakeResponse } from '../src/services/ai/providers/fake.js';
import { runDueAiJobs } from '../src/services/ai/jobs.js';
import { personalRecommendations } from '../src/services/personalRecommendationService.js';

let reader, author, books, read;
const flags = ['AI_RECOMMENDATIONS_ENABLED', 'SUBSCRIPTIONS_ENABLED'];
beforeAll(async () => { await connect(); await PersonalRecommendation.init(); }, 60000);
afterAll(closeDatabase);
afterEach(async () => { for (const name of [...flags, 'AI_MONTHLY_BUDGET_USD']) delete process.env[name]; await clearDatabase(); });
beforeEach(async () => {
  for (const flag of flags) process.env[flag] = 'true';
  [reader, author] = [await member({ username: 'gizliokur', fullName: 'Gizli Okur', birthDate: '1990-05-20', birthDateSource: 'USER', personalRecommendations: true }), await member({ fullName: 'Selin Yazar' })];
  await subscription(reader, 'READER');
  const [roman, siir] = await Genre.create([{ name: 'Roman', slug: 'roman' }, { name: 'Şiir', slug: 'siir' }]), tag = await ClassificationTerm.create({ kind: 'TAG', slug: 'deniz', name: 'Deniz' });
  const make = (title, genre) => Book.create({ title, authorId: author._id, status: 'WRITING', digitalStatus: 'PUBLISHED', genreIds: [genre._id], tagIds: [tag._id] });
  books = [await make('Birinci', roman), await make('İkinci', siir), await make('Üçüncü', roman)]; read = await make('Okunmuş', siir);
  await ReadingDay.create({ userId: reader._id, bookId: read._id, day: new Date(Date.now() - 86400000), seconds: 600 });
  setFakeResponse(() => ({ books: [{ no: 2, reason: 'Şiir okumayı seviyorsun.' }, { no: 99, reason: 'Uydurma.' }, { no: 2, reason: 'Yine.' }, { no: 1, reason: 'Deniz etiketli.' }] }));
});
const ask = (user = reader, limit = 10) => personalRecommendations({ user }, { limit });
const fresh = () => User.findById(reader._id);
const titles = result => result.items.map(item => item.book.title);

test('the simple list bridges the time until the personal one is ready, and one job serves the week', async () => {
  const first = await ask(); await ask();
  expect(first.state).toBe('PREPARING');
  expect(first.items.length).toBeGreaterThan(0);
  expect(first.items.every(item => item.reason === '' && item.kind)).toBe(true);
  expect(await AiJob.countDocuments()).toBe(1);
  await runDueAiJobs();
  const ready = await ask();
  expect(ready.state).toBe('PERSONAL');
  // The unknown and the repeated number are dropped.
  expect(ready.items.map(item => item.reason)).toEqual(['Şiir okumayı seviyorsun.', 'Deniz etiketli.']);
  await ask(); await runDueAiJobs();
  expect(fakeCalls).toHaveLength(1);
});

test('the model gets numbers, genres and tags, and nothing that names anybody or any book', async () => {
  await ask(); await runDueAiJobs();
  const sent = `${fakeCalls[0].system}${fakeCalls[0].content}`;
  for (const secret of [reader.id, reader.email, 'gizliokur', 'Gizli Okur', '1990', author.id, 'Selin', ...books.flatMap(book => [book.id, book.title]), read.id, 'Okunmuş']) expect(sent).not.toContain(secret);
  expect(fakeCalls[0].content).toContain('"share":100');
  expect(fakeCalls[0].content).toContain('Deniz');
});

test('a book that was closed since is not shown', async () => {
  await ask(); await runDueAiJobs();
  const stored = (await PersonalRecommendation.findOne().lean()).items.map(item => String(item.bookId));
  await Book.updateOne({ _id: stored[0] }, { digitalStatus: 'DRAFT', status: 'DRAFT' });
  expect((await ask()).items.map(item => String(item.book._id))).toEqual([stored[1]]);
  await UserBlock.create({ blockerId: author._id, blockedId: reader._id });
  const blocked = await ask();
  expect(blocked).toMatchObject({ state: 'UNAVAILABLE', items: [] });
});

describe('falls back to the simple list', () => {
  const simple = async state => {
    const result = await ask(await fresh()); await runDueAiJobs();
    expect(result.state).toBe(state);
    expect(result.items.length).toBeGreaterThan(0);
    expect(fakeCalls).toHaveLength(0);
  };
  test('while the flag is off', async () => { delete process.env.AI_RECOMMENDATIONS_ENABLED; await simple('CLOSED'); expect(await AiJob.countDocuments()).toBe(0); });
  test('while the member has it off', async () => { await User.updateOne({ _id: reader._id }, { personalRecommendations: false }); await simple('SWITCHED_OFF'); });
  test('under 18, whatever the switch says', async () => { await User.updateOne({ _id: reader._id }, { birthDate: `${new Date().getFullYear() - 15}-01-01` }); await simple('UNDER_AGE'); });
  test('while the birth date was never given', async () => { await User.updateOne({ _id: reader._id }, { birthDateSource: 'DEFAULT' }); await simple('SWITCHED_OFF'); });
  test('when the budget is used up', async () => { process.env.AI_MONTHLY_BUDGET_USD = '0.000001'; await simple('PREPARING'); expect(await ask()).toMatchObject({ state: 'UNAVAILABLE' }); });
});

describe('the switch', () => {
  const set = (enabled, user) => graphql({ schema, source: `mutation { setPersonalRecommendations(enabled: ${enabled}) { personalRecommendations } }`, contextValue: { user } });
  test('needs the package and a real, adult birth date; off erases', async () => {
    expect((await set(true, author)).errors[0].extensions.code).toBe('ENTITLEMENT_REQUIRED');
    await subscription(author, 'READER');
    expect((await set(true, author)).errors[0].extensions.code).toBe('BIRTH_DATE_REQUIRED');
    await User.updateOne({ _id: author._id }, { birthDate: `${new Date().getFullYear() - 15}-01-01`, birthDateSource: 'USER' });
    expect((await set(true, author)).errors[0].extensions.code).toBe('ADULT_REQUIRED');
    await ask(); await runDueAiJobs();
    expect((await set(false, reader)).data.setPersonalRecommendations.personalRecommendations).toBe(false);
    expect([await PersonalRecommendation.countDocuments(), await AiJob.countDocuments()]).toEqual([0, 0]);
    expect((await set(true, reader)).data.setPersonalRecommendations.personalRecommendations).toBe(true);
  });
  test('switched off while the job waits, nothing is asked', async () => {
    await ask(); await User.updateOne({ _id: reader._id }, { personalRecommendations: false }); await runDueAiJobs();
    expect(fakeCalls).toHaveLength(0);
    expect(await PersonalRecommendation.countDocuments()).toBe(0);
  });
});
test('without the package it refuses', async () => { await expect(ask(author)).rejects.toMatchObject({ extensions: { code: 'ENTITLEMENT_REQUIRED', entitlement: 'READER_AI_RECOMMENDATIONS' } }); });
test('titles of the simple list are open books of others', async () => { expect(titles(await ask()).sort()).toEqual(expect.arrayContaining(['Birinci'])); });
