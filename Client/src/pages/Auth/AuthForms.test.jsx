import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Login from './Login';
import Register from './Register';
import { LOGIN, SEND_REGISTRATION_CODE, REGISTER_AND_LOGIN } from '../../graphql/mutations/user';
jest.mock('@mui/icons-material', () => require('../../../test-support/icons.cjs'));

const mockLogin = jest.fn();
let mockUser;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ login: mockLogin, user: mockUser }) }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('@react-oauth/google', () => ({ GoogleLogin: () => null }));
beforeEach(() => { mockLogin.mockReset(); mockUser = null; sessionStorage.clear(); localStorage.clear(); });
afterEach(() => jest.restoreAllMocks());
const show = (element, mocks = [], initial = '/auth') => render(<MockedProvider mocks={mocks}><MemoryRouter initialEntries={[initial]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Routes><Route path="/auth" element={element} /><Route path="/profile" element={<h1>Profile destination</h1>} /><Route path="/login" element={<h1>Login destination</h1>} /><Route path="/book-reader/book" element={<h1>Reader destination</h1>} /></Routes></MemoryRouter></MockedProvider>);
const fields = { fullName: 'Reader Name', username: 'reader', email: 'reader@test.com', password: 'GoodPass1!', birthDate: '1990-05-20' };
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillRegistration = (password = fields.password) => {
  change(/^Tam Adınız/, fields.fullName); change(/^Kullanıcı Adı/, fields.username); change(/^E-Posta/, fields.email); change(/^Şifre/, password); change(/^Doğum tarihin/, fields.birthDate);
  acceptTerms();
};
// Ticking the box opens the terms; acceptance happens in the dialog (jsdom has no layout, so the text counts as read).
const acceptTerms = () => {
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Kullanım Koşulları' })).getByRole('button', { name: 'Okudum, kabul ediyorum' }));
};
const codeMock = (code = 200, message = 'Code sent') => ({ request: { query: SEND_REGISTRATION_CODE, variables: { email: fields.email, username: fields.username } }, result: { data: { sendRegistrationCode: { __typename: 'Status', code, message } } } });

test('successful login forwards the server token and public user to the auth context', async () => {
  const user = { __typename: 'User', id: 'reader', username: 'reader', fullName: 'Reader Name', email: fields.email, role: 'USER' };
  show(<Login />, [{ request: { query: LOGIN, variables: { email: fields.email, password: fields.password } }, result: { data: { login: { __typename: 'AuthPayload', token: 'token', user } } } }]);
  change(/^E-Posta/, fields.email); change(/^Şifre/, fields.password);
  fireEvent.click(screen.getByRole('button', { name: 'Giriş Yap' }));
  await waitFor(() => expect(mockLogin).toHaveBeenCalledWith('token', 'reader', expect.objectContaining({ id: 'reader', username: 'reader' })));
});
test('signing in first discards a leftover stored session', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  localStorage.setItem('token', 'stale-token'); localStorage.setItem('userId', 'old'); localStorage.setItem('user', JSON.stringify({ id: 'old' }));
  localStorage.setItem('reader-theme', 'dark');
  show(<Login />, [{ request: { query: LOGIN, variables: { email: fields.email, password: 'wrong' } }, error: new Error('x') }]);
  change(/^E-Posta/, fields.email); change(/^Şifre/, 'wrong');
  fireEvent.click(screen.getByRole('button', { name: 'Giriş Yap' }));
  expect(localStorage.getItem('token')).toBeNull();
  expect(localStorage.getItem('user')).toBeNull();
  expect(localStorage.getItem('reader-theme')).toBe('dark');
  await screen.findByRole('alert');
  localStorage.removeItem('reader-theme');
});
test('an email typed with stray spaces is trimmed before it is sent to login', async () => {
  const user = { __typename: 'User', id: 'reader', username: 'reader', fullName: 'Reader Name', email: fields.email, role: 'USER' };
  show(<Login />, [{ request: { query: LOGIN, variables: { email: fields.email, password: fields.password } }, result: { data: { login: { __typename: 'AuthPayload', token: 'token', user } } } }]);
  change(/^E-Posta/, `  ${fields.email}  `); change(/^Şifre/, fields.password);
  fireEvent.click(screen.getByRole('button', { name: 'Giriş Yap' }));
  await waitFor(() => expect(mockLogin).toHaveBeenCalled());
});
test('login failures show a generic hint and never create a session', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  show(<Login />, [{ request: { query: LOGIN, variables: { email: fields.email, password: 'wrong' } }, error: new Error('Bad password details') }]);
  change(/^E-Posta/, fields.email); change(/^Şifre/, 'wrong');
  fireEvent.click(screen.getByRole('button', { name: 'Giriş Yap' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Bilgilerinizi kontrol edin');
  expect(mockLogin).not.toHaveBeenCalled();
});
test('an already signed-in user leaves the login form for their profile', async () => {
  mockUser = { id: 'reader' }; show(<Login />);
  expect(await screen.findByRole('heading', { name: 'Profile destination' })).toBeInTheDocument();
});
test('Google redirect failures are displayed on the login form', () => {
  show(<Login />, [], '/auth?error=google_auth_failed');
  expect(screen.getByRole('alert')).toHaveTextContent('Google ile giriş yapılamadı');
});
test('stale Google CSRF cookies are explained and can be retried from login', () => {
  show(<Login />, [], '/auth?error=google_csrf_failed');
  expect(screen.getByRole('alert')).toHaveTextContent('oturum doğrulaması yenilendi');
});
test.each([
  ['google_session_lost', 'başladığın sekmeye geri dönemedi'],
  ['google_use_password', 'şifreyle kayıt olunmuş'],
  ['google_rate_limited', 'Çok fazla deneme'],
  ['account_deleted', 'hesap silinmiş'],
  ['google_no_credential', 'giriş bilgisi alınamadı'],
])('the Google failure %s is explained on the login page', (code, text) => {
  show(<Login />, [], `/auth?error=${code}`);
  expect(screen.getByRole('alert')).toHaveTextContent(text);
});
test('a stale intent from an abandoned attempt does not steer a plain login, but a Google retry keeps it', async () => {
  const { saveRegistrationIntent, readRegistrationIntent } = require('../../utils/registrationIntent');
  saveRegistrationIntent({ action: 'comment', returnTo: '/book-reader/book', bookId: 'book', draft: 'draft' });
  const view = show(<Login />, [], '/auth?error=google_csrf_failed');
  expect(readRegistrationIntent()?.returnTo).toBe('/book-reader/book');
  view.unmount();
  show(<Login />, [], '/auth');
  await waitFor(() => expect(readRegistrationIntent()).toBeNull());
});
test('registration validates password rules before sending an email code', () => {
  show(<Register />); fillRegistration('weak');
  fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Şifreniz gereken koşulları sağlamıyor');
  expect(screen.queryByLabelText(/^Doğrulama Kodu/)).not.toBeInTheDocument();
});
test('a rejected registration code request stays on the account form with the server message', async () => {
  show(<Register />, [codeMock(400, 'Username is taken')]); fillRegistration();
  fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Username is taken');
  expect(screen.getByLabelText(/^Kullanıcı Adı/)).toHaveValue('reader');
});
test('a failed email delivery keeps registration details and permits a successful retry', async () => {
  const message = 'E-posta şu anda gönderilemiyor. Lütfen biraz sonra tekrar deneyin.';
  show(<Register />, [codeMock(400, message), codeMock()]); fillRegistration();
  fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.getByLabelText(/^E-Posta/)).toHaveValue(fields.email);
  fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  expect(await screen.findByLabelText(/^Doğrulama Kodu/)).toHaveAttribute('autocomplete', 'one-time-code');
  expect(screen.getByRole('button', { name: /Kodu yeniden gönder/ })).toBeDisabled();
});
test('registration sends email verification first, then submits account data together with the entered code', async () => {
  const register = jest.fn(() => ({ data: { registerAndLogin: { __typename: 'RegistrationPayload', code: 400, message: 'Verification expired', token: null, user: null } } }));
  show(<Register />, [codeMock(), { request: { query: REGISTER_AND_LOGIN, variables: { ...fields, code: '123456' } }, result: register }]);
  fillRegistration(); fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  const codeInput = await screen.findByLabelText(/^Doğrulama Kodu/);
  fireEvent.change(codeInput, { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Kayıt İşlemini Tamamla' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Verification expired');
  expect(register).toHaveBeenCalledTimes(1);
  expect(mockLogin).not.toHaveBeenCalled();
});

test('verified registration logs in immediately and returns to the requested chapter', async () => {
  const user = { __typename: 'User', id: 'new-reader', username: fields.username, fullName: fields.fullName, email: fields.email, role: 'USER' };
  show(<Register />, [codeMock(), {
    request: { query: REGISTER_AND_LOGIN, variables: { ...fields, code: '123456' } },
    result: { data: { registerAndLogin: { __typename: 'RegistrationPayload', code: 200, message: 'Registered', token: 'new-token', user } } },
  }], '/auth?returnTo=%2Fbook-reader%2Fbook%3Fchapter%3Dsecond');
  fillRegistration(); fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  fireEvent.change(await screen.findByLabelText(/^Doğrulama Kodu/), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Kayıt İşlemini Tamamla' }));
  expect(await screen.findByRole('heading', { name: 'Reader destination' })).toBeInTheDocument();
  expect(mockLogin).toHaveBeenCalledWith('new-token', 'new-reader', expect.objectContaining({ id: 'new-reader' }));
  expect(mockLogin).toHaveBeenCalledTimes(1);
});

test('account creation without a token offers login instead of creating the account again', async () => {
  show(<Register />, [codeMock(), {
    request: { query: REGISTER_AND_LOGIN, variables: { ...fields, code: '123456' } },
    result: { data: { registerAndLogin: { __typename: 'RegistrationPayload', code: 200, message: 'Account created', token: null, user: null } } },
  }]);
  fillRegistration(); fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  fireEvent.change(await screen.findByLabelText(/^Doğrulama Kodu/), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Kayıt İşlemini Tamamla' }));
  expect(await screen.findByRole('link', { name: 'Hesabın oluşturuldu — Giriş yaparak devam et' })).toHaveAttribute('href', '/login');
  expect(mockLogin).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Kayıt İşlemini Tamamla' })).toBeDisabled();
});

test('blocked browser storage leaves email registration usable and explains why Google is unavailable', async () => {
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  show(<Register />, [codeMock()], '/auth?returnTo=%2Fbook-reader%2Fbook');
  expect(screen.getByText(/Tarayıcı oturum depolaması kapalı/)).toHaveAttribute('role', 'status');
  fillRegistration(); fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  expect(await screen.findByLabelText(/^Doğrulama Kodu/)).toBeInTheDocument();
});

test('the terms checkbox cannot be ticked without opening the text', () => {
  show(<Register />);
  const checkbox = screen.getByRole('checkbox');
  fireEvent.click(checkbox);
  expect(screen.getByRole('dialog', { name: 'Kullanım Koşulları' })).toHaveTextContent('Platformun kapsamı');
  expect(checkbox).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(checkbox).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Metni oku' }));
  fireEvent.click(screen.getByRole('button', { name: 'Okudum, kabul ediyorum' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(checkbox).toBeChecked();
  // Withdrawing acceptance needs no dialog.
  fireEvent.click(checkbox);
  expect(checkbox).not.toBeChecked();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
test('acceptance unlocks only after the terms are scrolled to the end', () => {
  const sizes = { scrollHeight: 2000, clientHeight: 400 };
  const restore = Object.keys(sizes).map(key => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)]);
  for (const [key, value] of Object.entries(sizes)) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
  try {
    show(<Register />);
    fireEvent.click(screen.getByRole('checkbox'));
    const accept = screen.getByRole('button', { name: 'Okudum, kabul ediyorum' });
    expect(accept).toBeDisabled();
    expect(screen.getByText('Kabul etmek için metni sonuna kadar kaydır.')).toBeInTheDocument();
    // The scrollable body is the focusable region described by the scroll hint.
    const body = screen.getByRole('dialog').querySelector('.terms-dialog__body'); // eslint-disable-line testing-library/no-node-access
    body.scrollTop = 800; fireEvent.scroll(body);
    expect(accept).toBeDisabled();
    body.scrollTop = 1600; fireEvent.scroll(body);
    expect(accept).toBeEnabled();
    fireEvent.click(accept);
    expect(screen.getByRole('checkbox')).toBeChecked();
  } finally {
    for (const [key, descriptor] of restore) descriptor ? Object.defineProperty(HTMLElement.prototype, key, descriptor) : delete HTMLElement.prototype[key];
  }
});
test('an incomplete registration lists every problem and focuses the first field', async () => {
  show(<Register />);
  change(/^E-Posta/, 'not-an-email');
  fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  const summary = screen.getByRole('alert');
  for (const text of ['Tam adını yaz.', 'En az 3 karakterlik', 'Geçerli bir e-posta', 'Şifreniz gereken koşulları sağlamıyor', 'Doğum tarihini gir.', 'kullanım koşullarını okuyup kabul et']) expect(summary).toHaveTextContent(text);
  await waitFor(() => expect(screen.getByLabelText(/^Tam Adınız/)).toHaveFocus());
  expect(screen.getByLabelText(/^E-Posta/)).toHaveAttribute('aria-invalid', 'true');
  fireEvent.click(within(summary).getByRole('button', { name: /Geçerli bir e-posta/ }));
  expect(screen.getByLabelText(/^E-Posta/)).toHaveFocus();
  expect(screen.getByText(/işaretli alanlar zorunludur/)).toBeInTheDocument();
});
test('nobody under thirteen gets as far as the code', async () => {
  show(<Register />); fillRegistration();
  change(/^Doğum tarihin/, `${new Date().getFullYear() - 12}-01-01`);
  fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  expect(screen.getByRole('alert')).toHaveTextContent('en az 13 yaşında');
  await waitFor(() => expect(screen.getByLabelText(/^Doğum tarihin/)).toHaveFocus());
});
test('a server rejection moves focus to the message', async () => {
  show(<Register />, [codeMock(400, 'Username is taken')]); fillRegistration();
  fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  const notice = await screen.findByRole('alert');
  await waitFor(() => expect(notice).toHaveFocus());
});
test.each([['login', () => <Login />, /^Şifre/], ['registration', () => <Register />, /^Şifre/]])('the %s password can be shown and hidden', (_, element, label) => {
  show(element());
  const input = screen.getByLabelText(label);
  expect(input).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Şifreyi göster' }));
  expect(input).toHaveAttribute('type', 'text');
  expect(screen.getByRole('button', { name: 'Şifreyi gizle' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Şifreyi gizle' }));
  expect(input).toHaveAttribute('type', 'password');
});

test('registration sends the email without stray spaces', async () => {
  show(<Register />, [codeMock()]);
  fillRegistration();
  change(/^E-Posta/, `  ${fields.email}  `);
  fireEvent.click(screen.getByRole('button', { name: 'Doğrulama Kodu Gönder' }));
  expect(await screen.findByText(/adresine gönderilen kodu girin/)).toHaveTextContent(`${fields.email} adresine`);
});
