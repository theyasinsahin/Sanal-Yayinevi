import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';
import SessionsPage, { CreateSessionModal } from './index';
import { useAuth } from '../../context/AuthContext';
import { useGetSessions, useCreateSession } from '../../hooks/useSessions';
import { MY_ENTITLEMENTS } from '../../hooks/useEntitlement';
import useSessionAllowance from '../../hooks/useSessionAllowance';
import { GET_SOCIAL_SHARE } from '../../graphql/socialShare';
import { DEFAULT_SESSION_COVER } from '../../components/Sessions/SessionCover';
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useSessions', () => ({ useGetSessions: jest.fn(), useCreateSession: jest.fn() }));
jest.mock('../../hooks/useSessionAllowance', () => jest.fn());
jest.mock('../../components/Sessions/Host/Upcoming', () => () => null);
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/ImageUpload', () => ({ __esModule: true, default: ({ onUploadSuccess, onLoadingChange }) => <><button onClick={() => onUploadSuccess('https://res.cloudinary.com/dw1sepw7z/image/upload/cover.jpg')}>Fotoğraf seç</button><button onClick={() => onLoadingChange(true)}>Yükleme başlat</button></> }));
const session = { id: 'session-one', publicPath: '/oturum/kitap-fuari', title: 'Kitap Fuarı', description: 'Etkinlik hakkında düşünceler.', coverImageUrl: '', type: 'OPEN', isActive: true, tags: ['fuar'], participantCount: 5, createdAt: '2026-01-01T12:00:00Z', createdBy: { id: 'organizer', username: 'organizer', fullName: 'Organizatör' } };
const Location = () => <output data-testid="location">{useLocation().pathname}</output>;
const allowance = changes => useSessionAllowance.mockReturnValue({ refetch: jest.fn(), allowance: { canOpen: true, closed: false, unlimited: false, types: ['OPEN'], nextAt: null, ...changes } });
beforeEach(() => {
  useAuth.mockReturnValue({ user: { id: 'organizer' } });
  allowance({ unlimited: true, types: ['OPEN', 'FOLLOWERS_ONLY', 'PRIVATE'] });
  useGetSessions.mockReturnValue({ sessions: [session], loading: false, hasMore: false });
  useCreateSession.mockReturnValue({ createSession: jest.fn(), loading: false });
  global.fetch = jest.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['photo'], { type: 'image/jpeg' }) });
  URL.createObjectURL = jest.fn().mockReturnValue('blob:session'); URL.revokeObjectURL = jest.fn();
});
const show = (address = '/sessions', extra = []) => render(<MockedProvider addTypename={false} mocks={[{
  request: { query: GET_SOCIAL_SHARE, variables: { type: 'SESSION', id: session.id } },
  result: { data: { getSocialShare: { type: 'SESSION', id: session.id, title: session.title, description: session.description, path: session.publicPath, imagePath: DEFAULT_SESSION_COVER, webOrigin: 'https://betik.example', card: { scene: 'oda', heading: session.title, byline: 'Yazar', detail: '', text: '', username: null, imageUrl: null } } } },
}, ...extra]}><MemoryRouter initialEntries={[address]}><SessionsPage /><Location /></MemoryRouter></MockedProvider>);

test('sessions without a cover preserve their content and readable links without a placeholder photo', () => {
  show(); const card = screen.getByRole('article');
  expect(within(card).queryByRole('img')).not.toBeInTheDocument();
  const heading = within(card).getByRole('heading', { name: session.title });
  expect(heading).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: new RegExp(session.title) })).toHaveAttribute('href', session.publicPath);
});

test('the first visit explains what rooms are, once', () => {
  localStorage.clear();
  const view = show();
  const intro = screen.getByRole('complementary', { name: 'Odalar nedir?' });
  expect(intro).toHaveTextContent('birlikte yazıştığı ortak sayfalardır');
  fireEvent.click(within(intro).getByRole('button', { name: 'Anladım' }));
  expect(screen.queryByRole('complementary', { name: 'Odalar nedir?' })).not.toBeInTheDocument();
  view.unmount(); show();
  expect(screen.queryByRole('complementary', { name: 'Odalar nedir?' })).not.toBeInTheDocument();
  localStorage.clear();
});

