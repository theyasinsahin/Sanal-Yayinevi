import { jest } from '@jest/globals';
import express from 'express';
import { once } from 'node:events';

const authenticate = jest.fn();
jest.unstable_mockModule('../src/services/userService.js', () => ({ authenticateWithGoogleCredential: authenticate }));
jest.unstable_mockModule('../src/security/rateLimit.js', () => ({ consumeRate: jest.fn() }));
const { default: googleRoutes, expireCsrfCookies } = await import('../src/routes/googleAuthRoutes.js');
let server, baseUrl;
const previousClientUrl = process.env.CLIENT_URL;
beforeAll(async () => {
  process.env.CLIENT_URL = 'https://client.example.test';
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  app.use('/auth/google', googleRoutes);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  if (previousClientUrl === undefined) delete process.env.CLIENT_URL;
  else process.env.CLIENT_URL = previousClientUrl;
});
beforeEach(() => authenticate.mockReset());
afterEach(() => jest.restoreAllMocks());
const post = (path, values = {}, csrf = 'synthetic-google-csrf-token') => fetch(`${baseUrl}${path}`, { method: 'POST', redirect: 'manual', headers: csrf ? { cookie: `g_csrf_token=${csrf}` } : {}, body: new URLSearchParams({ g_csrf_token: 'synthetic-google-csrf-token', ...values }) });

test('a missing Google credential returns to login without invoking authentication', async () => {
  const result = await post('/auth/google/callback');
  expect(result.status).toBe(302);
  expect(result.headers.get('location')).toBe('https://client.example.test/login?error=google_no_credential');
  expect(authenticate).not.toHaveBeenCalled();
});
test('a verified callback forwards only the allowed public session fields', async () => {
  authenticate.mockResolvedValue({ token: 'test-jwt', user: { _id: 'user', username: 'reader', fullName: 'Türkçe + İsim', email: 'reader@test.com', role: 'USER', profilePicture: '', password: 'secret-hash', passwordResetToken: 'private-reset-token' } });
  const result = await post('/auth/google/callback', { credential: 'verified-credential' });
  expect(result.status).toBe(302);
  expect(authenticate).toHaveBeenCalledWith('verified-credential', { requireNonce: true });
  const location = new URL(result.headers.get('location'));
  expect(location.pathname).toBe('/auth/callback');
  expect(location.search).toBe('');
  const params = new URLSearchParams(location.hash.slice(1));
  expect(params.get('token')).toBe('test-jwt');
  const user = JSON.parse(params.get('user'));
  expect(user).toMatchObject({ id: 'user', fullName: 'Türkçe + İsim', role: 'USER' });
  expect(user.password).toBeUndefined();
  expect(user.passwordResetToken).toBeUndefined();
});

test('somebody without an account is sent on to give a birth date, without a session', async () => {
  authenticate.mockResolvedValue({ token: null, user: null, registrationToken: 'kayit.belirteci', fullName: 'Türkçe + İsim', loginNonce: 'n1' });
  const location = new URL((await post('/auth/google/callback', { credential: 'verified-credential' })).headers.get('location'));
  expect(location.pathname).toBe('/auth/callback');
  expect(Object.fromEntries(new URLSearchParams(location.hash.slice(1)))).toEqual({ registration: 'kayit.belirteci', name: 'Türkçe + İsim', nonce: 'n1' });
});

test.each([undefined, '', 'wrong-csrf-token'])('Google callback clears stale CSRF cookies and returns to login (%s)', async csrf => {
  const result = await post('/auth/google/callback', { credential: 'attacker-credential' }, csrf || null);
  expect(result.status).toBe(302);
  expect(result.headers.get('location')).toBe('https://client.example.test/login?error=google_csrf_failed');
  expect(result.headers.get('set-cookie')).toContain('g_csrf_token=; Path=/');
  expect(authenticate).not.toHaveBeenCalled();
});
test('two g_csrf_token cookies are rejected and every cookie variant is expired', async () => {
  const result = await fetch(`${baseUrl}/auth/google/callback`, { method: 'POST', redirect: 'manual', headers: { cookie: 'g_csrf_token=synthetic-google-csrf-token; g_csrf_token=another-synthetic-csrf-token' }, body: new URLSearchParams({ g_csrf_token: 'synthetic-google-csrf-token', credential: 'attacker-credential' }) });
  expect(result.headers.get('location')).toBe('https://client.example.test/login?error=google_csrf_failed');
  expect(result.headers.get('set-cookie')).toContain('g_csrf_token=; Path=/');
  expect(authenticate).not.toHaveBeenCalled();
});
test.each([
  ['www.betik.example.com', [undefined, 'www.betik.example.com', 'betik.example.com', 'example.com']],
  ['localhost', [undefined]],
  ['127.0.0.1', [undefined]],
])('stale CSRF cookies are expired for %s and its parent domains only', (hostname, expected) => {
  const calls = [];
  expireCsrfCookies({ hostname }, { clearCookie: (name, options) => calls.push([name, options.path, options.domain]) });
  expect(calls.every(([name, path]) => name === 'g_csrf_token' && path === '/')).toBe(true);
  expect(calls.map(([, , domain]) => domain)).toEqual(expected);
});
test.each(['Google rejected', 'ACCOUNT_DELETED'])('Google authentication failure %s redirects safely', async message => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  authenticate.mockRejectedValue(new Error(message));
  const result = await post('/auth/google/callback', { credential: 'invalid' });
  expect(result.status).toBe(302);
  expect(result.headers.get('location')).toBe('https://client.example.test/login?error=google_auth_failed');
});
test.each([
  [Object.assign(new Error('deleted'), { googleCode: 'account_deleted' }), 'account_deleted'],
  [Object.assign(new Error('link'), { googleCode: 'google_use_password' }), 'google_use_password'],
  [Object.assign(new Error('rate'), { extensions: { code: 'RATE_LIMITED' } }), 'google_rate_limited'],
  [Object.assign(new Error('unknown'), { googleCode: 'something_internal' }), 'google_auth_failed'],
])('Google failure %# reaches the login page as a specific, whitelisted code', async (failure, code) => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  authenticate.mockRejectedValue(failure);
  const result = await post('/auth/google/callback', { credential: 'valid-credential' });
  expect(result.status).toBe(302);
  expect(result.headers.get('location')).toBe(`https://client.example.test/login?error=${code}`);
});