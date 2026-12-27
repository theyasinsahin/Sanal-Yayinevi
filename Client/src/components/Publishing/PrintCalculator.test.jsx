import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useLazyQuery, useMutation, useQuery } from '@apollo/client';
import PrintCalculator from './PrintCalculator';
import { choices, estimate, partner, press, publishing, refusal, type } from './testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn(), useLazyQuery: jest.fn() }));
let calculate, send, rights, onSent;
beforeEach(() => {
  [calculate, send, rights, onSent] = [jest.fn().mockResolvedValue({ data: { estimatePrint: estimate } }), jest.fn().mockResolvedValue({}), undefined, jest.fn()];
  useQuery.mockImplementation(() => ({ data: rights && { me: { id: 'u1', entitlements: rights } } }));
  useLazyQuery.mockImplementation(() => [calculate, { loading: false }]); useMutation.mockImplementation(() => [send, { loading: false }]);
});
const show = (publisher = {}, extra = {}) => render(<MemoryRouter><PrintCalculator bookId="b1" publisher={{ ...partner, ...publisher }} publishing={{ ...publishing, ...extra }} labels={choices} onSent={onSent} /></MemoryRouter>);
const specs = { size: 'CM_13_5X21', pages: 224, paper: 'HAMUR_1', cover: 'KARTON', innerColor: 'BLACK', quantity: 500 };
const names = select => within(select).getAllByRole('option').map(option => option.textContent);

test('starts from the suggested pages and offers only what the table has', () => {
  show();
  expect(screen.getByLabelText('Sayfa sayısı *')).toHaveValue(224);
  expect(names(screen.getByLabelText('Boyut'))).toEqual(['13,5 × 21 cm']);
  expect(names(screen.getByLabelText('Adet'))).toEqual(['500', '1.000']);
  type('Kâğıt', 'ENZO');
  expect(names(screen.getByLabelText('Adet'))).toEqual(['1.000']);
  type('Sayfa sayısı *', '900');
  expect(screen.getByRole('status')).toHaveTextContent('bu boyut ve sayfa sayısı yok');
  expect(screen.getByRole('button', { name: 'Tahmini tutarı hesapla' })).toBeDisabled();
});
test('every amount says that it is an estimate and how old the prices are', async () => {
  show(); await press('Tahmini tutarı hesapla');
  expect(calculate).toHaveBeenCalledWith({ variables: { bookId: 'b1', publisherId: 'p1', specs } });
  const result = screen.getByRole('status');
  expect(result).toHaveTextContent('₺90.500,00'); expect(result).toHaveTextContent('tahmini, bağlayıcı değil'); expect(result).toHaveTextContent('1 Aralık 2026 tarihli');
  expect(within(result).getByText('Masraf ödenmez')).toBeInTheDocument(); expect(result).toHaveTextContent('₺36.200,00');
  type('Adet', '1000');
  expect(screen.queryByText('₺90.500,00')).not.toBeInTheDocument();
});
test('a request needs one to three chapters and a consent for this publisher', async () => {
  show(); await press('Tahmini tutarı hesapla');
  const form = screen.getByRole('form', { name: 'Teklif talebi' }), box = name => within(form).getByRole('checkbox', { name });
  expect(screen.getByRole('button', { name: 'Talebi gönder' })).toBeDisabled();
  ['Bir', 'İki', 'Üç'].forEach(name => fireEvent.click(box(name)));
  expect(box('Dört')).toBeDisabled();
  fireEvent.click(box('Üç')); expect(screen.getByRole('button', { name: 'Talebi gönder' })).toBeDisabled();
  fireEvent.click(box(/yalnızca Çınar Yayınları ile paylaşılmasına onay/));
  await press('Talebi gönder');
  expect(send).toHaveBeenCalledWith({ variables: { input: { bookId: 'b1', publisherId: 'p1', specs, priceTableVersion: 3, sampleChapterIds: ['c1', 'c2'], message: null, consent: { publisherId: 'p1', version: 'taslak-1' } } } });
  expect(onSent).toHaveBeenCalled();
});
test.each([[{ thresholdReached: false }, {}], [{}, { blockers: ['NOT_COMPLETED'] }]])('calculating stays possible when a request is not %#', async (publisher, extra) => {
  show(publisher, extra); await press('Tahmini tutarı hesapla');
  expect(screen.getByText('₺90.500,00')).toBeInTheDocument();
  expect(screen.queryByRole('form', { name: 'Teklif talebi' })).not.toBeInTheDocument();
});
test('without the package the card appears, also when only the server knows', async () => {
  rights = []; const { unmount } = show();
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('yanıtlamak ücretsizdir');
  unmount(); rights = undefined;
  calculate.mockResolvedValue({ error: refusal('ENTITLEMENT_REQUIRED', { entitlement: 'AUTHOR_PUBLISHER_REQUESTS', plans: ['AUTHOR', 'BUNDLE'] }) });
  show(); await press('Tahmini tutarı hesapla');
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Yazar ve Betik Yerlisi');
});
test('expired prices are explained with their date', async () => {
  calculate.mockResolvedValue({ error: refusal('PRICES_EXPIRED') }); show(); await press('Tahmini tutarı hesapla');
  expect(screen.getByRole('alert')).toHaveTextContent('1 Haziran 2027 günü doldu');
});
