import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import AdminPublishers from './index';
import AdminSuccessFees from '../SuccessFees';
import * as docs from '../../../graphql/publishing';
import { GET_ALL_GENRES } from '../../../graphql/queries/genre';
import { choices, partner, press, type } from '../../../components/Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
jest.mock('../../../components/Admin/AdminLayout', () => ({ __esModule: true, default: ({ title, children }) => <main><h1>{title}</h1>{children}</main> }));
jest.mock('../../../components/ImageUpload', () => () => null);

let save, update;
const page = items => ({ items, total: items.length, page: 1, totalPages: 1 });
const publisher = { ...partner, isPartner: true, isActive: true, setupNeeded: [], members: [{ username: 'cinar', fullName: 'Çınar' }], priceTable: null, contractVersion: 'v1', successFeeRule: null };
beforeEach(() => {
  save = jest.fn().mockResolvedValue({ data: { savePublisher: { id: 'p1', name: partner.name } } }); update = jest.fn().mockResolvedValue({});
  const data = new Map([[docs.ADMIN_PUBLISHERS, { adminPublishers: page([publisher]) }], [docs.ADMIN_PRICE_TABLE, { adminPriceTable: { version: 4, updatedAt: '2026-12-01T10:00:00Z', validUntil: '2027-06-01T20:59:59Z', expired: false, rows: [] } }], [docs.PRINT_CHOICES, { printChoices: choices }], [GET_ALL_GENRES, { getAllGenres: [{ id: 'g1', name: 'Roman', isActive: true }] }],
    [docs.ADMIN_OFFER_REQUESTS, { adminOfferRequests: page([{ id: 'r1', status: 'VIEWED', createdAt: '2026-12-20T10:00:00Z', bookTitle: 'Fener', publisherName: 'Çınar', authorUsername: 'ipek' }]) }], [docs.ADMIN_PUBLISHER_OFFERS, { adminPublisherOffers: page([]) }],
    [docs.SUCCESS_FEES, { successFees: { ...page([{ id: 'f1', publisherName: 'Çınar', dealType: 'TRADITIONAL', sourceType: 'OFFER', reportedAt: '2026-12-20T10:00:00Z', confirmedAt: '2026-12-21T10:00:00Z', amountMinor: 250000, status: 'PENDING_INVOICE', note: '' }]), totals: [{ status: 'PENDING_INVOICE', count: 1, amountMinor: 250000 }], waitingForRule: [{ id: 'd1', sourceType: 'OFFER', publisherName: 'Ada', dealType: 'TRADITIONAL', confirmedAt: '2026-12-22T10:00:00Z' }] } }]]);
  useQuery.mockImplementation(query => ({ data: data.get(query), refetch: jest.fn().mockResolvedValue({}) }));
  useMutation.mockImplementation(query => [query === docs.UPDATE_SUCCESS_FEE ? update : save, { loading: false }]);
});

test('a publisher is edited with a reason, and its fee rule in kuruş', async () => {
  render(<MemoryRouter><AdminPublishers /></MemoryRouter>);
  expect(screen.getByText('@ipek')).toBeInTheDocument();
  await press('Kaydı düzenle'); type('Hesap biçimi', 'FIXED'); type('Tutar (TL) *', '2500'); type('Bağlı hesapların kullanıcı adları (virgülle ayırın)', '@cinar, ada'); type('Gerekçe *', 'Yeni sözleşme');
  await press('Kaydet');
  expect(save).toHaveBeenCalledWith({ variables: { id: 'p1', reason: 'Yeni sözleşme', input: expect.objectContaining({ name: partner.name, interestThreshold: 200, memberUsernames: ['cinar', 'ada'], isPartner: true, contractVersion: 'v1', genreIds: ['g1'], successFeeRule: { kind: 'FIXED', chargeAuthorFunded: false, amountMinor: 250000 } }) } });
});
test('the prices of one publisher are read when they are opened', async () => {
  render(<MemoryRouter><AdminPublishers /></MemoryRouter>);
  expect(useQuery).not.toHaveBeenCalledWith(docs.ADMIN_PRICE_TABLE, expect.anything());
  await press('Fiyat tablosu');
  expect(useQuery).toHaveBeenCalledWith(docs.ADMIN_PRICE_TABLE, expect.objectContaining({ variables: { publisherId: 'p1' } }));
  expect(screen.getByText(/Sürüm 4/)).toBeInTheDocument();
});
test('a new publisher starts closed to authors and sends no rule that was not entered', async () => {
  render(<MemoryRouter><AdminPublishers /></MemoryRouter>);
  await press('Yayınevi ekle'); type('Yayınevi adı *', 'Ada'); type('Kısa ad *', 'Ada'); type('Gerekçe *', 'İlk kayıt'); await press('Kaydet');
  const { variables } = save.mock.calls[0][0];
  expect(variables).not.toHaveProperty('id'); expect(variables.input).not.toHaveProperty('successFeeRule'); expect(variables.input.isPartner).toBe(false);
});
test('fees show what waits for a rule and change status with a reason', async () => {
  render(<MemoryRouter><AdminSuccessFees /></MemoryRouter>);
  expect(screen.getByText(/Ada · Yayınevi masrafı üstlenir/)).toBeInTheDocument();
  type('Not (fatura numarası gibi)', 'FT-1'); type('Gerekçe *', 'Fatura kesildi');
  fireEvent.click(screen.getByRole('button', { name: 'Durumu değiştir' }));
  expect(update).toHaveBeenCalledWith({ variables: { id: 'f1', status: 'INVOICED', note: 'FT-1', reason: 'Fatura kesildi' } });
  expect(await screen.findByText(/tahsilat yapılmaz/)).toBeInTheDocument();
});
