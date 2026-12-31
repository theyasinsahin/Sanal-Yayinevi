import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ApolloError, useApolloClient } from '@apollo/client';
import { AuthProvider, useAuth } from './index';
import { clearSession } from '../../utils/authSession';
import { readRegistrationIntent, saveRegistrationIntent } from '../../utils/registrationIntent';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useApolloClient: jest.fn() }));

const token = (seconds = 3600, id = 'reader') => `e30.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds, userId: id }))}.signature`;
function store(value = token(), id = 'reader') {
  localStorage.setItem('token', value);
  localStorage.setItem('userId', id);
  localStorage.setItem('user', JSON.stringify({ id, role: 'USER' }));
  return value;
}
function Probe() {
  const { user, loading, login, logout, ensureSession } = useAuth();
  return <><span>{loading ? 'checking' : user?.id || 'guest'}</span>
    <span data-testid="current-role">{user?.role || ''}</span>
    {user && <button>Kitap oluştur</button>}
    <button onClick={() => login(token(3600, 'other'), 'other')}>login other</button>
    <button onClick={() => logout()}>sign out</button>
    <button onClick={() => ensureSession()}>check action</button></>;
}
let client;
const flush = async () => { await act(async () => { await Promise.resolve(); }); };
const show = () => render(<AuthProvider><Probe /></AuthProvider>);

beforeEach(() => {
  jest.useFakeTimers(); localStorage.clear();
  client = { query: jest.fn().mockResolvedValue({ data: { me: { id: 'reader' } } }), clearStore: jest.fn().mockResolvedValue() };
  useApolloClient.mockReturnValue(client);
});
afterEach(() => { jest.useRealTimers(); });

test('restored credentials are verified before authenticated controls appear', async () => {
  store(); let resolve;
  client.query.mockImplementation(() => new Promise(done => { resolve = done; }));
  show();
  expect(screen.getByText('checking')).toBeInTheDocument();
  expect(screen.queryByText('Kitap oluştur')).not.toBeInTheDocument();
  await act(async () => resolve({ data: { me: { id: 'reader' } } }));
  expect(screen.getByText('Kitap oluştur')).toBeInTheDocument();
  expect(client.query).toHaveBeenCalledWith(expect.objectContaining({ fetchPolicy: 'no-cache' }));
});

test.each(['expired', 'malformed', 'missing', 'broken user'])('invalid stored session: %s', async kind => {
  store(kind === 'expired' ? token(-1) : kind === 'malformed' ? 'broken' : token());
  if (kind === 'missing') localStorage.removeItem('token');
  if (kind === 'broken user') localStorage.setItem('user', '{');
  show(); await flush();
  expect(screen.getByText('guest')).toBeInTheDocument();
  expect(client.query).not.toHaveBeenCalled();
  expect(localStorage.getItem('user')).toBeNull();
});

test('same-tab token removal updates the idle screen and clears private cache', async () => {
  store(); show(); await flush();
  localStorage.removeItem('token');
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.getByText('guest')).toBeInTheDocument();
  expect(screen.queryByText('Kitap oluştur')).not.toBeInTheDocument();
  expect(client.clearStore).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('userId')).toBeNull();
});

test('expiry logs out without waiting for an API error', async () => {
  store(token(2)); show(); await flush();
  act(() => jest.advanceTimersByTime(2000));
  expect(screen.getByText('guest')).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBeNull();
});

test.each(['storage', 'focus', 'visibilitychange', 'pointerdown', 'keydown'])('%s notices credentials removed outside React', async event => {
  store(); show(); await flush(); localStorage.clear();
  act(() => (['visibilitychange', 'pointerdown', 'keydown'].includes(event) ? document : window).dispatchEvent(event === 'storage' ? new StorageEvent('storage', { key: null }) : new Event(event)));
  expect(screen.getByText('guest')).toBeInTheDocument();
  expect(client.clearStore).toHaveBeenCalledTimes(1);
});

test('server rejection on returning to the app clears the session', async () => {
  store(); show(); await flush();
  client.query.mockRejectedValue(new ApolloError({ graphQLErrors: [{ message: 'Login required', extensions: { code: 'UNAUTHENTICATED' } }] }));
  fireEvent.focus(window); await flush();
  expect(screen.getByText('guest')).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBeNull();
});

test('temporary network errors preserve a previously verified login', async () => {
  const value = store(); show(); await flush();
  client.query.mockRejectedValue(new ApolloError({ networkError: new Error('offline') }));
  fireEvent.focus(window); await flush();
  expect(screen.getByText('reader')).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBe(value);
});

