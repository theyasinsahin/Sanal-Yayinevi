import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import OfferSections from './OfferSections';
import * as docs from '../../graphql/publishing';
import { GET_ALL_GENRES } from '../../graphql/queries/genre';
import { choices, estimate, offer, partner, press, settle, type } from '../../components/Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
let queries, calls, opened;
const page = items => ({ items, total: items.length, page: 1, totalPages: 1 });
const publisher = { ...partner, isPartner: true, isActive: true, setupNeeded: [], members: [], priceTable: { version: 3, updatedAt: '2026-12-01T10:00:00Z', validUntil: '2027-06-01T20:59:59Z', expired: false,
  rows: [{ size: 'CM_13_5X21', pagesMin: 100, pagesMax: 300, paper: 'HAMUR_1', cover: 'KARTON', innerColor: 'BLACK', tiers: [{ quantity: 500, unitMinor: 9050, totalMinor: 4525000 }] }] } };
const found = values => ({ id: 'b1', title: 'Fener', urlSlug: 'fener', imageUrl: '', summary: '', authorName: 'İpek Yazar', genres: ['Roman'], publishedAt: null, interestCount: 240, readerCount: 80, completionRate: 62, refreshedAt: '2026-12-27T10:00:00Z', hasManuscriptReview: false, openOfferId: null, acceptsOffers: true, ...values });
beforeEach(() => {
  calls = new Map(); opened = { id: 'r1', status: 'VIEWED', open: true, createdAt: '2026-12-20T10:00:00Z', respondBy: '2027-01-03T10:00:00Z', bookTitle: 'Fener', specs: null, estimate, contact: null, deal: null, statusHistory: [],
    dossier: { title: 'Fener', authorName: 'İpek Yazar', summary: 'Bir roman.', genres: ['Roman'], wordCount: 60000, chapterCount: 12, readerCount: 3, completionRate: null, interestCount: 240, takenAt: '2026-12-20T10:00:00Z', sampleChapters: [{ title: 'Bir', text: 'Gece.' }] } };
  queries = new Map([[docs.MY_PUBLISHER, { myPublisher: publisher }], [GET_ALL_GENRES, { getAllGenres: [] }], [docs.PRINT_CHOICES, { printChoices: choices }], [docs.OFFER_MESSAGES, { offerMessages: page([]) }],
    [docs.PUBLISHER_DISCOVERY, { publisherDiscovery: page([found(), found({ id: 'b2', title: 'Deniz', acceptsOffers: false }), found({ id: 'b3', title: 'Kuyu', openOfferId: 'o3' })]) }],
    [docs.PUBLISHER_REQUESTS, { publisherRequests: page([opened]) }], [docs.SENT_PUBLISHER_OFFER, { sentPublisherOffer: { ...offer, status: 'ACCEPTED_FOR_TALKS', contact: { email: 'ipek@betik.test', phone: '', at: '2026-12-25T10:00:00Z' } } }]]);
  useQuery.mockImplementation(query => ({ data: queries.get(query), refetch: jest.fn().mockResolvedValue({}) }));
  useMutation.mockImplementation(query => { if (!calls.has(query)) calls.set(query, jest.fn().mockResolvedValue({ data: { saveDealTemplates: publisher.dealTemplates } })); return [calls.get(query), query === docs.OPEN_PUBLISHER_REQUEST ? { data: { openPublisherRequest: opened } } : { loading: false }]; });
});
const show = (search = '') => render(<MemoryRouter initialEntries={[`/publisher${search}`]}><OfferSections catalog={<p>Katalog</p>} /></MemoryRouter>);

