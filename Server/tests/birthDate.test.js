import { jest } from '@jest/globals';
import { OAuth2Client } from 'google-auth-library';
import { graphql } from 'graphql';
import jwt from 'jsonwebtoken';

const sendMail = jest.fn();
jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail }, contactRecipient: () => 'x@example.test' }));
const { default: schema } = await import('../src/graphql/schema.js');
const { connect, clearDatabase, closeDatabase } = await import('./db.js');
const { member } = await import('./subscriptionFixtures.js');
const { default: User } = await import('../src/models/user.js');
const { default: Verification } = await import('../src/models/verification.js');
const { default: Book } = await import('../src/models/book.js');
const users = await import('../src/services/userService.js');
const { ageOf, birthDateNeeded, isAdult, parseBirthDate, requireAdult } = await import('../src/services/birthDateService.js');
const { backfillBirthDates } = await import('../src/scripts/backfillBirthDates.js');
const { fieldsFor, resources } = await import('../src/services/adminResources.js');
const { verifyAccessToken } = await import('../src/utils/auth.js');

const env = { JWT_SECRET: process.env.JWT_SECRET, GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID };
beforeAll(async () => { Object.assign(process.env, { JWT_SECRET: 'birth-date-test-secret', GOOGLE_CLIENT_ID: 'synthetic-google-client' }); await connect(); await User.init(); });
afterAll(async () => { for (const [key, value] of Object.entries(env)) if (value === undefined) delete process.env[key]; else process.env[key] = value; await closeDatabase(); });
beforeEach(() => { sendMail.mockReset().mockResolvedValue({ accepted: ['x'] }); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { jest.restoreAllMocks(); await clearDatabase(); });
const run = (source, user, variableValues) => graphql({ schema, source, variableValues, contextValue: { user, User, Book } });
const now = new Date('2027-01-15T10:00:00Z');

describe('the date itself', () => {
  test('age is counted on the calendar in Türkiye', () => {
    expect(ageOf('2009-01-15', now)).toBe(18);
    expect(ageOf('2009-01-16', now)).toBe(17);
    // 21:30 UTC is already the next day in Istanbul.
    expect(ageOf('2009-01-16', new Date('2027-01-15T21:30:00Z'))).toBe(18);
    expect(ageOf('2008-02-29', new Date('2026-02-28T10:00:00Z'))).toBe(17);
    expect(ageOf('2008-02-29', new Date('2026-03-01T10:00:00Z'))).toBe(18);
  });

  test.each([undefined, null, '', '15.05.1990', '1990-5-2', '1990-02-30', '2027-01-16', '1890-01-01', '1990-05-20T00:00:00Z', '2014-01-16', '2026-12-01'])('%p is refused', value => {
    expect(() => parseBirthDate(value, now)).toThrow();
  });

  test('thirteen is the youngest age, unknown is never adult', () => {
    expect(parseBirthDate('2014-01-15', now)).toBe('2014-01-15');
    expect(isAdult({}, now)).toBe(false);
    expect(isAdult({ birthDate: '2009-01-15' }, now)).toBe(true);
    expect(() => requireAdult({ birthDate: '2000-01-01', birthDateSource: 'DEFAULT' }, undefined, now)).toThrow('doğum tarihini gir');
    expect(() => requireAdult({ birthDate: '2010-01-01', birthDateSource: 'USER' }, undefined, now)).toThrow('18 yaş');
    expect(requireAdult({ birthDate: '2000-01-01', birthDateSource: 'USER' }, undefined, now)).toBeUndefined();
  });
});

describe('sign-up', () => {
  const input = { username: 'yeni', fullName: 'Yeni Üye', email: 'yeni@example.test', password: 'Synthetic!1234', code: '123456' };
  const register = `mutation($username:String!,$fullName:String!,$email:String!,$password:String!,$code:String!,$birthDate:String!){registerAndLogin(username:$username,fullName:$fullName,email:$email,password:$password,code:$code,birthDate:$birthDate){code message}}`;
  beforeEach(() => Verification.create({ email: input.email, code: input.code }));

  test('the schema refuses a sign-up without a birth date', async () => {
    expect((await run(register, null, input)).errors[0].message).toContain('$birthDate');
    expect(await User.countDocuments()).toBe(0);
  });

  test('an impossible or too recent date is refused with its reason and does not use up the code', async () => {
    const child = `${new Date().getUTCFullYear() - 10}-01-01`;
    expect((await run(register, null, { ...input, birthDate: child })).data.registerAndLogin).toMatchObject({ code: 400, message: expect.stringContaining('en az 13') });
    expect((await run(register, null, { ...input, birthDate: '1990-02-30' })).data.registerAndLogin.message).toContain('Geçerli bir doğum tarihi');
    expect((await run(register, null, { ...input, birthDate: '1990-05-20' })).data.registerAndLogin.code).toBe(200);
    expect(await User.findOne()).toMatchObject({ birthDate: '1990-05-20', birthDateSource: 'USER' });
  });
});

describe('Google', () => {
  const answer = (extra = {}) => jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({ getPayload: () => ({ sub: 'g-1', email: 'can@gmail.com', name: 'Can Demir', email_verified: true, nonce: 'a'.repeat(64), ...extra }) });
  const begin = () => run('mutation{googleAuth(token:"x"){token registrationToken fullName user{id}}}');
  const complete = (registrationToken, birthDate) => run('mutation($t:String!,$b:String!){completeGoogleRegistration(registrationToken:$t,birthDate:$b){token user{id birthDate}}}', null, { t: registrationToken, b: birthDate });

  test('no account exists until the birth date is given', async () => {
    answer(); const { data } = await begin();
    expect(data.googleAuth).toMatchObject({ token: null, user: null, fullName: 'Can Demir' });
    expect(await User.countDocuments()).toBe(0);
    const token = data.googleAuth.registrationToken;
    expect((await complete(token, '2026-01-01')).errors[0].message).toContain('en az 13');
    expect(await User.countDocuments()).toBe(0);
    const done = await complete(token, '1990-05-20');
    expect(done.errors).toBeUndefined();
    const user = await User.findOne();
    expect(user).toMatchObject({ email: 'can@gmail.com', googleSubject: 'g-1', birthDate: '1990-05-20', birthDateSource: 'USER', isVerified: true });
    expect(verifyAccessToken(done.data.completeGoogleRegistration.token).userId).toBe(user.id);
    expect((await begin()).data.googleAuth).toMatchObject({ registrationToken: null, user: { id: user.id } });
  });

  test('the registration token is no session, works for fifteen minutes and never signs in to an existing account', async () => {
    answer(); const token = (await begin()).data.googleAuth.registrationToken;
    expect(() => verifyAccessToken(token)).toThrow();
    const claims = jwt.decode(token); expect(claims.exp - claims.iat).toBe(900);
    const session = jwt.sign({ sub: 'g-1', email: 'can@gmail.com', fullName: 'Can', picture: '' }, process.env.JWT_SECRET, { expiresIn: '15m' });
    for (const bad of [session, `${token}x`, '']) expect((await complete(bad, '1990-05-20')).errors[0].extensions.code).toBe('REGISTRATION_EXPIRED');
    jest.spyOn(Date, 'now').mockReturnValue(claims.exp * 1000 + 1000);
    expect((await complete(token, '1990-05-20')).errors[0].extensions.code).toBe('REGISTRATION_EXPIRED');
    Date.now.mockRestore();
    const both = await Promise.all([complete(token, '1990-05-20'), complete(token, '1991-05-20')]);
    expect(both.filter(result => !result.errors)).toHaveLength(1);
    expect(both.find(result => result.errors).errors[0].extensions.code).toBe('CONFLICT');
    expect(await User.countDocuments({ googleSubject: 'g-1' })).toBe(1);
  });
});

test('old accounts get 1 January 2000 once, marked DEFAULT; given dates and deleted accounts are left alone', async () => {
  const [old, given, deleted] = [await member(), await member({ birthDate: '1985-03-02', birthDateSource: 'USER' }), await member({ isDeleted: true })];
  const before = (await User.findById(old._id)).updatedAt;
  expect(await backfillBirthDates()).toEqual({ mode: 'dry-run', accounts: 2, missing: 1, updated: 0 });
  expect((await User.findById(old._id)).birthDate).toBeUndefined();
  expect((await backfillBirthDates({ apply: true })).updated).toBe(1);
  expect((await backfillBirthDates({ apply: true })).updated).toBe(0);
  const filled = await User.findById(old._id);
  expect(filled).toMatchObject({ birthDate: '2000-01-01', birthDateSource: 'DEFAULT', updatedAt: before });
  expect(birthDateNeeded(filled)).toBe(true);
  expect(await User.findById(given._id)).toMatchObject({ birthDate: '1985-03-02', birthDateSource: 'USER' });
  expect((await User.findById(deleted._id)).birthDate).toBeUndefined();
});

test('a member gives the date once and can correct it once', async () => {
  const user = await member({ birthDate: '2000-01-01', birthDateSource: 'DEFAULT' });
  const save = async birthDate => run('mutation($b:String!){updateBirthDate(birthDate:$b){birthDate birthDateNeeded canCorrectBirthDate}}', await User.findById(user._id), { b: birthDate });
  expect((await save('1990-05-20')).data.updateBirthDate).toEqual({ birthDate: '1990-05-20', birthDateNeeded: false, canCorrectBirthDate: true });
  expect((await save('1990-05-20')).data.updateBirthDate.canCorrectBirthDate).toBe(true);
  expect((await save('1991-05-20')).data.updateBirthDate).toEqual({ birthDate: '1991-05-20', birthDateNeeded: false, canCorrectBirthDate: false });
  expect((await save('1992-05-20')).errors[0].message).toContain('destek');
  expect((await User.findById(user._id)).birthDate).toBe('1991-05-20');
});

describe('nobody else sees it', () => {
  test('other members, guests and administrators get null in every place a user appears', async () => {
    const owner = await member({ birthDate: '1990-05-20', birthDateSource: 'USER' });
    await Book.create({ title: 'Kitap', authorId: owner._id, status: 'WRITING' });
    const fields = 'birthDate birthDateNeeded canCorrectBirthDate';
    const source = `query($id:ID!){getUserById(id:$id){${fields} usersBooks{author{${fields}}}} getAllUsers{${fields}}}`;
    for (const viewer of [null, await member(), await member({ role: 'ADMIN' }), await member({ role: 'PUBLISHER' })]) {
      const result = await run(source, viewer, { id: owner.id });
      expect(result.errors).toBeUndefined();
      expect(JSON.stringify(result.data)).not.toContain('1990-05-20');
      expect(result.data.getUserById).toMatchObject({ birthDate: null, birthDateNeeded: null, canCorrectBirthDate: null });
    }
    expect((await run('{me{birthDate}}', owner)).data.me.birthDate).toBe('1990-05-20');
  });

  test('no other type in the schema carries it', () => {
    const holders = Object.values(schema.getTypeMap()).filter(type => !type.name.startsWith('__') && type.name !== 'Mutation' && type.getFields && Object.keys(type.getFields()).some(name => /birth|isAdult|\bage\b/i.test(name))).map(type => type.name);
    expect(holders).toEqual(['User']);
  });

  test('the admin data screens treat it as a secret', () => {
    const fields = fieldsFor(resources.get('User')).filter(field => field.name.startsWith('birthDate'));
    expect(fields.length).toBe(3);
    expect(fields.every(field => field.sensitive && !field.editable)).toBe(true);
  });

  test('it is erased with the account', async () => {
    const owner = await member({ birthDate: '1990-05-20', birthDateSource: 'USER' });
    await users.deleteAccountCompletely(owner.id);
    expect(await User.findById(owner._id).lean()).not.toHaveProperty('birthDate');
  });
});
