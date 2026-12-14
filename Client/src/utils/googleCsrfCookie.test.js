import { clearGoogleCsrfCookies, csrfCookieCount, repairGoogleCsrfCookies } from './googleCsrfCookie';

// jsdom keeps one cookie jar per origin, so a recording stand-in shows exactly which deletions are attempted.
const fakeDocument = initial => {
  const writes = [];
  return { writes, get cookie() { return initial; }, set cookie(value) { writes.push(value); } };
};
const at = (hostname, pathname = '/login', search = '') => ({ hostname, pathname, search });

test('counts only g_csrf_token cookies', () => {
  expect(csrfCookieCount(fakeDocument('a=1; g_csrf_token=x; g_csrf_token=y; g_csrf_token_other=z'))).toBe(2);
  expect(csrfCookieCount(fakeDocument(''))).toBe(0);
});

test('expires every path and parent-domain variant but never a public suffix', () => {
  const doc = fakeDocument('g_csrf_token=a; g_csrf_token=b');
  clearGoogleCsrfCookies(doc, at('www.betik.example.com', '/auth/login'));
  expect(doc.writes.every(value => /Max-Age=0/.test(value) && /^g_csrf_token=;/.test(value))).toBe(true);
  const domains = new Set(doc.writes.map(value => (value.match(/Domain=([^;]+)/) || [])[1]));
  expect([...domains].sort()).toEqual([undefined, 'betik.example.com', 'example.com', 'www.betik.example.com'].sort());
  const paths = new Set(doc.writes.map(value => value.match(/Path=([^;]+)/)[1]));
  expect([...paths].sort()).toEqual(['/', '/auth', '/auth/login']);
});

test('localhost and IP hosts only get host-only deletions', () => {
  const doc = fakeDocument('g_csrf_token=a');
  clearGoogleCsrfCookies(doc, at('localhost', '/'));
  expect(doc.writes).toHaveLength(1);
  expect(doc.writes[0]).not.toMatch(/Domain=/);
  const ip = fakeDocument('g_csrf_token=a');
  clearGoogleCsrfCookies(ip, at('127.0.0.1', '/'));
  expect(ip.writes.every(value => !/Domain=/.test(value))).toBe(true);
});

test('repair removes duplicates, or one cookie left over from a failed attempt, and leaves a healthy one alone', () => {
  const duplicate = fakeDocument('g_csrf_token=a; g_csrf_token=b');
  expect(repairGoogleCsrfCookies(duplicate, at('localhost'))).toBe(true);
  expect(duplicate.writes.length).toBeGreaterThan(0);

  const stale = fakeDocument('g_csrf_token=a');
  expect(repairGoogleCsrfCookies(stale, at('localhost', '/login', '?error=google_csrf_failed'))).toBe(true);

  const healthy = fakeDocument('g_csrf_token=a');
  expect(repairGoogleCsrfCookies(healthy, at('localhost'))).toBe(false);
  expect(healthy.writes).toHaveLength(0);

  const none = fakeDocument('x=1');
  expect(repairGoogleCsrfCookies(none, at('localhost', '/login', '?error=google_csrf_failed'))).toBe(false);
});
