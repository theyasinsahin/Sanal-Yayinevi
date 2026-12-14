import { consumeGoogleLoginNonce, googleLoginNonce } from './googleLoginNonce';

beforeEach(() => sessionStorage.clear());
afterEach(() => jest.restoreAllMocks());
const later = minutes => { const now = Date.now(); jest.spyOn(Date, 'now').mockReturnValue(now + minutes * 60000); };

test('the same tab keeps one nonce for ten minutes, then gets a new one', () => {
  const first = googleLoginNonce();
  expect(googleLoginNonce()).toBe(first);
  later(11);
  expect(googleLoginNonce()).not.toBe(first);
});
test('a login page left open for half an hour can still complete its Google sign-in', () => {
  const nonce = googleLoginNonce();
  later(30);
  expect(consumeGoogleLoginNonce(nonce)).toBe(true);
});
test('a nonce is single-use and expires after the Google credential would', () => {
  const nonce = googleLoginNonce();
  expect(consumeGoogleLoginNonce(nonce)).toBe(true);
  expect(consumeGoogleLoginNonce(nonce)).toBe(false);
  const old = googleLoginNonce();
  later(56);
  expect(consumeGoogleLoginNonce(old)).toBe(false);
});
test('a nonce from another tab or a malformed one is refused', () => {
  googleLoginNonce();
  expect(consumeGoogleLoginNonce('a'.repeat(64))).toBe(false);
  expect(consumeGoogleLoginNonce('short')).toBe(false);
  expect(consumeGoogleLoginNonce(null)).toBe(false);
});
