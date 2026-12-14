import { authReturnTo, clearRegistrationIntent, consumeRegistrationIntent, rememberAuthReturnTo, finishRegistrationIntent, readRegistrationIntent, registrationUrl, safeReturnTo, saveRegistrationIntent } from './registrationIntent';
import { progressStorageKey } from './readerProgress';

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
afterEach(() => jest.restoreAllMocks());
test.each(['https://outside.example', '//outside.example', '/\\outside.example', '/login', '/auth/callback', '/register?returnTo=/feed', '/feed\n'])('rejects unsafe or recursive destinations: %s', target => {
  expect(safeReturnTo(target)).toBeNull();
  expect(authReturnTo(`?returnTo=${encodeURIComponent(target)}`)).toBe('/profile');
});
test('stores only allowed intent fields and restores a draft once for the authenticated account', () => {
  const intent = { action: 'comment', returnTo: '/book-detail/book#comments', bookId: 'book', draft: 'My unfinished comment', password: 'never-store', token: 'never-store' };
  saveRegistrationIntent(intent);
  expect(JSON.stringify(readRegistrationIntent())).not.toContain('never-store');
  expect(consumeRegistrationIntent('comment')).toBeNull();
  expect(finishRegistrationIntent({ userId: 'reader' })).toBe(intent.returnTo);
  expect(consumeRegistrationIntent('comment', () => true, 'other')).toBeNull();
  expect(consumeRegistrationIntent('comment', () => true, 'reader').draft).toBe(intent.draft);
  expect(consumeRegistrationIntent('comment')).toBeNull();
});
test('expires the context after thirty minutes and rejects corrupt state', () => {
  saveRegistrationIntent({ action: 'read', returnTo: '/feed' });
  const now = Date.now(); jest.spyOn(Date, 'now').mockReturnValue(now + 30 * 60000);
  expect(readRegistrationIntent()).toBeNull();
  sessionStorage.setItem('betik:registration-intent', '{bad json');
  expect(readRegistrationIntent()).toBeNull();
});
test('a new intent replaces the previous one and URL fallback survives disabled storage', () => {
  saveRegistrationIntent({ action: 'read', returnTo: '/feed' });
  const intent = saveRegistrationIntent({ action: 'like', returnTo: '/quotes/quote' });
  expect(readRegistrationIntent().action).toBe('like');
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(() => saveRegistrationIntent(intent)).not.toThrow();
  expect(authReturnTo(registrationUrl('register', intent).split('?')[1])).toBe('/quotes/quote');
});
test.each([true, false])('only a newly registered account inherits this book guest progress: %s', isNewAccount => {
  const guest = { lastChapterId: 'first', completedChapterIds: ['first'], updatedAt: new Date().toISOString() };
  localStorage.setItem(progressStorageKey('book'), JSON.stringify(guest));
  saveRegistrationIntent({ action: 'read', bookId: 'book', returnTo: '/book-reader/book?chapter=second' });
  finishRegistrationIntent({ userId: 'reader', isNewAccount });
  const result = localStorage.getItem(progressStorageKey('book', 'reader'));
  const inherited = expect.objectContaining({ ...guest, updatedAt: expect.any(String), pending: true });
  expect(result ? JSON.parse(result) : null).toEqual(isNewAccount ? inherited : null);
});

test('a draft completed under another account is discarded instead of reassigned on login', () => {
  saveRegistrationIntent({ action: 'comment', returnTo: '/book-detail/book', draft: 'Previous account draft' });
  finishRegistrationIntent({ userId: 'first' });
  finishRegistrationIntent({ userId: 'second' });
  expect(readRegistrationIntent()).toBeNull();
});

test('corrupt quotation selections are discarded before reaching the quote editor', () => {
  saveRegistrationIntent({ action: 'quote', returnTo: '/book-reader/book', selection: { text: null } });
  expect(readRegistrationIntent()).toBeNull();
});

describe('a leftover intent never decides where a later sign-in ends up', () => {
  const stale = () => saveRegistrationIntent({ action: 'comment', returnTo: '/kitap/gece-treni#comments', bookId: 'book', draft: 'Yarım kalmış yorum' });
  test('opening login or register without a destination starts fresh', () => {
    stale();
    rememberAuthReturnTo('');
    expect(readRegistrationIntent()).toBeNull();
    expect(finishRegistrationIntent({ userId: 'reader' })).toBe('/profile');
  });
  test('a different destination in the URL replaces the old intent', () => {
    stale();
    rememberAuthReturnTo('?returnTo=%2Fquotes%2Fquote');
    expect(readRegistrationIntent()).toMatchObject({ action: 'read', returnTo: '/quotes/quote' });
  });
  test('the same destination keeps the saved draft', () => {
    stale();
    rememberAuthReturnTo('?returnTo=%2Fkitap%2Fgece-treni%23comments');
    expect(readRegistrationIntent()).toMatchObject({ action: 'comment', draft: 'Yarım kalmış yorum' });
  });
  test('coming back from a failed Google attempt keeps the destination for the retry', () => {
    stale();
    rememberAuthReturnTo('?error=google_csrf_failed');
    expect(readRegistrationIntent()?.returnTo).toBe('/kitap/gece-treni#comments');
  });
  test('an intent nobody picked up expires a few minutes after sign-in', () => {
    stale();
    finishRegistrationIntent({ userId: 'reader' });
    expect(readRegistrationIntent()?.ready).toBe(true);
    const now = Date.now(); jest.spyOn(Date, 'now').mockReturnValue(now + 6 * 60000);
    expect(readRegistrationIntent()).toBeNull();
    expect(authReturnTo('')).toBe('/profile');
  });
  test('signing out forgets the intent', () => {
    stale();
    finishRegistrationIntent({ userId: 'reader' });
    clearRegistrationIntent();
    expect(readRegistrationIntent()).toBeNull();
    expect(finishRegistrationIntent({ userId: 'reader' })).toBe('/profile');
  });
});
