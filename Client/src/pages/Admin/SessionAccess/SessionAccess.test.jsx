import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import AdminSessionAccess from './index';
import { CLOSED_HOSTS, SET_HOST_CLOSED } from '../../../graphql/sessionAccess';

jest.mock('../../../components/Admin/AdminLayout', () => ({ __esModule: true, default: ({ children }) => <main>{children}</main> }));
const item = { __typename: 'SessionHostAccess', user: { __typename: 'User', id: 'member', username: 'member', fullName: 'Üye' }, closedAt: null };
const closed = (items = []) => ({ request: { query: CLOSED_HOSTS }, result: { data: { closedSessionHosts: items } } });
const show = mocks => render(<MockedProvider mocks={mocks}><AdminSessionAccess /></MockedProvider>);

test('room opening can be closed for a member, with a reason', async () => {
  const variables = { username: 'member', closed: true, reason: 'Kural ihlali' }, row = { ...item, closedAt: '2026-12-27T09:00:00Z' };
  show([closed(), { request: { query: SET_HOST_CLOSED, variables }, result: { data: { setSessionHostClosed: row } } }, closed([row])]);
  fireEvent.click(await screen.findByRole('button', { name: 'Oda açmasını kapat' }));
  expect(screen.getByText(/en az 5 karakterlik gerekçe gerekli/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Kullanıcı adı'), { target: { value: 'member' } });
  fireEvent.change(screen.getByLabelText('Gerekçe'), { target: { value: 'Kural ihlali' } });
  fireEvent.click(screen.getByRole('button', { name: 'Oda açmasını kapat' }));
  expect(await screen.findByRole('button', { name: 'Yeniden aç' })).toBeInTheDocument();
});