test('discovery shows totals and offers only where the author accepts them', async () => {
  show();
  const [first, second, third] = screen.getAllByRole('article');
  expect(first).toHaveTextContent('240'); expect(first).toHaveTextContent('%62');
  expect(second).toHaveTextContent('Yazar şu anda teklif almıyor.'); expect(within(second).queryByRole('button')).not.toBeInTheDocument();
  expect(within(third).getByRole('button', { name: 'Açık teklifinizi görün' })).toBeInTheDocument();
  await press('Teklif gönder'); expect(screen.getByRole('form', { name: 'Fener için teklif' })).toBeInTheDocument();
});
test('an unfinished record cannot send offers and says what is missing', () => {
  queries.set(docs.MY_PUBLISHER, { myPublisher: { ...publisher, setupNeeded: ['PARTNERSHIP', 'MEMBER'] } }); show();
  expect(screen.getByText(/Yazarlar sizi henüz görmüyor/)).toHaveTextContent('ortaklık sözleşmesi, kayda bağlı bir hesap');
  expect(screen.queryByRole('button', { name: 'Teklif gönder' })).not.toBeInTheDocument();
});
test('an account without a publisher keeps the catalogue', () => {
  queries.set(docs.MY_PUBLISHER, { myPublisher: null }); show();
  expect(screen.getByText('Katalog')).toBeInTheDocument(); expect(screen.getByText(/bir yayınevi kaydına bağlı değil/)).toBeInTheDocument();
});
test('a request opens with its dossier and can be declined after a question', async () => {
  show('?bolum=talepler&talep=r1'); await settle();
  expect(calls.get(docs.OPEN_PUBLISHER_REQUEST)).toHaveBeenCalledWith({ variables: { id: 'r1' } });
  const dossier = screen.getByRole('region', { name: 'Yazar dosyası' });
  expect(dossier).toHaveTextContent('Yeterli okur yok'); expect(dossier).toHaveTextContent('satış değildir');
  expect(screen.queryByRole('button', { name: 'Sözleşme imzalandı' })).not.toBeInTheDocument();
  await press('Talebi reddet'); type('Yazara not (isteğe bağlı)', 'Teşekkürler'); await press('Reddet');
  expect(calls.get(docs.DECLINE_OFFER_REQUEST)).toHaveBeenCalledWith({ variables: { id: 'r1', message: 'Teşekkürler' } });
});
test('a signed contract is reported with the value of the first print in kuruş', async () => {
  show('?bolum=teklifler&teklif=o1'); await settle();
  expect(screen.getByText(/ipek@betik.test/)).toBeInTheDocument();
  await press('Sözleşme imzalandı'); type('İlk baskının toplam değeri (TL)', '50000,50'); await press('Yazara onaya gönder');
  expect(calls.get(docs.REPORT_DEAL_SIGNED)).toHaveBeenCalledWith({ variables: { parentType: 'OFFER', parentId: 'o1', dealType: 'TRADITIONAL', firstPrintMinor: 5000050 } });
});
test('prices are written in lira and saved in kuruş on top of the version that was read', async () => {
  show('?bolum=fiyatlar');
  expect(screen.getByLabelText('Adet başı fiyat (TL) *')).toHaveValue('90,50');
  type('Adet başı fiyat (TL) *', '95'); await press('Tabloyu kaydet');
  expect(calls.get(docs.SAVE_PRICE_TABLE)).toHaveBeenCalledWith({ variables: { baseVersion: 3, validUntil: '2027-06-01T23:59:59+03:00', rows: [{ size: 'CM_13_5X21', pagesMin: 100, pagesMax: 300, paper: 'HAMUR_1', cover: 'KARTON', innerColor: 'BLACK', tiers: [{ quantity: 500, unitMinor: 9500 }] }] } });
  expect(screen.getByRole('status')).toHaveTextContent('Fiyat tablosu kaydedildi');
});
test('a template without cost for the author never sends one', async () => {
  show('?bolum=sablonlar'); type('Telif oranı (%) *', '11,5'); await press('Şablonları kaydet');
  expect(calls.get(docs.SAVE_DEAL_TEMPLATES)).toHaveBeenCalledWith({ variables: { templates: [{ id: 't1', type: 'TRADITIONAL', title: 'Klasik', summary: 'Masraf bizden.', royaltyPercent: 11.5, authorCostPercent: 0 }] } });
});
