import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import GoogleCallback from './index';
import { googleLoginNonce } from '../../../utils/googleLoginNonce';
jest.mock('@mui/icons-material', () => require('../../../../test-support/icons.cjs'));

const mockLogin = jest.fn();
function LoginProbe() { return <><h1>Login failed</h1><span data-testid="search">{useLocation().search}</span></>; }
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ login: mockLogin }) }));
jest.mock('../../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
beforeEach(() => { mockLogin.mockReset(); sessionStorage.clear(); });
afterEach(() => jest.restoreAllMocks());
const show = search => render(<React.StrictMode><MemoryRouter initialEntries={[`/auth/callback${search}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Routes><Route path="/auth/callback" element={<GoogleCallback />} /><Route path="/profile" element={<h1>Profile</h1>} /><Route path="/login" element={<LoginProbe />} /></Routes></MemoryRouter></React.StrictMode>);

test('Google callback logs in once in StrictMode and leaves the credential URL', async () => {
  const user = { id: 'reader', username: 'a+b', fullName: 'Türkçe İsim' };
  show(`#token=credential&user=${encodeURIComponent(JSON.stringify(user))}&nonce=${googleLoginNonce()}`);
  expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  expect(mockLogin).toHaveBeenCalledTimes(1);
  expect(mockLogin).toHaveBeenCalledWith('credential', 'reader', user);
});
test.each(['', '?token=credential', '?user=%7B%7D', '?token=credential&user=bad-json'])('missing or malformed callback credentials return to login: %s', async query => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  show(query);
  expect(await screen.findByRole('heading', { name: 'Login failed' })).toBeInTheDocument();
  expect(mockLogin).not.toHaveBeenCalled();
});
test('failed session creation also returns to login', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockLogin.mockImplementation(() => { throw new Error('Session rejected'); });
  show(`#token=credential&user=${encodeURIComponent(JSON.stringify({ id: 'u' }))}&nonce=${googleLoginNonce()}`);
  expect(await screen.findByRole('heading', { name: 'Login failed' })).toBeInTheDocument();
});

test('a callback link without the initiating tab nonce cannot create a session', async () => {
  googleLoginNonce();
  show(`#token=credential&user=${encodeURIComponent(JSON.stringify({ id: 'attacker' }))}&nonce=${'a'.repeat(64)}`);
  expect(await screen.findByRole('heading', { name: 'Login failed' })).toBeInTheDocument();
  expect(mockLogin).not.toHaveBeenCalled();
});

test('a verified sign-in whose starting tab is gone gets its own message code', async () => {
  show(`#token=credential&user=${encodeURIComponent(JSON.stringify({ id: 'reader' }))}&nonce=${'b'.repeat(64)}`);
  expect(await screen.findByRole('heading', { name: 'Login failed' })).toBeInTheDocument();
  expect(screen.getByTestId('search')).toHaveTextContent('?error=google_session_lost');
  expect(mockLogin).not.toHaveBeenCalled();
});
test('a callback that carries no credential reports the generic failure', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  show('');
  expect(await screen.findByRole('heading', { name: 'Login failed' })).toBeInTheDocument();
  expect(screen.getByTestId('search')).toHaveTextContent('?error=google_auth_failed');
});
