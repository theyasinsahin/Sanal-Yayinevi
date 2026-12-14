import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import ReadingShelf from './index';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn() }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
jest.mock('../BookCard', () => ({ __esModule: true, default: ({ book }) => <span>{book.title}</span> }));

const shelf = (extra = {}) => ({ data: { getReadingShelf: { total: 2, page: 1, totalPages: 1, canView: true,
  items: [{ source: 'DIGITAL', at: '2026-01-05T00:00:00Z', book: { id: 'a', title: 'Dijital Kitap' } },
    { source: 'PRINTED', at: '2026-01-04T00:00:00Z', book: { id: 'b', title: 'Basılı Kitap' } }], ...extra } }, loading: false, refetch: jest.fn() });
const show = (props = { userId: 'me', shelf: 'FINISHED' }) => render(<MemoryRouter><ReadingShelf {...props} /></MemoryRouter>);
beforeEach(() => useQuery.mockReset());

test('the finished shelf mixes digital and printed books and tags the printed ones', () => {
  useQuery.mockReturnValue(shelf());
  show();
  expect(screen.getByText('2 kitap bitirildi.')).toBeInTheDocument();
  expect(screen.getByText('Dijital Kitap')).toBeInTheDocument();
  expect(screen.getByText('Basılı')).toBeInTheDocument();
  expect(useQuery).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ variables: { userId: 'me', shelf: 'FINISHED', page: 1 } }));
});

test('empty shelves talk to the owner and to visitors differently', () => {
  useQuery.mockReturnValue(shelf({ total: 0, items: [], totalPages: 0 }));
  const { unmount } = show({ userId: 'me', shelf: 'STARTED' });
  expect(screen.getByText('Henüz yarım bıraktığın bir kitap yok.')).toBeInTheDocument();
  unmount();
  show({ userId: 'someone', shelf: 'STARTED' });
  expect(screen.getByText('Henüz okumaya başlanmış bir kitap yok.')).toBeInTheDocument();
});

test('a hidden library shows a notice instead of books', () => {
  useQuery.mockReturnValue(shelf({ canView: false, items: [], total: 0 }));
  show({ userId: 'someone', shelf: 'STARTED' });
  expect(screen.getByText('Bu kullanıcının kitaplığı gizli.')).toBeInTheDocument();
});

test('paging asks for the next page', () => {
  useQuery.mockReturnValue(shelf({ totalPages: 3 }));
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Sonraki' }));
  expect(useQuery).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ variables: { userId: 'me', shelf: 'FINISHED', page: 2 } }));
});

test('a failed load offers a retry', () => {
  const refetch = jest.fn().mockResolvedValue({});
  useQuery.mockReturnValue({ data: undefined, loading: false, error: new Error('x'), refetch });
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Tekrar dene' }));
  expect(refetch).toHaveBeenCalled();
});
