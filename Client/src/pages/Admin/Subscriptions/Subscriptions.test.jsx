import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import AdminSubscriptions from './index';
import { CLOSE_SUBSCRIPTION_ISSUE, COMPLIMENTARY_GRANTS, GRANT_COMPLIMENTARY, REVOKE_COMPLIMENTARY, SUBSCRIPTION_ISSUES } from '../../../graphql/subscription';

jest.mock('../../../components/Admin/AdminLayout', () => ({ __esModule: true, default: ({ children }) => <main>{children}</main> }));
const grant = { __typename: 'ComplimentaryGrant', id: 'g1', plan: 'AUTHOR', startsAt: '2026-12-27T09:00:00Z', endsAt: '2027-01-26T09:00:00Z', reason: 'Beta yazarı', revokedAt: null, status: 'ACTIVE',
  user: { __typename: 'User', id: 'u1', username: 'beta', fullName: 'Beta Yazar' }, grantedBy: { __typename: 'User', id: 'a1', username: 'admin' } };
const list = items => ({ request: { query: COMPLIMENTARY_GRANTS, variables: { page: 1 } }, result: { data: { complimentaryGrants: { __typename: 'ComplimentaryGrantPage', items, total: items.length, page: 1, totalPages: items.length ? 1 : 0 } } } });
const problem = { __typename: 'SubscriptionCheckoutIssue', id: 'c1', plan: 'READER', period: 'MONTHLY', amountMinor: 4900, problem: 'AMOUNT', providerSubscription: 'abc-1', createdAt: '2026-12-28T09:00:00Z' };
const pending = { __typename: 'SubscriptionCancellationIssue', id: 's1', plan: 'HOST', providerSubscription: 'def-2', error: 'PROVIDER_UNAVAILABLE', updatedAt: '2026-12-28T09:00:00Z' };
const issues = (checkouts = [], cancellations = []) => ({ request: { query: SUBSCRIPTION_ISSUES }, result: { data: { subscriptionIssues: { __typename: 'SubscriptionIssues', total: checkouts.length, checkouts, cancellations } } } });
const show = (mocks, open = [issues()]) => render(<MockedProvider mocks={[...open, ...mocks]}><AdminSubscriptions /></MockedProvider>);
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

test('an administrator gives a package with a reason and sees it in the list', async () => {
  show([list([]), { request: { query: GRANT_COMPLIMENTARY, variables: { username: 'beta', plan: 'AUTHOR', days: 30, reason: 'Beta yazarı' } }, result: { data: { grantComplimentary: grant } } }, list([grant])]);
  expect(await screen.findByText('Henüz ücretsiz paket verilmedi.')).toBeInTheDocument();
  type(/Kullanıcı adı/, ' beta '); type(/Gerekçe/, 'Beta yazarı');
  fireEvent.click(screen.getByRole('button', { name: 'Paketi ver' }));
  expect(await screen.findByText('@beta için Yazar paketi açıldı.')).toBeInTheDocument();
  expect(await screen.findByText('Beta Yazar (@beta)')).toBeInTheDocument();
});

test('taking a package back needs a reason', async () => {
  show([list([grant]), { request: { query: REVOKE_COMPLIMENTARY, variables: { id: 'g1', reason: 'Deneme bitti' } }, result: { data: { revokeComplimentary: { ...grant, status: 'REVOKED', revokedAt: '2026-12-28T09:00:00Z' } } } }, list([{ ...grant, status: 'REVOKED', revokedAt: '2026-12-28T09:00:00Z' }])]);
  fireEvent.click(await screen.findByRole('button', { name: 'Paketi kaldır' }));
  expect(screen.getByRole('alert')).toHaveTextContent('en az 5 karakterlik');
  type('Kaldırma gerekçesi', 'Deneme bitti');
  fireEvent.click(screen.getByRole('button', { name: 'Paketi kaldır' }));
  expect(await screen.findByText(/Kaldırıldı/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Paketi kaldır' })).not.toBeInTheDocument();
});

test('a server refusal is shown and the form keeps its values', async () => {
  show([list([]), { request: { query: GRANT_COMPLIMENTARY, variables: { username: 'yok', plan: 'AUTHOR', days: 30, reason: 'Beta yazarı' } }, error: new Error('Bu kullanıcı adıyla açık bir hesap bulunamadı.') }]);
  type(/Kullanıcı adı/, 'yok'); type(/Gerekçe/, 'Beta yazarı');
  fireEvent.click(screen.getByRole('button', { name: 'Paketi ver' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('bulunamadı');
  expect(screen.getByLabelText(/Kullanıcı adı/)).toHaveValue('yok');
});

test('payments that opened nothing are shown until an administrator says what was done', async () => {
  show([list([]), { request: { query: CLOSE_SUBSCRIPTION_ISSUE, variables: { id: 'c1', reason: 'İade edildi' } }, result: { data: { closeSubscriptionIssue: true } } }], [issues([problem], [pending]), issues([], [pending])]);
  expect(await screen.findByText('Uyuşmayan ödemeler (1)')).toBeInTheDocument();
  expect(screen.getByText(/abc-1/)).toBeInTheDocument();
  expect(screen.getByText(/def-2/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Kaydı kapat' }));
  expect(screen.getByRole('alert')).toHaveTextContent('en az 5 karakter');
  type('Yapılan işlem', 'İade edildi');
  fireEvent.click(screen.getByRole('button', { name: 'Kaydı kapat' }));
  await waitFor(() => expect(screen.queryByText('Uyuşmayan ödemeler (1)')).not.toBeInTheDocument());
  expect(screen.getByText(/def-2/)).toBeInTheDocument();
});
