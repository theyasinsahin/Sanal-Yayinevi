import { jest } from '@jest/globals';

const sendMail = jest.fn();
jest.unstable_mockModule('../src/config/smtp.js', () => ({ default: { sendMail }, contactRecipient: () => 'x@example.test' }));
const { connect, clearDatabase, closeDatabase } = await import('./db.js');
const { DAY, member } = await import('./subscriptionFixtures.js');
const { default: StudentVerification } = await import('../src/models/studentVerification.js');
const { requestStudentCode, confirmStudentCode, studentStatus } = await import('../src/services/studentVerificationService.js');

const secret = process.env.JWT_SECRET;
const address = 'ayse@ogr.ornek.edu.tr';
let user;
beforeAll(async () => { process.env.JWT_SECRET = 'student-test-secret'; await connect(); });
afterAll(async () => { if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret; await closeDatabase(); });
beforeEach(async () => { sendMail.mockReset().mockResolvedValue({ accepted: ['x'] }); user = await member(); });
afterEach(clearDatabase);
const code = () => sendMail.mock.calls.at(-1)[0].text.match(/\b\d{6}\b/)[0];
const verify = async (who = user, email = address, options) => { await requestStudentCode({ user: who }, email, options); return confirmStudentCode({ user: who }, code(), options); };
const reason = promise => promise.then(() => null, error => error.message);

test('a school address is verified for a year and never stored in plain text', async () => {
  const now = new Date();
  expect(await studentStatus({ user })).toEqual({ verified: false, expiresAt: null });
  expect((await verify()).verified).toBe(true);
  expect(sendMail.mock.calls[0][0].to).toBe(address);
  expect(JSON.stringify(await StudentVerification.find().lean())).not.toContain('ayse');
  expect((await studentStatus({ user }, { now: new Date(now.getTime() + 364 * DAY) })).verified).toBe(true);
  expect((await studentStatus({ user }, { now: new Date(now.getTime() + 366 * DAY) })).verified).toBe(false);
});

test.each(['ayse@gmail.com', 'ayse@edu.tr.example.com', 'ayse@fakeedu.tr', 'ayse@ornek.edu', 'a b@ornek.edu.tr', '', null, 'x@ornek.edu.tr\nbcc:y@z.com'])('%p is not a school address', async value => {
  expect(await reason(requestStudentCode({ user }, value))).toContain('edu.tr');
  expect(sendMail).not.toHaveBeenCalled();
});

test('one address serves one account, whatever its spelling', async () => {
  await verify(); const other = await member();
  for (const spelling of [address, 'AYSE@ogr.ornek.edu.tr', 'ayse+iki@ogr.ornek.edu.tr']) expect(await reason(requestStudentCode({ user: other }, spelling))).toContain('başka bir hesapta');
  expect((await verify(user)).verified).toBe(true);
});

test('of two accounts that both hold a code for one address only the first is verified', async () => {
  const other = await member();
  await requestStudentCode({ user }, address); const first = code();
  await requestStudentCode({ user: other }, address); const second = code();
  expect((await confirmStudentCode({ user }, first)).verified).toBe(true);
  expect(await reason(confirmStudentCode({ user: other }, second))).toContain('başka bir hesapta');
});

test('an address whose year is over can be used by another account', async () => {
  const later = new Date(Date.now() + 400 * DAY);
  await verify(); const other = await member();
  expect((await verify(other, address, { now: later })).verified).toBe(true);
});

test('a code works once, for ten minutes and for five tries', async () => {
  await requestStudentCode({ user }, address); const right = code(), wrong = right === '000000' ? '111111' : '000000';
  expect(await reason(confirmStudentCode({ user }, right, { now: new Date(Date.now() + 11 * 60000) }))).toContain('süresi dolmuş');
  for (let attempt = 0; attempt < 5; attempt++) expect(await reason(confirmStudentCode({ user }, wrong))).toContain('geçersiz');
  expect(await reason(confirmStudentCode({ user }, right))).toContain('geçersiz');
  await verify();
  expect(await reason(confirmStudentCode({ user }, code()))).toContain('geçersiz');
});

test('a delivery failure is reported and an earlier verification survives a new request', async () => {
  sendMail.mockRejectedValueOnce(new Error('SMTP'));
  expect(await reason(requestStudentCode({ user }, address))).toContain('gönderilemiyor');
  await verify(); await requestStudentCode({ user }, 'baska@ornek.edu.tr');
  expect((await studentStatus({ user })).verified).toBe(true);
});
