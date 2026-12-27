import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useLazyQuery, useMutation, useQuery } from '@apollo/client';
import AuthorPublishingTab from './AuthorPublishingTab';
import * as docs from '../../graphql/publishing';
import { choices, estimate, offer, partner, press, publishing, refusal, settle, type } from './testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn(), useLazyQuery: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'yazar@betik.test' } }) }));

let queries, calls, opened;
const page = items => ({ items, total: items.length, page: 1, totalPages: items.length ? 1 : 0 });
const request = { id: 'r1', status: 'REPLIED', open: true, createdAt: '2026-12-20T10:00:00Z', respondBy: null, bookId: 'b1', bookTitle: 'Fener', publisher: { id: 'p1', name: partner.name }, specs: { size: 'CM_13_5X21', pages: 224, paper: 'HAMUR_1', cover: 'KARTON', innerColor: 'BLACK', quantity: 500 },
  estimate: { ...estimate, deals: [] }, dossier: null, contact: null, deal: null, statusHistory: [] };
beforeEach(() => {
  calls = new Map(); opened = offer;
  queries = new Map([[docs.AUTHOR_PUBLISHING, { authorPublishing: publishing }], [docs.MY_PUBLISHER_OFFERS, { myPublisherOffers: page([]) }], [docs.MY_OFFER_REQUESTS, { myOfferRequests: page([]) }], [docs.PRINT_CHOICES, { printChoices: choices }],
    [docs.OFFER_MESSAGES, { offerMessages: page([]) }], [docs.MY_OFFER_REQUEST, { myOfferRequest: request }]]);
  useQuery.mockImplementation(query => { const value = queries.get(query); return { ...(value instanceof Error ? { error: value } : { data: value }), refetch: jest.fn().mockResolvedValue({}) }; });
  useLazyQuery.mockImplementation(() => [jest.fn(), {}]);
  useMutation.mockImplementation(query => { if (!calls.has(query)) calls.set(query, jest.fn().mockResolvedValue({})); return [calls.get(query), query === docs.OPEN_PUBLISHER_OFFER ? { data: { openPublisherOffer: opened } } : { loading: false }]; });
});
const show = (search = '') => render(<MemoryRouter initialEntries={[`/dashboard/b1?panel=publishing${search}`]}><AuthorPublishingTab book={{ id: 'b1', title: 'Fener' }} /></MemoryRouter>);

test('received offers are listed for everybody, whatever the package', async () => {
  queries.set(docs.MY_PUBLISHER_OFFERS, { myPublisherOffers: page([{ ...offer, status: 'SENT' }]) });
  show();
  const list = screen.getByRole('region', { name: 'Gelen teklifler' });
  expect(list).toHaveTextContent('Teklif almak ve yanıtlamak ücretsizdir'); expect(list).toHaveTextContent('Çınar Yayınları'); expect(list).toHaveTextContent('Gönderildi');
  await press('Çınar Yayınları teklifini aç');
  expect(calls.get(docs.OPEN_PUBLISHER_OFFER)).toHaveBeenCalledWith({ variables: { id: 'o1' } });
  expect(screen.getByRole('region', { name: 'Yayınevi teklifi' })).toHaveTextContent('%12,5');
});
test('accepting says that nothing is signed, and contact details go only when asked', async () => {
  show('&teklif=o1'); await settle();
  expect(screen.getByText(/bağlayıcı bir teklif değildir/)).toBeInTheDocument();
  await press('Görüşmeyi kabul et');
  const form = screen.getByRole('form', { name: 'Görüşmeyi kabul et' });
  expect(form).toHaveTextContent('Kabul etmek sözleşme imzalamak değildir.');
  type('Mesajın (isteğe bağlı)', 'Merhaba');
  fireEvent.submit(form); await settle();
  expect(calls.get(docs.RESPOND_TO_OFFER)).toHaveBeenLastCalledWith({ variables: { id: 'o1', accept: true, message: 'Merhaba', email: null, phone: null } });
  await press('Görüşmeyi kabul et');
  fireEvent.click(screen.getByRole('checkbox', { name: 'İletişim bilgimi de paylaşmak istiyorum' }));
  fireEvent.submit(screen.getByRole('form', { name: 'Görüşmeyi kabul et' })); await settle();
  expect(calls.get(docs.RESPOND_TO_OFFER)).toHaveBeenLastCalledWith({ variables: { id: 'o1', accept: true, message: null, email: 'yazar@betik.test', phone: null } });
});
test('an answered offer has no buttons to answer it again', async () => {
  opened = { ...offer, status: 'DECLINED', open: false }; show('&teklif=o1'); await settle();
  expect(screen.queryByRole('button', { name: 'Görüşmeyi kabul et' })).not.toBeInTheDocument(); expect(screen.queryByRole('region', { name: 'Görüşme' })).not.toBeInTheDocument();
});
test('a reported deal is confirmed by the author', async () => {
  opened = { ...offer, status: 'ACCEPTED_FOR_TALKS', deal: { type: 'TRADITIONAL', firstPrintMinor: 5000000, state: 'REPORTED', reportedAt: '2026-12-25T10:00:00Z', answeredAt: null } };
  show('&teklif=o1'); await settle();
  await press('Evet, imzaladım'); await press('Onaylıyorum');
  expect(calls.get(docs.CONFIRM_DEAL_SIGNED)).toHaveBeenCalledWith({ variables: { parentType: 'OFFER', parentId: 'o1', confirmed: true } });
});
test('blocking a publisher asks first', async () => {
  show('&teklif=o1'); await settle(); await press('Bu yayınevini engelle');
  expect(calls.get(docs.BLOCK_PUBLISHER)).not.toHaveBeenCalled();
  await press('Engelle');
  expect(calls.get(docs.BLOCK_PUBLISHER)).toHaveBeenCalledWith({ variables: { publisherId: 'p1', blocked: true } });
});
test('contact details can be shared once the publisher has answered a request', async () => {
  show('&talep=r1'); await settle();
  expect(screen.getByText(/224 sayfa, 1\. hamur/)).toBeInTheDocument();
  await press('İletişim bilgimi paylaş'); type('E-posta', ''); type('Telefon', '0555 111 22 33'); await press('Paylaş');
  expect(calls.get(docs.SHARE_OFFER_CONTACT)).toHaveBeenCalledWith({ variables: { parentType: 'REQUEST', parentId: 'r1', email: null, phone: '0555 111 22 33' } });
});
test('publishers show their threshold, their deals and why a request is not possible', () => {
  queries.set(docs.AUTHOR_PUBLISHING, { authorPublishing: { ...publishing, interestCount: 40, blockers: ['RIGHTS_ISSUE'], publishers: [{ ...partner, thresholdReached: false }, { ...partner, id: 'p2', name: 'Ada', pricesExpired: true }] } });
  show();
  const section = screen.getByRole('region', { name: 'Anlaşmalı yayınevleri' });
  expect(section).toHaveTextContent('en az 200 kişinin'); expect(section).toHaveTextContent('sonuçlanmamış bir telif bildirimi'); expect(section).toHaveTextContent('telif %10');
  expect(within(section).getByText(/Fiyat tablosunun süresi doldu/)).toBeInTheDocument();
  expect(within(section).getAllByRole('button', { name: 'Baskı hesabı yap' })).toHaveLength(1);
});
test('says so while the feature is off', () => {
  queries.set(docs.AUTHOR_PUBLISHING, refusal('FEATURE_DISABLED')); show();
  expect(screen.getByText(/Yayınevi teklifleri henüz açılmadı/)).toBeInTheDocument();
});
