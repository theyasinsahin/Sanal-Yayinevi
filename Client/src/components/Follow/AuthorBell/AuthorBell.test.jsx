import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import AuthorBell from './index';
import AuthorBellList from './AuthorBellList';
import { MY_AUTHOR_SUBSCRIPTION, MY_AUTHOR_SUBSCRIPTIONS, SUBSCRIBE_TO_AUTHOR, UPDATE_AUTHOR_SUBSCRIPTION, UNSUBSCRIBE_FROM_AUTHOR } from '../../../graphql/authorSubscription';
import { notificationTarget } from '../../../utils/notificationTarget';

jest.mock('@mui/icons-material', () => Object.fromEntries(['Notifications', 'NotificationsOutlined'].map(name => [name, () => null])));
const mockRegister = jest.fn();
let mockUser;
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../../hooks/useRegistration', () => ({ useRegistration: () => mockRegister, useRestoredRegistration: () => null }));

const books = [{ id: 'b1', title: 'Gece Treni' }, { id: 'b2', title: 'Sabah Sesi' }];
const base = { id: 's1', authorId: 'author', newBook: true, newChapter: 'ALL', campaign: true, publicRoom: true, chapterBookIds: [] };
const field = (subscription, extra = {}) => ({ __typename: 'AuthorSubscription', ...subscription, ...extra });
const withBooks = subscription => field(subscription, { books: books.map(book => ({ __typename: 'BellBook', ...book })) });
const showBell = mocks => render(<MockedProvider mocks={mocks} addTypename><MemoryRouter><AuthorBell authorId="author" authorName="Ayşe Yazar" showToast={jest.fn()} /></MemoryRouter></MockedProvider>);
const query = result => ({ request: { query: MY_AUTHOR_SUBSCRIPTION, variables: { authorId: 'author' } }, result: { data: { myAuthorSubscription: result } } });
beforeEach(() => { mockUser = { id: 'reader' }; mockRegister.mockReset(); });

test('a guest is sent to registration instead of ringing the bell', () => {
  mockUser = null;
  showBell([]);
  fireEvent.click(screen.getByRole('button', { name: /Zili aç/ }));
  expect(mockRegister).toHaveBeenCalledWith({ action: 'bell', authorId: 'author' });
});

test('there is no bell on your own profile', () => {
  mockUser = { id: 'author' };
  showBell([]);
  expect(screen.queryByRole('button', { name: /Zil/ })).not.toBeInTheDocument();
});

test('ringing the bell subscribes with everything on and opens the choices', async () => {
  showBell([
    query(null),
    { request: { query: SUBSCRIBE_TO_AUTHOR, variables: { authorId: 'author' } }, result: { data: { subscribeToAuthor: field(base) } } },
    { request: { query: MY_AUTHOR_SUBSCRIPTION, variables: { authorId: 'author' } }, result: { data: { myAuthorSubscription: withBooks(base) } } },
    { request: { query: MY_AUTHOR_SUBSCRIPTIONS }, result: { data: { myAuthorSubscriptions: [] } } },
  ]);
  fireEvent.click(await screen.findByRole('button', { name: /Zili aç/ }));
  const panel = await screen.findByRole('group', { name: 'Ayşe Yazar zil ayarları' });
  expect(panel).toHaveTextContent('Yeni kitap yayınlayınca');
  expect(screen.getByLabelText('Yeni kitap yayınlayınca')).toBeChecked();
  expect(screen.getByLabelText('Tüm kitaplarında')).toBeChecked();
  expect(screen.getByLabelText('Basım kampanyası başlatınca')).toBeChecked();
  expect(screen.getByLabelText('Herkese açık bir oda açınca')).toBeChecked();
  expect(screen.getByRole('button', { name: 'Zil açık' })).toHaveAttribute('aria-expanded', 'true');
});

test('choosing selected books saves at once and lists the author\'s books', async () => {
  const after = { ...base, newChapter: 'SELECTED' };
  showBell([
    query(withBooks(base)),
    { request: { query: UPDATE_AUTHOR_SUBSCRIPTION, variables: { authorId: 'author', input: { newChapter: 'SELECTED' } } }, result: { data: { updateAuthorSubscription: field(after) } } },
    { request: { query: MY_AUTHOR_SUBSCRIPTION, variables: { authorId: 'author' } }, result: { data: { myAuthorSubscription: withBooks(after) } } },
    { request: { query: MY_AUTHOR_SUBSCRIPTIONS }, result: { data: { myAuthorSubscriptions: [] } } },
  ]);
  fireEvent.click(await screen.findByRole('button', { name: 'Zil açık' }));
  fireEvent.click(screen.getByLabelText('Yalnız seçtiğim kitaplarda'));
  const list = await screen.findByRole('list', { name: 'Bölümleri izlenecek kitaplar' });
  expect(list).toHaveTextContent('Gece Treni');
  expect(list).toHaveTextContent('Sabah Sesi');
});

