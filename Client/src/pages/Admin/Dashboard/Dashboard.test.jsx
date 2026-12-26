import React from 'react';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import Overview from './index';
import { GET_ADMIN_OVERVIEW, GET_AI_USAGE_SUMMARY } from '../../../graphql/admin';
jest.mock('../../../components/Admin/AdminLayout', () => ({ __esModule: true, default: ({ children }) => <main>{children}</main> }));

const usageMock = (values = {}) => ({ request: { query: GET_AI_USAGE_SUMMARY }, result: { data: { aiUsageSummary: {
  budgetUsd: 25, spentUsd: 1.5, model: 'claude-haiku-5-5', waitingJobs: 2, pausedJobs: 0, failedJobs: 1,
  features: [{ feature: 'MODERATION', enabled: true, requests: 120, costUsd: 0.0042 }, { feature: 'MANUSCRIPT_REVIEW', enabled: false, requests: 0, costUsd: 0 }], ...values,
} } } });
const emptyOverview = { request: { query: GET_ADMIN_OVERVIEW }, result: { data: { getAdminOverview: { counts: [], pendingBooks: 0, pendingPrintApplications: 0, pendingClaims: 0, pendingSessionAccess: 0, pendingModeration: 0, revenue: [], recent: [] } } } };
const open = mocks => render(<MockedProvider addTypename={false} mocks={mocks}><MemoryRouter><Overview /></MemoryRouter></MockedProvider>);

test('dashboard shows the AI spending of the month and which features are on', async () => {
  open([emptyOverview, usageMock()]);
  expect(await screen.findByText(/Bu ay \$25,00 bütçenin \$1,50 kadarı harcandı/)).toBeInTheDocument();
  expect(screen.getByText(/İçerik denetimi: açık · 120 istek · \$0,0042/)).toBeInTheDocument();
  expect(screen.getByText(/Ön değerlendirme: kapalı · 0 istek/)).toBeInTheDocument();
  expect(screen.getByText('2 iş sırada, 1 iş tamamlanamadı.')).toBeInTheDocument();
  expect(screen.queryByText(/bütçe dolduğu için/)).not.toBeInTheDocument();
});

test('dashboard says when the budget holds work back, and an error there leaves the rest usable', async () => {
  const { unmount } = open([emptyOverview, usageMock({ pausedJobs: 3 })]);
  expect(await screen.findByText(/Aylık bütçe dolduğu için 3 iş bekliyor/)).toBeInTheDocument();
  unmount();
  open([emptyOverview, { request: { query: GET_AI_USAGE_SUMMARY }, error: new Error('Kullanım okunamadı') }]);
  expect(await screen.findByText(/Kullanım okunamadı/)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'İnceleme bekleyenler' })).toBeInTheDocument();
});

test('dashboard shows real aggregate counts, review queues and separately formatted currencies', async () => {
  render(<MockedProvider addTypename={false} mocks={[{ request: { query: GET_ADMIN_OVERVIEW }, result: { data: { getAdminOverview: {
    counts: [{ resource: 'Book', label: 'Kitaplar', total: 45, active: 40 }], pendingBooks: 3, pendingPrintApplications: 1, pendingClaims: 2, pendingSessionAccess: 4, pendingModeration: 6,
    revenue: [{ currency: 'TRY', amount: 100, count: 1 }, { currency: 'USD', amount: 20, count: 1 }], recent: [],
  } } } }, usageMock()]}><MemoryRouter><Overview /></MemoryRouter></MockedProvider>);
  expect(await screen.findByText('45')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '1 basım başvurusu' })).toHaveAttribute('href', '/admin/print-funding');
  expect(screen.getByRole('link', { name: /3 basılı kitap katalog isteği/ })).toHaveAttribute('href', '/admin/printed-books');
  expect(screen.getByRole('link', { name: /4 oturum oluşturma izni/ })).toHaveAttribute('href', '/admin/session-access');
  expect(screen.getByText(/₺100,00/)).toBeInTheDocument();
  expect(screen.getByText(/\$20,00/)).toBeInTheDocument();
  expect(screen.queryByText(/Grafik Alanı/)).not.toBeInTheDocument();
});
