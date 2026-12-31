import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import BookCard from './index';
import { GET_BOOK_CARD } from '../../../graphql/queries/book';
jest.mock('@mui/icons-material', () => require('../../../../test-support/icons.cjs'));

jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
const book = { id: 'book', kind: 'DIGITAL', title: 'Forest', description: 'A book description', publicPath: '/kitap/forest', pageCount: 30, status: 'WRITING', author: { id: 'author', username: 'author', fullName: 'Author' }, stats: { likes: 2, views: 1500 } };
function Destination() { const location = useLocation(); return <h1>{location.pathname} {location.state?.catalogReturn}</h1>; }
const show = (props, mocks = []) => render(<MockedProvider mocks={mocks}><MemoryRouter initialEntries={['/feed?search=forest']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Routes><Route path="/feed" element={<BookCard {...props} />} /><Route path="/kitap/forest" element={<Destination />} /><Route path="/yazar/author" element={<Destination />} /></Routes></MemoryRouter></MockedProvider>);

test('large card metrics share Turkish abbreviations and retain their exact totals', () => {
  show({ book: { ...book, stats: { views: 21530, likes: 1000000000 }, commentCount: 999950 } });
  expect(screen.getByText('21,5 B')).toBeInTheDocument();
  expect(screen.getByText('1 Mn')).toBeInTheDocument();
  expect(screen.getByText('1 Mr')).toBeInTheDocument();
  expect(screen.getByTitle('21.530 görüntülenme')).toBeInTheDocument();
  expect(screen.getByTitle('999.950 yorum')).toBeInTheDocument();
});

test('opening a book preserves the originating catalog URL for return navigation', () => {
  show({ book }); fireEvent.click(screen.getByText('Forest'));
  expect(screen.getByRole('heading')).toHaveTextContent('/kitap/forest /feed?search=forest');
});
test('author links open the profile without also opening the book', () => {
  show({ book }); fireEvent.click(screen.getByRole('link', { name: 'Author' }));
  expect(screen.getByRole('heading')).toHaveTextContent('/yazar/author');
});
test('missing or failed cover images use the shared placeholder', () => {
  show({ book });
  const image = screen.getByRole('img', { name: 'Forest' });
  expect(image).toHaveAttribute('src', '/images/book-placeholder.webp');
  fireEvent.error(image);
  expect(image).toHaveAttribute('src', '/images/book-placeholder.webp');
});
test('metadata provides reading time and popularity while long descriptions are capped', () => {
  show({ book: { ...book, description: 'a'.repeat(150) } });
  expect(screen.getByText('~10 dk okuma')).toBeInTheDocument();
  expect(screen.getByText('Popüler')).toBeInTheDocument();
  expect(screen.getByText(`${'a'.repeat(120)}...`)).toBeInTheDocument();
});
test('status stamps follow the writing state and never claim a writing book is published', () => {
  const { rerender } = show({ book });
  expect(screen.getByText('Yazılıyor')).toBeInTheDocument();
  expect(screen.queryByText('Yayımlandı')).not.toBeInTheDocument();
  rerender(<MockedProvider mocks={[]}><MemoryRouter><BookCard book={{ ...book, status: 'FUNDING', stats: { views: 3 } }} /></MemoryRouter></MockedProvider>);
  expect(screen.getByText('Tamamlandı')).toBeInTheDocument();
  expect(screen.queryByText('Popüler')).not.toBeInTheDocument();
});
test('unresolved books render no broken card and skeletons render before data is available', () => {
  const { rerender } = render(<MockedProvider mocks={[]}><MemoryRouter><BookCard /></MemoryRouter></MockedProvider>);
  // Inspect structural markup that has no independent accessible control.
  // eslint-disable-next-line testing-library/no-node-access
  expect(document.querySelector('.book-card')).toBeNull();
  rerender(<MockedProvider mocks={[]}><MemoryRouter><BookCard skeleton /></MemoryRouter></MockedProvider>);
  // Inspect structural markup that has no independent accessible control.
  // eslint-disable-next-line testing-library/no-node-access
  expect(document.querySelector('.book-card.skeleton')).toBeInTheDocument();
});

test('cards loaded by ID show the same page without any money figures', async () => {
  show({ bookId: book.id }, [{ request: { query: GET_BOOK_CARD, variables: { id: book.id } }, result: { data: { getBookById: {
    ...book, __typename: 'Book', publishDate: null, imageUrl: '', printedAuthor: null, publisher: null, publicationYear: null, isbn: null,
    author: { ...book.author, profilePicture: '' }, format: null, genres: [], classificationTags: [], narrativeFeatures: [], targetAudience: null, contentWarnings: [], classificationStatus: 'NEEDS_REVIEW',
    commentCount: 0,
  } } } }]);
  expect(await screen.findByText(book.title)).toBeInTheDocument();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(screen.queryByText(/TL/)).not.toBeInTheDocument();
});