test('closing the bell removes it and closes the panel', async () => {
  showBell([
    query(withBooks(base)),
    { request: { query: UNSUBSCRIBE_FROM_AUTHOR, variables: { authorId: 'author' } }, result: { data: { unsubscribeFromAuthor: true } } },
    { request: { query: MY_AUTHOR_SUBSCRIPTION, variables: { authorId: 'author' } }, result: { data: { myAuthorSubscription: null } } },
    { request: { query: MY_AUTHOR_SUBSCRIPTIONS }, result: { data: { myAuthorSubscriptions: [] } } },
  ]);
  fireEvent.click(await screen.findByRole('button', { name: 'Zil açık' }));
  fireEvent.click(screen.getByRole('button', { name: 'Zili kapat' }));
  await waitFor(() => expect(screen.queryByRole('group', { name: 'Ayşe Yazar zil ayarları' })).not.toBeInTheDocument());
  expect(await screen.findByRole('button', { name: /Zili aç/ })).toBeInTheDocument();
});

test('the settings list shows every bell with a plain summary and edits one at a time', async () => {
  const entry = field({ ...base, newChapter: 'SELECTED', chapterBookIds: ['b1'], campaign: false }, {
    author: { __typename: 'User', id: 'author', username: 'ayse', fullName: 'Ayşe Yazar', profilePicture: '' },
    books: books.map(book => ({ __typename: 'BellBook', ...book })),
  });
  render(<MockedProvider addTypename mocks={[{ request: { query: MY_AUTHOR_SUBSCRIPTIONS }, result: { data: { myAuthorSubscriptions: [entry] } } }]}>
    <MemoryRouter><AuthorBellList showToast={jest.fn()} /></MemoryRouter></MockedProvider>);
  expect(await screen.findByRole('link', { name: 'Ayşe Yazar' })).toHaveAttribute('href', '/yazar/ayse');
  expect(screen.getByText('yeni kitap · 1 kitapta yeni bölüm · açık oda')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ayşe Yazar zil ayarlarını düzenle' }));
  expect(screen.getByLabelText('Gece Treni')).toBeChecked();
  expect(screen.getByLabelText('Sabah Sesi')).not.toBeChecked();
  expect(screen.getByLabelText('Basım kampanyası başlatınca')).not.toBeChecked();
});

test('bell notifications open the book, chapter, campaign book or room', () => {
  expect(notificationTarget({ type: 'AUTHOR_NEW_BOOK', meta: { bookId: 'b1' } })).toBe('/book-detail/b1');
  expect(notificationTarget({ type: 'AUTHOR_NEW_CHAPTER', meta: { bookId: 'b1', chapterId: 'c1' } })).toBe('/book-reader/b1?chapter=c1');
  expect(notificationTarget({ type: 'AUTHOR_CAMPAIGN', meta: { bookId: 'b1' } })).toBe('/book-detail/b1');
  expect(notificationTarget({ type: 'AUTHOR_ROOM', meta: { sessionId: 's1' } })).toBe('/sessions/s1');
  expect(notificationTarget({ type: 'AUTHOR_ROOM', meta: {} })).toBeNull();
});

test('Escape typed elsewhere on the page leaves the open bell panel alone, Escape inside it closes it', async () => {
  showBell([query(withBooks(base))]);
  const bell = await screen.findByRole('button', { name: /Zil açık/ });
  fireEvent.click(bell);
  expect(bell).toHaveAttribute('aria-expanded', 'true');
  const elsewhere = document.createElement('input');
  document.body.appendChild(elsewhere);
  fireEvent.keyDown(elsewhere, { key: 'Escape' });
  expect(bell).toHaveAttribute('aria-expanded', 'true');
  fireEvent.keyDown(bell, { key: 'Escape' });
  expect(bell).toHaveAttribute('aria-expanded', 'false');
  elsewhere.remove();
});
