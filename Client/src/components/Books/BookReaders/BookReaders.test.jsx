import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import BookReaders from './index';
import { GET_BOOK_READERS } from '../../../graphql/readingShelf';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn() }));

const readers = (extra = {}) => ({ data: { bookReaderTotals: { total: extra.total ?? 3, finished: extra.finished ?? 1 }, getBookReaders: { total: 3, page: 1, totalPages: 1, items: [
  { id: '1', hidden: false, isCompleted: true, completedChapterCount: 5, lastReadAt: '2026-02-01T00:00:00Z', reader: { id: 'u1', username: 'ayse', fullName: 'Ayşe Okur' } },
  { id: '2', hidden: true, isCompleted: false, completedChapterCount: 2, lastReadAt: '2026-01-01T00:00:00Z', reader: null },
], ...extra } }, loading: false, refetch: jest.fn() });
const show = () => render(<MemoryRouter><BookReaders bookId="book" /></MemoryRouter>);
beforeEach(() => useQuery.mockReset());

test('shows the counter and keeps the list closed until asked', () => {
  useQuery.mockReturnValue(readers());
  show();
  const toggle = screen.getByRole('button', { name: /Okurlar/ });
  expect(toggle).toHaveTextContent('3 okur · 1 bitirdi');
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByText('Ayşe Okur')).not.toBeInTheDocument();
});

test('lists readers and keeps hidden ones anonymous', () => {
  useQuery.mockReturnValue(readers());
  show();
  fireEvent.click(screen.getByRole('button', { name: /Okurlar/ }));
  expect(screen.getByRole('link', { name: 'Ayşe Okur' })).toHaveAttribute('href', '/yazar/ayse');
  expect(screen.getByText('Gizli okur')).toBeInTheDocument();
  expect(screen.getByText(/Bitirdi · /)).toBeInTheDocument();
  expect(screen.getByText(/Okuyor · 2 bölüm · /)).toBeInTheDocument();
});

test('asks for the next page of readers', () => {
  useQuery.mockReturnValue(readers({ totalPages: 2 }));
  show();
  fireEvent.click(screen.getByRole('button', { name: /Okurlar/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Sonraki' }));
  expect(useQuery).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ variables: { bookId: 'book', page: 2 } }));
});

test('nothing is shown when the server refuses the list', () => {
  useQuery.mockReturnValue({ data: undefined, loading: false, error: new Error('forbidden') });
  const { container } = show();
  expect(container).toBeEmptyDOMElement();
});

test('an empty list says so', () => {
  useQuery.mockReturnValue(readers({ total: 0, finished: 0, items: [], totalPages: 0 }));
  show();
  fireEvent.click(screen.getByRole('button', { name: /Okurlar/ }));
  expect(screen.getByText('Henüz kimse bu kitabı okumaya başlamadı.')).toBeInTheDocument();
});

test('without the package the totals stay and the list explains itself', () => {
  const refusal = Object.assign(new Error('Bu özellik hesabında açık değil.'), { graphQLErrors: [{ extensions: { code: 'ENTITLEMENT_REQUIRED', entitlement: 'AUTHOR_NAMED_READERS', plans: ['AUTHOR', 'BUNDLE'] } }] });
  useQuery.mockImplementation(query => (query === GET_BOOK_READERS ? { data: undefined, loading: false, error: refusal, refetch: jest.fn() } : { data: { bookReaderTotals: { total: 12, finished: 4 } }, loading: false }));
  show();
  expect(screen.getByRole('button', { name: /Okurlar/ })).toHaveTextContent('12 okur · 4 bitirdi');
  fireEvent.click(screen.getByRole('button', { name: /Okurlar/ }));
  const card = screen.getByRole('complementary', { name: 'Paket gerekiyor' });
  expect(card).toHaveTextContent('Yazar ve Betik Yerlisi paketlerinde');
  expect(screen.getByRole('link', { name: 'Paketlere bak' })).toHaveAttribute('href', '/paketler');
});
