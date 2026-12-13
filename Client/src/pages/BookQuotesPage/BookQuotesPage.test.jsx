import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import BookQuotesPage from './index';
import { GET_BOOK_QUOTES } from '../../graphql/queries/quote';
import { GET_BOOK_CARD } from '../../graphql/queries/book';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn() }));
jest.mock('@mui/icons-material', () => require('../../../test-support/icons.cjs'));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/Quote/QuoteCard', () => ({ quote }) => <p data-testid="quote-card">{quote.text}</p>);

let page, fetchMore;
beforeEach(() => {
  page = { total: 3, items: [{ id: 'a', text: 'Birinci' }, { id: 'b', text: 'İkinci' }] };
  fetchMore = jest.fn().mockResolvedValue({});
  useQuery.mockImplementation(document => document === GET_BOOK_CARD
    ? { data: { getBookById: { id: 'book', title: 'Deniz Feneri', publicPath: '/kitap/deniz-feneri' } } }
    : { data: { getBookQuotes: page }, loading: false, fetchMore, refetch: jest.fn() });
});
const show = () => render(<MemoryRouter initialEntries={['/quotes/book/book']}><Routes><Route path="/quotes/book/:bookId" element={<BookQuotesPage />} /></Routes></MemoryRouter>);

test('lists a book\'s public quotes, most liked first, with a way back to the book', () => {
  show();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Deniz Feneri alıntıları');
  expect(screen.getByText('3 herkese açık alıntı')).toBeInTheDocument();
  expect(screen.getAllByTestId('quote-card').map(card => card.textContent)).toEqual(['Birinci', 'İkinci']);
  expect(screen.getByRole('link', { name: /Kitaba dön/ })).toHaveAttribute('href', '/kitap/deniz-feneri');
  expect(useQuery).toHaveBeenCalledWith(GET_BOOK_QUOTES, expect.objectContaining({ variables: { bookId: 'book', limit: 20, offset: 0, sortBy: 'popular' } }));
});

test('switching to newest refetches with the new order and more quotes load after the current ones', async () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: /En yeni/ }));
  expect(screen.getByRole('button', { name: /En yeni/ })).toHaveAttribute('aria-pressed', 'true');
  expect(useQuery).toHaveBeenLastCalledWith(GET_BOOK_QUOTES, expect.objectContaining({ variables: expect.objectContaining({ sortBy: 'newest' }) }));
  fireEvent.click(screen.getByRole('button', { name: 'Daha fazla alıntı' }));
  await waitFor(() => expect(fetchMore).toHaveBeenCalledWith(expect.objectContaining({ variables: { offset: 2 } })));
  const { updateQuery } = fetchMore.mock.calls[0][0];
  const merged = updateQuery({ getBookQuotes: page }, { fetchMoreResult: { getBookQuotes: { total: 3, items: [{ id: 'b', text: 'İkinci' }, { id: 'c', text: 'Üçüncü' }] } } });
  expect(merged.getBookQuotes.items.map(item => item.id)).toEqual(['a', 'b', 'c']);
});

test('an empty list says so and offers no load-more button', () => {
  page = { total: 0, items: [] };
  show();
  expect(screen.getByText('Bu kitaptan henüz herkese açık alıntı yok.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Daha fazla alıntı' })).not.toBeInTheDocument();
});