test('stored privilege claims are replaced by the role confirmed by the server', async () => {
  store(); localStorage.setItem('user', JSON.stringify({ id: 'reader', role: 'ADMIN' }));
  client.query.mockResolvedValue({ data: { me: { id: 'reader', role: 'PUBLISHER' } } });
  show(); await flush();
  expect(screen.getByTestId('current-role')).toHaveTextContent('PUBLISHER');
  expect(JSON.parse(localStorage.getItem('user')).role).toBe('PUBLISHER');
  client.query.mockResolvedValue({ data: { me: { id: 'reader', role: 'USER' } } });
  fireEvent.focus(window); await flush();
  expect(screen.getByTestId('current-role')).toHaveTextContent('USER');
});

test('an unavailable server does not cause validation on every local check', async () => {
  const value = store();
  client.query.mockRejectedValue(new ApolloError({ networkError: new Error('offline') }));
  show(); await flush();
  act(() => jest.advanceTimersByTime(10000)); await flush();
  expect(client.query).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('token')).toBe(value);
});

test('a delayed validation cannot restore a session after logout', async () => {
  store(); let resolve;
  client.query.mockImplementation(() => new Promise(done => { resolve = done; }));
  show(); act(() => clearSession());
  await act(async () => resolve({ data: { me: { id: 'reader' } } }));
  expect(screen.getByText('guest')).toBeInTheDocument();
});

test('switching accounts in another tab immediately hides the previous account', async () => {
  store(); show(); await flush(); let resolve;
  client.query.mockImplementation(() => new Promise(done => { resolve = done; }));
  store(token(3600, 'other'), 'other');
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'token' })));
  expect(screen.queryByText('reader')).not.toBeInTheDocument();
  expect(screen.queryByText('Kitap oluştur')).not.toBeInTheDocument();
  await act(async () => resolve({ data: { me: { id: 'other' } } }));
  expect(screen.getByText('other')).toBeInTheDocument();
});

test.each([null, { id: 'unexpected-user' }])('a restored token cannot display a user that the server did not confirm: %j', async me => {
  store(); client.query.mockResolvedValue({ data: { me } });
  show(); await flush();
  expect(screen.getByText('guest')).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBeNull();
  expect(screen.queryByText('Kitap oluştur')).not.toBeInTheDocument();
});

test('a late rejection for the previous account does not remove a newly opened login', async () => {
  store(); let reject;
  client.query.mockImplementation(() => new Promise((resolve, fail) => { reject = fail; }));
  show(); fireEvent.click(screen.getByRole('button', { name: 'login other' }));
  expect(screen.getByText('other')).toBeInTheDocument();
  await act(async () => reject(new ApolloError({ graphQLErrors: [{ message: 'Login required', extensions: { code: 'UNAUTHENTICATED' } }] })));
  expect(screen.getByText('other')).toBeInTheDocument();
  expect(localStorage.getItem('userId')).toBe('other');
  expect(localStorage.getItem('token')).not.toBeNull();
});

test('signing out forgets a pending registration destination so the next sign-in starts fresh', async () => {
  sessionStorage.clear();
  store(); client.mutate = jest.fn().mockResolvedValue({});
  saveRegistrationIntent({ action: 'comment', returnTo: '/kitap/gece-treni#comments', draft: 'Yarım yorum' });
  expect(readRegistrationIntent()).not.toBeNull();
  show(); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'sign out' }));
  await flush();
  expect(client.mutate).toHaveBeenCalled();
  expect(readRegistrationIntent()).toBeNull();
  expect(localStorage.getItem('token')).toBeNull();
});

// Another tab writes the token, the user id and the user one by one, and every step is announced on its own.
const written = key => act(() => { window.dispatchEvent(new StorageEvent('storage', { key })); });

test('a sign-in that another tab is still writing is adopted, not deleted', async () => {
  show(); await flush();
  const value = token();
  localStorage.setItem('token', value); written('token');
  expect(localStorage.getItem('token')).toBe(value);
  localStorage.setItem('userId', 'reader'); written('userId');
  localStorage.setItem('user', JSON.stringify({ id: 'reader', role: 'USER' })); written('user');
  await flush();
  act(() => jest.advanceTimersByTime(5000)); await flush();
  expect(screen.getByText('reader')).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBe(value);
});

test('credentials that stay incomplete are still removed', async () => {
  show(); await flush();
  localStorage.setItem('token', token()); written('token');
  act(() => jest.advanceTimersByTime(3000)); await flush();
  expect(screen.getByText('guest')).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBeNull();
});

test('another account signing in elsewhere is kept although its token arrives before its user', async () => {
  store(); show(); await flush(); let resolve;
  client.query.mockImplementation(() => new Promise(done => { resolve = done; }));
  const value = token(3600, 'other');
  localStorage.setItem('token', value); written('token');
  localStorage.setItem('userId', 'other'); written('userId');
  localStorage.setItem('user', JSON.stringify({ id: 'other', role: 'USER' })); written('user');
  await act(async () => resolve({ data: { me: { id: 'other' } } }));
  expect(screen.getByText('other')).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBe(value);
});
