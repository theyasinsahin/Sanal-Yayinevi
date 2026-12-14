import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import BlockButton from './BlockButton';
import BlockedUsersList from './BlockedUsersList';
import { BLOCK_USER, UNBLOCK_USER, GET_BLOCKED_USERS } from '../../graphql/userBlock';

let mockUser = { id: 'me' };
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
beforeEach(() => { mockUser = { id: 'me' }; });

const block = { request: { query: BLOCK_USER, variables: { userId: 'u1' } }, result: { data: { blockUser: { __typename: 'Status', code: 200, message: 'Kullanıcı engellendi.' } } } };
const unblock = { request: { query: UNBLOCK_USER, variables: { userId: 'u1' } }, result: { data: { unblockUser: { __typename: 'Status', code: 200, message: 'Engel kaldırıldı.' } } } };
const showButton = (props, mocks = []) => render(<MockedProvider mocks={mocks} addTypename><BlockButton userId="u1" name="Ana" showToast={jest.fn()} {...props} /></MockedProvider>);

test('guests and the profile owner see no block control', () => {
  mockUser = null;
  const { container, rerender } = showButton({ blocked: false });
  expect(container).toBeEmptyDOMElement();
  mockUser = { id: 'u1' };
  rerender(<MockedProvider mocks={[]}><BlockButton userId="u1" name="Ana" blocked={false} /></MockedProvider>);
  expect(container).toBeEmptyDOMElement();
});

test('blocking asks once, explains what it does, and only then blocks', async () => {
  const toast = jest.fn(), changed = jest.fn();
  showButton({ blocked: false, showToast: toast, onChange: changed }, [block]);
  fireEvent.click(screen.getByRole('button', { name: 'Kullanıcıyı engelle' }));
  expect(screen.getByRole('group', { name: 'Ana engellensin mi?' })).toHaveTextContent('özel paylaşımlar için seçemez');
  fireEvent.click(screen.getByRole('button', { name: 'Engelle' }));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Kullanıcı engellendi.', 'success'));
  expect(changed).toHaveBeenCalled();
});

test('cancelling the question blocks nobody', () => {
  showButton({ blocked: false });
  fireEvent.click(screen.getByRole('button', { name: 'Kullanıcıyı engelle' }));
  fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.getByRole('button', { name: 'Kullanıcıyı engelle' })).toBeInTheDocument();
});

test('a blocked person can be unblocked at once', async () => {
  const toast = jest.fn();
  showButton({ blocked: true, showToast: toast }, [unblock]);
  expect(screen.getByRole('status')).toHaveTextContent('Bu kullanıcıyı engelledin.');
  fireEvent.click(screen.getByRole('button', { name: 'Engeli kaldır' }));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Engel kaldırıldı.', 'success'));
});

test('a refused block reports the reason', async () => {
  const toast = jest.fn();
  showButton({ blocked: false, showToast: toast }, [{ ...block, result: undefined, error: new Error('En fazla 500 kişiyi engelleyebilirsiniz.') }]);
  fireEvent.click(screen.getByRole('button', { name: 'Kullanıcıyı engelle' }));
  fireEvent.click(screen.getByRole('button', { name: 'Engelle' }));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('En fazla 500 kişiyi engelleyebilirsiniz.', 'error'));
});

const listed = items => ({ request: { query: GET_BLOCKED_USERS, variables: { limit: 20, offset: 0 } }, result: { data: { getBlockedUsers: { __typename: 'BlockedUserPage', total: items.length, items: items.map(item => ({ __typename: 'BlockedUser', profilePicture: '', ...item })) } } } });
const showList = mocks => render(<MockedProvider mocks={mocks} addTypename><MemoryRouter><BlockedUsersList showToast={jest.fn()} /></MemoryRouter></MockedProvider>);

test('the settings list shows who is blocked and says so when nobody is', async () => {
  showList([listed([{ id: 'u1', username: 'ana', fullName: 'Ana Yılmaz', blockedAt: '2026-01-02T00:00:00Z' }, { id: 'u2', username: 'silinmiş-hesap', fullName: '', blockedAt: '2026-01-01T00:00:00Z' }])]);
  expect(await screen.findByRole('link', { name: 'Ana Yılmaz' })).toHaveAttribute('href', '/yazar/ana');
  expect(screen.getByText('Silinmiş hesap')).toBeInTheDocument();
});

test('an empty list reads plainly and unblocking refreshes it', async () => {
  const entry = { id: 'u1', username: 'ana', fullName: 'Ana Yılmaz', blockedAt: '2026-01-02T00:00:00Z' };
  showList([listed([entry]), unblock, listed([])]);
  fireEvent.click(await screen.findByRole('button', { name: 'Ana Yılmaz için engeli kaldır' }));
  expect(await screen.findByText('Kimseyi engellemedin.')).toBeInTheDocument();
});
