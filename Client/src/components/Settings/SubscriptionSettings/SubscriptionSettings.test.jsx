import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import SubscriptionSettings from './index';
import { CANCEL_SUBSCRIPTION, MY_SUBSCRIPTIONS, RETRY_SUBSCRIPTION_PAYMENT } from '../../../graphql/subscription';

const base = { __typename: 'PackageSubscription', id: 's1', plan: 'READER', period: 'MONTHLY', variant: 'STANDARD', priceMinor: 4900, status: 'ACTIVE', open: true, currentPeriodEnd: '2027-02-01T09:00:00Z', trialEndsAt: null, creditDays: 0, renewsAt: '2027-02-01T09:00:00Z', accessEndsAt: '2027-02-04T09:00:00Z', canRetryPayment: false, renewalMinor: 4900, studentUntil: null,
  events: [{ __typename: 'PackageSubscriptionEvent', id: 'e1', type: 'PAYMENT', amountMinor: 4900, periodEnd: '2027-02-01T09:00:00Z', at: '2027-01-01T09:00:00Z' }] };
const canceled = { ...base, status: 'CANCELED', renewsAt: null, accessEndsAt: '2027-02-01T09:00:00Z' };
const list = (items, gifts = []) => ({ request: { query: MY_SUBSCRIPTIONS }, result: { data: { mySubscriptions: items, myComplimentaryPackages: gifts } } });
const without = ({ events, ...item }) => item;
const show = mocks => render(<MockedProvider mocks={mocks}><MemoryRouter><SubscriptionSettings /></MemoryRouter></MockedProvider>);

test('one press cancels, the end date stays visible and it can be started again', async () => {
  show([list([base]), { request: { query: CANCEL_SUBSCRIPTION, variables: { id: 's1' } }, result: { data: { cancelSubscription: without(canceled) } } }, list([canceled])]);
  expect(await screen.findByText('Açık. 1 Şubat 2027 tarihinde ₺49,00 ile yenilenir.')).toBeInTheDocument();
  expect(screen.getByText('1 Ocak 2027 · Ödeme alındı · ₺49,00')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'İptal et' }));
  expect(await screen.findByText('İptal edildi, yenilenmeyecek. Paketin 1 Şubat 2027 tarihine kadar açık.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'İptal et' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Yeniden başlat' })).toHaveAttribute('href', '/paketler/odeme?paket=READER&donem=aylik&yenile=s1');
});

test('a failed payment can be tried again or moved to a new card', async () => {
  const late = { ...base, status: 'PAST_DUE', renewsAt: null, canRetryPayment: true };
  show([list([late]), { request: { query: RETRY_SUBSCRIPTION_PAYMENT, variables: { id: 's1' } }, result: { errors: [{ message: 'Ödeme yine alınamadı.' }] } }]);
  expect(await screen.findByText(/Ödeme alınamadı. Paketin 4 Şubat 2027/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Kartını yenile' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ödemeyi yeniden dene' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Ödeme yine alınamadı.');
});

test('trials, gifts and ended packages say what they are', async () => {
  show([list([{ ...base, status: 'TRIALING', trialEndsAt: '2027-01-08T09:00:00Z' }, { ...base, id: 's0', plan: 'HOST', status: 'EXPIRED', open: false, renewsAt: null, accessEndsAt: null }], [{ __typename: 'ComplimentaryPackage', id: 'g1', plan: 'AUTHOR', endsAt: '2027-03-01T09:00:00Z' }])]);
  expect(await screen.findByText('Ücretsiz deneme. 8 Ocak 2027 tarihinde bitince ₺49,00 çekilir.')).toBeInTheDocument();
  expect(screen.getByText(/Yazar paketini hediye etti. 1 Mart 2027/)).toBeInTheDocument();
  expect(screen.getByText('Biten abonelikler (1)')).toBeInTheDocument();
  expect(within(screen.getByRole('article', { name: 'Ev Sahibi aboneliği', hidden: true })).queryByRole('button', { hidden: true })).not.toBeInTheDocument();
});

test('without a package it points to them', async () => {
  show([list([])]);
  expect(await screen.findByText('Açık bir paketin yok.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Paketlere bak' })).toHaveAttribute('href', '/paketler');
});

test('a student is told what follows the verification and can renew it here', async () => {
  const student = { ...base, variant: 'STUDENT', priceMinor: 2900, studentUntil: new Date(Date.now() + 20 * 86400000).toISOString() };
  const { unmount } = show([list([student])]);
  expect(await screen.findByText('Açık. 1 Şubat 2027 tarihinde ₺49,00 ile yenilenir.')).toBeInTheDocument();
  expect(screen.getByText(/Doğrulamazsan paketin sonraki yenilemeden itibaren normal fiyatla sürer/)).toBeInTheDocument();
  expect(screen.getByLabelText('Okul e-postan (edu.tr)')).toBeInTheDocument();
  unmount();
  show([list([{ ...student, renewalMinor: 2900, studentUntil: new Date(Date.now() + 90 * 86400000).toISOString() }])]);
  expect(await screen.findByText('Açık. 1 Şubat 2027 tarihinde ₺29,00 ile yenilenir.')).toBeInTheDocument();
  expect(screen.queryByLabelText('Okul e-postan (edu.tr)')).not.toBeInTheDocument();
});
