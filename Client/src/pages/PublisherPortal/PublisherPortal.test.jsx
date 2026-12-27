import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import PublisherPortal from './index';
import { PUBLISHER_CATALOG } from '../../graphql/publisher';

jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
const book = { id: 'book', urlSlug: 'yeni-roman', title: 'Yeni Roman', imageUrl: '', authorName: 'İpek Yazar', writingStatus: 'COMPLETED', publishDate: '2026-11-01T12:00:00.000Z', hasManuscriptReview: false };
const variables = { page: 1, limit: 20, search: '' };
const catalog = (items = [book], extra = {}) => ({ items, total: items.length, page: 1, totalPages: items.length ? 1 : 0, refreshedAt: '2026-11-01T12:00:00.000Z', ...extra });
const response = (value = catalog(), args = {}, extra = {}) => ({ request: { query: PUBLISHER_CATALOG, variables: { ...variables, ...args } }, result: { data: { publisherCatalog: value } }, ...extra });
const show = mocks => render(<MockedProvider mocks={mocks} addTypename={false}><MemoryRouter><PublisherPortal /></MemoryRouter></MockedProvider>);

test('shows the book and its public link without any campaign figures', async () => {
  show([response()]);
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(await screen.findByRole('link', { name: 'Yeni Roman' })).toHaveAttribute('href', '/kitap/yeni-roman');
  expect(screen.getByText('İpek Yazar')).toBeInTheDocument();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(screen.queryByText(/₺|Destek|kampanya/i)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sonraki' })).toBeDisabled();
});

test('a search requests its own results and resets pagination', async () => {
  show([response(catalog([book], { total: 21, totalPages: 2 })), response(catalog([], { page: 2, total: 21, totalPages: 2 }), { page: 2 }),
    response(catalog(), { search: 'İpek' }), response(catalog([]), { search: 'Yok' })]);
  await screen.findByRole('link', { name: 'Yeni Roman' });
  fireEvent.click(screen.getByRole('button', { name: 'Sonraki' }));
  await screen.findByText('Sayfa 2 / 2');
  fireEvent.change(screen.getByLabelText('Kitap veya yazar ara'), { target: { value: '  İpek  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ara', exact: true }));
  await screen.findByText('Sayfa 1 / 1');
  fireEvent.change(screen.getByLabelText('Kitap veya yazar ara'), { target: { value: 'Yok' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ara', exact: true }));
  expect(await screen.findByText('Aramanıza uygun kitap bulunamadı.')).toBeInTheDocument();
});

test('manual refresh fetches the current list instead of displaying a cached one', async () => {
  show([response(), response(catalog([{ ...book, title: 'Yeni Ad' }]))]);
  await screen.findByRole('link', { name: 'Yeni Roman' });
  fireEvent.click(screen.getByRole('button', { name: 'Yenile' }));
  expect(await screen.findByRole('link', { name: 'Yeni Ad' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Yeni Roman' })).not.toBeInTheDocument();
});

test('a rejected refresh hides previously loaded data and supports retry', async () => {
  show([response(), { request: { query: PUBLISHER_CATALOG, variables }, error: new Error('Forbidden') }, response()]);
  await screen.findByRole('link', { name: 'Yeni Roman' });
  fireEvent.click(screen.getByRole('button', { name: 'Yenile' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Portal verileri alınamadı.');
  expect(screen.queryByRole('link', { name: 'Yeni Roman' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Tekrar dene' }));
  expect(await screen.findByRole('link', { name: 'Yeni Roman' })).toBeInTheDocument();
});

test('books without an address name use the legacy link', async () => {
  show([response(catalog([{ ...book, urlSlug: null }]))]);
  expect(await screen.findByRole('link', { name: 'Yeni Roman' })).toHaveAttribute('href', '/book-detail/book');
});

test('empty results can reset the search', async () => {
  show([response(catalog([])), response(catalog([]), { search: 'Metin' }), response()]);
  await screen.findByText('Aramanıza uygun kitap bulunamadı.');
  fireEvent.change(screen.getByLabelText('Kitap veya yazar ara'), { target: { value: 'Metin' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ara', exact: true }));
  await screen.findByText('Aramanıza uygun kitap bulunamadı.');
  fireEvent.click(screen.getByRole('button', { name: 'Aramayı temizle' }));
  expect(screen.getByLabelText('Kitap veya yazar ara')).toHaveValue('');
  expect(await screen.findByRole('link', { name: 'Yeni Roman' })).toBeInTheDocument();
});