test.each([[{ id: 'reader' }, false], [null, true]])('a followers-only room the viewer may not enter warns instead of opening', (viewer, guest) => {
  useAuth.mockReturnValue({ user: viewer });
  useGetSessions.mockReturnValue({ sessions: [{ ...session, type: 'FOLLOWERS_ONLY', viewerCanEnter: false }], loading: false, hasMore: false });
  show();
  fireEvent.click(within(screen.getByRole('article')).getByRole('link', { name: new RegExp(session.title) }));
  expect(screen.getByTestId('location')).toHaveTextContent('/sessions');
  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent('takipçilerine açık');
  expect(within(alert).queryByRole('link', { name: 'Giriş yap' }) !== null).toBe(guest);
  fireEvent.click(within(alert).getByRole('button', { name: 'Kapat' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('followers can open a followers-only room from the list', () => {
  useGetSessions.mockReturnValue({ sessions: [{ ...session, type: 'FOLLOWERS_ONLY', viewerCanEnter: true }], loading: false, hasMore: false });
  show();
  fireEvent.click(within(screen.getByRole('article')).getByRole('link', { name: new RegExp(session.title) }));
  expect(screen.getByTestId('location')).toHaveTextContent(session.publicPath);
});

test('sessions with a cover display the uploaded photo', () => {
  const cover = 'https://res.cloudinary.com/c/image/upload/event.jpg';
  useGetSessions.mockReturnValue({ sessions: [{ ...session, coverImageUrl: cover }], loading: false, hasMore: false });
  show(); expect(within(screen.getByRole('article')).getByRole('img')).toHaveAttribute('src', cover);
});

test('every member opens a room without asking; a visitor is asked to sign in', () => {
  allowance(); const view = show();
  expect(screen.getByRole('button', { name: '+ Oda Aç' })).toBeInTheDocument();
  expect(screen.queryByText(/izin iste/)).not.toBeInTheDocument();
  view.unmount(); useAuth.mockReturnValue({ user: null }); useSessionAllowance.mockReturnValue({ allowance: null, refetch: jest.fn() }); show();
  expect(screen.queryByRole('button', { name: '+ Oda Aç' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Oda açmak için giriş yap' })).toHaveAttribute('href', '/login');
});

test('when the right cannot be checked the member can try again', () => {
  const refetch = jest.fn(); useSessionAllowance.mockReturnValue({ allowance: null, error: new Error('Bağlantı yok'), refetch }); show();
  fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Tekrar dene' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

test('losing the right closes an open creation modal', () => {
  const view = show();
  fireEvent.click(screen.getByRole('button', { name: '+ Oda Aç' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  allowance({ canOpen: false, closed: true });
  // Rerender through the existing tree without replacing router/provider state.
  view.rerender(<MockedProvider addTypename={false}><MemoryRouter><SessionsPage /></MemoryRouter></MockedProvider>);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '+ Oda Aç' })).not.toBeInTheDocument();
});

test('card shares open the existing dialog and include a WhatsApp link without navigating away', async () => {
  show(); fireEvent.click(screen.getByRole('button', { name: 'Odayı paylaş' }));
  expect(await screen.findByRole('dialog', { name: 'Paylaş' })).toBeInTheDocument();
  const whatsapp = await screen.findByRole('link', { name: 'WhatsApp' });
  expect(new URL(whatsapp.href).searchParams.get('text')).toContain('/share/session/kitap-fuari');
  expect(screen.getByTestId('location')).toHaveTextContent('/sessions');
});

test.each(['PRIVATE', 'FOLLOWERS_ONLY'])('%s cards do not offer public sharing', type => {
  useGetSessions.mockReturnValue({ sessions: [{ ...session, type }], loading: false, hasMore: false });
  show(); expect(screen.queryByRole('button', { name: 'Odayı paylaş' })).not.toBeInTheDocument();
});

test('creating a session includes the selected uploaded cover', async () => {
  const onCreate = jest.fn().mockResolvedValue({}), onClose = jest.fn();
  render(<MockedProvider><CreateSessionModal onCreate={onCreate} onClose={onClose} /></MockedProvider>);
  fireEvent.change(screen.getByRole('textbox', { name: 'Başlık' }), { target: { value: 'Etkinlik' } });
  fireEvent.click(screen.getByRole('button', { name: 'Fotoğraf seç' }));
  fireEvent.click(screen.getByRole('button', { name: 'Oda Aç' }));
  await screen.findByRole('dialog');
  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ title: 'Etkinlik', type: 'OPEN', coverImageUrl: 'https://res.cloudinary.com/dw1sepw7z/image/upload/cover.jpg' }));
});

test('creating without a photo or after removing a selected photo submits an empty cover', async () => {
  const onCreate = jest.fn().mockResolvedValue({});
  render(<MockedProvider><CreateSessionModal onCreate={onCreate} onClose={jest.fn()} /></MockedProvider>);
  fireEvent.change(screen.getByRole('textbox', { name: 'Başlık' }), { target: { value: 'Etkinlik' } });
  fireEvent.click(screen.getByRole('button', { name: 'Oda Aç' }));
  expect(onCreate).toHaveBeenLastCalledWith(expect.objectContaining({ coverImageUrl: '' }));
  fireEvent.click(screen.getByRole('button', { name: 'Fotoğraf seç' }));
  fireEvent.click(screen.getByRole('button', { name: 'Fotoğrafı kaldır' }));
  fireEvent.click(screen.getByRole('button', { name: 'Oda Aç' }));
  expect(onCreate).toHaveBeenLastCalledWith(expect.objectContaining({ coverImageUrl: '' }));
});

test('submission is disabled until the image finishes uploading', () => {
  render(<MockedProvider><CreateSessionModal onCreate={jest.fn()} onClose={jest.fn()} /></MockedProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Yükleme başlat' }));
  expect(screen.getByRole('button', { name: 'Oda Aç' })).toBeDisabled();
});

test('a create failure keeps the form open and shows the server error', async () => {
  const onClose = jest.fn();
  render(<MockedProvider><CreateSessionModal onCreate={jest.fn().mockRejectedValue(new Error('Oturum kaydedilemedi.'))} onClose={onClose} /></MockedProvider>);
  fireEvent.change(screen.getByRole('textbox', { name: 'Başlık' }), { target: { value: 'Etkinlik' } });
  fireEvent.click(screen.getByRole('button', { name: 'Oda Aç' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Oturum kaydedilemedi.');
  expect(onClose).not.toHaveBeenCalled();
});

describe('the beta room of an author', () => {
  const opened = '/odalar?yeni=beta';
  const fill = () => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Başlık' }), { target: { value: 'Son taslak' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Erişim Kodu' }), { target: { value: 'fener7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Oda Aç' }));
  };
  test('opens a private room while the monthly room is used and goes there', async () => {
    allowance({ canOpen: false, nextAt: '2027-01-20T07:00:00Z' });
    const createSession = jest.fn().mockResolvedValue({ id: 'beta', publicPath: '/oturum/son-taslak' });
    useCreateSession.mockReturnValue({ createSession, loading: false });
    show(opened);
    expect(screen.getByRole('dialog', { name: 'Beta Okur Odası Aç' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Herkese Açık' })).not.toBeInTheDocument();
    fill();
    await screen.findByText('/oturum/son-taslak');
    expect(createSession).toHaveBeenCalledWith(expect.objectContaining({ type: 'PRIVATE', purpose: 'BETA', accessCode: 'fener7' }));
  });

  test('a second one is refused in the form; a missing package shows its card', async () => {
    useCreateSession.mockReturnValue({ createSession: jest.fn().mockRejectedValueOnce(new Error('Zaten açık bir beta okur odan var.')).mockRejectedValue(Object.assign(new Error('kapalı'), { graphQLErrors: [{ extensions: { code: 'ENTITLEMENT_REQUIRED', entitlement: 'AUTHOR_BETA_ROOM', plans: ['AUTHOR'] } }] })), loading: false });
    show(opened); fill();
    expect(await screen.findByText('Zaten açık bir beta okur odan var.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Oda Aç' }));
    expect(await screen.findByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Yazar paketinde');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('without the package the form is not even offered, and guests see nothing', async () => {
    const { unmount } = show(opened, [{ request: { query: MY_ENTITLEMENTS }, result: { data: { me: { id: 'organizer', entitlements: [] } } } }]);
    expect(await screen.findByRole('complementary', { name: 'Paket gerekiyor' })).toBeInTheDocument();
    unmount(); useAuth.mockReturnValue({ user: null }); show(opened);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

test('without the host package only the public type can be chosen, and the page says where the others are', () => {
  allowance(); show();
  fireEvent.click(screen.getByRole('button', { name: '+ Oda Aç' }));
  expect(screen.getByRole('button', { name: 'Takipçilere Özel' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Herkese Açık' })).toBeEnabled();
  expect(screen.getByRole('link', { name: 'Ev Sahibi paketinde' })).toHaveAttribute('href', '/paketler');
  expect(screen.getByText(/Ayda bir oda açabilirsin/)).toHaveTextContent('kapatsan ya da silsen de');
});
test('a used monthly right shows the package card and the day of the next one', () => {
  allowance({ canOpen: false, nextAt: '2026-12-31T21:00:00Z' }); show();
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent(/Bu ayki odanı açtın.*Yeni odanı .*itibarıyla açabilirsin.*silinen odalar da sayılır/);
  expect(screen.queryByRole('button', { name: '+ Oda Aç' })).not.toBeInTheDocument();
});
test('the package has no monthly note; a closed right shows no button', () => {
  const view = show(); // the package, from beforeEach
  fireEvent.click(screen.getByRole('button', { name: '+ Oda Aç' }));
  expect(screen.queryByText(/Ayda bir oda açabilirsin/)).not.toBeInTheDocument();
  view.unmount(); allowance({ canOpen: false, closed: true }); show();
  expect(screen.getByText(/Oda açman/)).toHaveTextContent('yönetici tarafından kapatıldı');
  expect(screen.queryByRole('button', { name: '+ Oda Aç' })).not.toBeInTheDocument();
});
