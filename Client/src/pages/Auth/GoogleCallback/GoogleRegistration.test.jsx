import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import GoogleCallback from './index';
import { googleLoginNonce } from '../../../utils/googleLoginNonce';
import { COMPLETE_GOOGLE_REGISTRATION } from '../../../graphql/mutations/user';

const mockLogin = jest.fn();
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ login: mockLogin }) }));
jest.mock('../../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
beforeEach(() => { mockLogin.mockReset(); sessionStorage.clear(); });
const user = { __typename: 'User', id: 'u1', username: 'can', fullName: 'Can Demir', email: 'can@test.com', role: 'USER', profilePicture: '' };
const show = (hash, mocks = []) => render(<React.StrictMode><MockedProvider mocks={mocks}><MemoryRouter initialEntries={[`/auth/callback${hash}`]}><Routes><Route path="/auth/callback" element={<GoogleCallback />} /><Route path="/profile" element={<h1>Profile</h1>} /><Route path="/login" element={<h1>Login</h1>} /></Routes></MemoryRouter></MockedProvider></React.StrictMode>);
const request = { query: COMPLETE_GOOGLE_REGISTRATION, variables: { registrationToken: 'kayit', birthDate: '1990-05-20' } };
const submit = async () => {
  fireEvent.change(await screen.findByLabelText(/^Doğum tarihin/), { target: { value: '1990-05-20' } });
  fireEvent.click(screen.getByRole('button', { name: 'Hesabımı aç' }));
};

test('a new Google member gives a birth date before the account is opened', async () => {
  show(`#registration=kayit&name=${encodeURIComponent('Can Demir')}&nonce=${googleLoginNonce()}`, [{ request, result: { data: { completeGoogleRegistration: { __typename: 'AuthPayload', token: 'oturum', user } } } }]);
  expect(await screen.findByText('Hoş geldin, Can Demir')).toBeInTheDocument();
  expect(mockLogin).not.toHaveBeenCalled();
  await submit();
  expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  expect(mockLogin).toHaveBeenCalledWith('oturum', 'u1', expect.objectContaining({ username: 'can' }));
});

test('a refused date can be corrected, an expired registration leads back to sign-in', async () => {
  const failure = (message, code) => ({ request, result: { errors: [{ message, extensions: { code } }] } });
  show(`#registration=kayit&nonce=${googleLoginNonce()}`, [failure('Geçerli bir doğum tarihi gir.', 'BAD_USER_INPUT'), failure('Google ile kaydın süresi doldu.', 'REGISTRATION_EXPIRED')]);
  await submit();
  expect(await screen.findByRole('alert')).toHaveTextContent('Geçerli bir doğum tarihi');
  fireEvent.click(screen.getByRole('button', { name: 'Hesabımı aç' }));
  expect(await screen.findByRole('link', { name: 'Giriş sayfasına dön' })).toHaveAttribute('href', '/login');
});

test('a registration link opened elsewhere shows no form', async () => {
  show(`#registration=kayit&nonce=${'a'.repeat(64)}`);
  expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument();
});
