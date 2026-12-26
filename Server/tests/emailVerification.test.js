import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import { graphql } from 'graphql';

const sendMail = jest.fn();
jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail }, contactRecipient: () => 'x@example.test' }));
const { default: schema } = await import('../src/graphql/schema.js');
const { connect, clearDatabase, closeDatabase } = await import('./db.js');
const { member } = await import('./subscriptionFixtures.js');
const { default: User } = await import('../src/models/user.js');
const { default: Verification } = await import('../src/models/verification.js');
const users = await import('../src/services/userService.js');

const password = 'Synthetic!1234';
let user;
beforeAll(connect);
afterAll(closeDatabase);
beforeEach(async () => { sendMail.mockReset().mockResolvedValue({ accepted: ['x'] }); user = await member({ isVerified: true, password: await bcrypt.hash(password, 4) }); });
afterEach(clearDatabase);
const run = async source => graphql({ schema, source, contextValue: { user: await User.findById(user._id), User } });
const request = () => run('mutation{requestEmailCode{code message}}');
const confirm = code => run(`mutation{confirmEmailCode(code:"${code}"){isVerified email}}`);
const lastCode = () => sendMail.mock.calls.at(-1)[0].text.match(/\b\d{6}\b/)[0];

test('a changed address loses its mark and gets it back with the code sent to it', async () => {
  await users.changeEmail(user._id, { newEmail: 'degisen@example.test', currentPassword: password });
  expect((await User.findById(user._id)).isVerified).toBe(false);
  expect((await request()).data.requestEmailCode.code).toBe(200);
  expect(sendMail.mock.calls.at(-1)[0].to).toBe('degisen@example.test');
  const code = lastCode(), wrong = code === '000000' ? '111111' : '000000';
  expect((await confirm(wrong)).errors[0].message).toContain('Geçersiz');
  expect((await confirm(code)).data.confirmEmailCode).toEqual({ isVerified: true, email: 'degisen@example.test' });
  expect(await Verification.countDocuments()).toBe(0);
  expect((await request()).errors[0].message).toContain('zaten doğrulanmış');
});

test('a code for the earlier address does not verify the next one', async () => {
  await User.updateOne({ _id: user._id }, { email: 'ilk@example.test', isVerified: false });
  await request(); const code = lastCode();
  await User.updateOne({ _id: user._id }, { email: 'ikinci@example.test' });
  expect((await confirm(code)).errors).toHaveLength(1);
  expect((await User.findById(user._id)).isVerified).toBe(false);
});

test('a delivery failure is said plainly and guests are refused', async () => {
  await User.updateOne({ _id: user._id }, { isVerified: false });
  sendMail.mockRejectedValueOnce(new Error('gizli SMTP ayrıntısı'));
  expect((await request()).errors[0].message).toBe('E-posta şu anda gönderilemiyor. Lütfen biraz sonra tekrar deneyin.');
  const guest = await graphql({ schema, source: 'mutation{requestEmailCode{code}}', contextValue: { user: null, User } });
  expect(guest.errors[0].message).toContain('Giriş yapmalısınız');
});
