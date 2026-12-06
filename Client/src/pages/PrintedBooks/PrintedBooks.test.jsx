import React from 'react';
import { GET_CLASSIFICATION_OPTIONS } from '../../graphql/classification';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter, useLocation } from 'react-router-dom';
import PrintedBooks from './index';
import ScrollToTop from '../../components/ScrollToTop';
import PrintedBookDetail from '../../components/Books/PrintedBookDetail';
import AdminPrintedBooks from '../Admin/PrintedBooks';
import { useAuth } from '../../context/AuthContext';
import { GET_PRINTED_BOOKS, GET_MY_PRINTED_SUBMISSIONS, LOOKUP_PRINTED_BOOK, SUBMIT_PRINTED_BOOK, REQUEST_BOOK_CLAIM, CREATE_PRINTED_QUOTE, GET_PRINTED_REVIEWS, REVIEW_PRINTED_BOOK, GET_PRINTED_EDIT_REVIEWS, REQUEST_PRINTED_BOOK_EDIT } from '../../graphql/printedBooks';
import { GET_QUOTES_BY_BOOK } from '../../graphql/queries/quote';

jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/Admin/AdminLayout', () => ({ __esModule: true, default: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/Quote/QuoteCard', () => ({ __esModule: true, default: ({ quote }) => <blockquote>{quote.text}</blockquote> }));
jest.mock('../../components/Comments/CommentList', () => ({ __esModule: true, default: () => <div>Comments list</div> }));
jest.mock('../../components/Books/PrintedReadingEditor', () => () => <section>Reading editor</section>);

const book = { id: 'printed', title: 'Raflardaki Kitap', printedAuthor: 'Bir Yazar', publisher: 'Yayınevi', publicationYear: 2020, isbn: '9780140328721', imageUrl: '', pageCount: 200, description: 'Basılı eser için uzun bir tanıtım metni.', kind: 'PRINTED', publicationStatus: 'APPROVED', authorId: null, author: null, canEditContent: false, purchaseUrl: 'https://example.test/buy', chapters: [], myClaim: null };
const catalog = books => ({ request: { query: GET_PRINTED_BOOKS, variables: { page: 1, pageSize: 12, search: '' } }, result: { data: { getPrintedBooks: { books, total: books.length, page: 1, totalPages: 1 } } } });
const mine = () => ({ request: { query: GET_MY_PRINTED_SUBMISSIONS }, result: { data: { getMyPrintedSubmissions: [] } } });
const quotes = () => ({ request: { query: GET_QUOTES_BY_BOOK, variables: { bookId: book.id } }, result: { data: { getQuotesByBook: [] } } });
const show = (element, mocks = []) => render(<MockedProvider mocks={mocks} addTypename={false}><MemoryRouter>{element}</MemoryRouter></MockedProvider>);
const detail = overrides => <PrintedBookDetail book={{ ...book, ...overrides }} comments={[]} currentUserId="reader" commentText="" onCommentChange={jest.fn()} onCommentSubmit={jest.fn()} refresh={jest.fn()} />;
beforeEach(() => { useAuth.mockReturnValue({ user: { id: 'reader' }, ensureSession: () => ({ id: 'reader' }) }); });

test('search updates for every character, deletion and clearing without submitting and resets pagination', async () => {
  useAuth.mockReturnValue({ user: null });
  window.scrollTo = jest.fn();
  const prefixes = ['E', 'Ey', 'Eyr', 'Eyrü', 'Eyrük', 'Eyrüki', 'Eyrükit', 'Eyrüki', ''];
  const response = (search, page, title) => ({
    request: { query: GET_PRINTED_BOOKS, variables: { search, page, pageSize: 12 } },
    result: { data: { getPrintedBooks: { books: [{ ...book, title }], total: 30, page, totalPages: 3 } } },
  });
  function Location() { return <output data-testid="catalog-location">{useLocation().search}</output>; }
  render(<MockedProvider addTypename={false} mocks={[
    response('', 3, 'İlk liste'),
    ...prefixes.map((search, index) => response(search, 1, `Sonuç ${index}`)),
  ]}><MemoryRouter initialEntries={['/printed-books?page=3&keep=value']}><ScrollToTop /><PrintedBooks /><Location /></MemoryRouter></MockedProvider>);
  await screen.findByRole('link', { name: /İlk liste/ });
  window.scrollTo.mockClear();
  const input = screen.getByRole('searchbox', { name: 'Kitap, yazar, yayınevi veya ISBN ara' });
  expect(screen.queryByRole('button', { name: 'Ara' })).not.toBeInTheDocument();
  for (const [index, search] of prefixes.entries()) {
    fireEvent.change(input, { target: { value: search } });
    await screen.findByRole('link', { name: `Sonuç ${index} — ${book.printedAuthor}` });
    expect(input).toHaveValue(search);
    const params = new URLSearchParams(screen.getByTestId('catalog-location').textContent);
    expect(params.get('page')).toBe('1');
    expect(params.get('keep')).toBe('value');
    expect(params.get('search')).toBe(search || null);
    expect(window.scrollTo).not.toHaveBeenCalled();
  }
});

test.each(['', 'https://example.test/cover.jpg'])('printed catalog shows only linked covers with an accessible book name (image: %s)', async imageUrl => {
  useAuth.mockReturnValue({ user: null });
  show(<PrintedBooks />, [catalog([{ ...book, imageUrl }])]);
  expect(await screen.findByRole('link', { name: `${book.title} — ${book.printedAuthor}` })).toHaveAttribute('href', '/book-detail/printed');
  expect(screen.queryByRole('heading', { name: book.title })).not.toBeInTheDocument();
  expect(screen.queryByText(book.printedAuthor)).not.toBeInTheDocument();
  expect(screen.queryByText('Kitabı incele')).not.toBeInTheDocument();
  const cover = screen.queryByRole('img', { name: `${book.title} kapağı` });
  expect(Boolean(cover)).toBe(Boolean(imageUrl));
  expect(cover?.getAttribute('src') || '').toBe(imageUrl);
  if (cover) fireEvent.error(cover);
  expect(screen.getByText(book.title)).toBeInTheDocument();
  expect(screen.queryByText(/Fonlama/)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Kitap eklemek için giriş yapın' })).toHaveAttribute('href', '/login');
  expect(screen.queryByRole('button', { name: /kitaplar$/ })).not.toBeInTheDocument();
});

test('side arrows preserve scroll and search params, retain books while loading and respect both page boundaries', async () => {
  useAuth.mockReturnValue({ user: null });
  window.scrollTo = jest.fn();
  const response = (page, delay = 0) => ({
    request: { query: GET_PRINTED_BOOKS, variables: { page, pageSize: 12, search: 'roman' } },
    delay,
    result: { data: { getPrintedBooks: {
      books: [{ ...book, id: `page-${page}`, title: `Sayfa ${page} kitabı` }],
      total: 13, page, totalPages: 2,
    } } },
  });
  function Location() { return <output data-testid="catalog-location">{useLocation().search}</output>; }
  render(<MockedProvider addTypename={false} mocks={[response(1), response(2, 80), response(1)]}>
    <MemoryRouter initialEntries={['/printed-books?page=1&search=roman&keep=value']}>
      <ScrollToTop /><PrintedBooks /><Location />
    </MemoryRouter>
  </MockedProvider>);
  await screen.findByRole('link', { name: /Sayfa 1 kitabı/ });
  const previous = screen.getByRole('button', { name: 'Önceki kitaplar' });
  const next = screen.getByRole('button', { name: 'Sonraki kitaplar' });
  expect(previous).toBeDisabled();
  expect(next).toBeEnabled();
  expect(next).toHaveAttribute('aria-controls', 'printed-book-list');
  window.scrollTo.mockClear();
  fireEvent.click(next);
  expect(screen.getByRole('link', { name: /Sayfa 1 kitabı/ })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Basılı kitap listesi' })).toHaveAttribute('aria-busy', 'true');
  expect(next).toBeDisabled();
  fireEvent.click(next);
  await screen.findByRole('link', { name: /Sayfa 2 kitabı/ });
  expect(next).toBeDisabled();
  expect(previous).toBeEnabled();
  expect(screen.getByTestId('catalog-location')).toHaveTextContent('?page=2&search=roman&keep=value');
  expect(window.scrollTo).not.toHaveBeenCalled();
  fireEvent.click(previous);
  await screen.findByRole('link', { name: /Sayfa 1 kitabı/ });
  await waitFor(() => expect(next).toBeEnabled());
  expect(previous).toBeDisabled();
  expect(screen.getByTestId('catalog-location')).toHaveTextContent('?page=1&search=roman&keep=value');
  expect(window.scrollTo).not.toHaveBeenCalled();
});

test('ISBN lookup fills metadata but preserves manual submission when the provider has no record', async () => {
  show(<PrintedBooks />, [catalog([]), mine(), { request: { query: LOOKUP_PRINTED_BOOK, variables: { isbn: book.isbn } }, result: { data: { lookupPrintedBook: { isbn: book.isbn, found: false, title: null, printedAuthor: null, publisher: null, publicationYear: null, pageCount: null, imageUrl: null } } } }]);
  fireEvent.click(screen.getByRole('button', { name: 'Basılı kitap ekle' }));
  fireEvent.change(screen.getByLabelText('ISBN (varsa)'), { target: { value: book.isbn } });
  fireEvent.click(screen.getByRole('button', { name: 'ISBN ile bul' }));
  expect(await screen.findByText(/elle girerek istek gönderebilirsiniz/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Betik onayına gönder' })).toBeEnabled();
});

test('losing the session closes the submission form and it stays closed after another login', async () => {
  const mocks = [catalog([]), mine(), mine()];
  const element = () => <MockedProvider mocks={mocks} addTypename={false}><MemoryRouter><PrintedBooks /></MemoryRouter></MockedProvider>;
  const view = render(element());
  fireEvent.click(screen.getByRole('button', { name: 'Basılı kitap ekle' }));
  expect(screen.getByRole('heading', { name: 'Basılı kitap ekleme isteği' })).toBeInTheDocument();
  useAuth.mockReturnValue({ user: null });
  view.rerender(element());
  expect(screen.queryByRole('heading', { name: 'Basılı kitap ekleme isteği' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Kitap eklemek için giriş yapın' })).toBeInTheDocument();
  useAuth.mockReturnValue({ user: { id: 'other' }, ensureSession: () => ({ id: 'other' }) });
  view.rerender(element());
  expect(screen.queryByRole('heading', { name: 'Basılı kitap ekleme isteği' })).not.toBeInTheDocument();
  await screen.findByText('Raflarımız ilk eserlerini bekliyor');
});

test('submission does not reach the server when credentials disappear just before sending', async () => {
  const ensureSession = jest.fn().mockReturnValue(null);
  useAuth.mockReturnValue({ user: { id: 'reader' }, ensureSession });
  show(<PrintedBooks />, [catalog([]), mine()]);
  fireEvent.click(screen.getByRole('button', { name: 'Basılı kitap ekle' }));
  fireEvent.submit(screen.getByRole('button', { name: 'Betik onayına gönder' }).form);
  expect(ensureSession).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await screen.findByText('Raflarımız ilk eserlerini bekliyor');
});

test('manual submissions are sent for review and do not appear as approved books immediately', async () => {
  const classification = { formatId: 'format', genreIds: ['topic'], tags: [], narrativeFeatureIds: [], targetAudienceId: null, contentWarningIds: [] };
  const input = { classification, isbn: '', title: book.title, printedAuthor: book.printedAuthor, publisher: book.publisher, publicationYear: 2020, pageCount: 200, description: book.description, imageUrl: '', purchaseUrl: '', publicationEvidenceUrl: 'https://example.test/catalog', originalTitle: '', translator: '', preparedBy: '', editionNumber: null, coverDesigner: '', pageDesigner: '', printingPlace: '' };
  const options = { request: { query: GET_CLASSIFICATION_OPTIONS }, result: { data: { getClassificationOptions: { formats: [{ id: 'format', slug: 'roman', name: 'Roman', isActive: true }], genres: [{ id: 'topic', slug: 'fantastik', name: 'Fantastik', group: 'FICTION', hexColor: '#666666', isActive: true }], narrativeFeatures: [], targetAudiences: [], contentWarnings: [] } } } };
  show(<PrintedBooks />, [options, catalog([]), mine(), mine(), { request: { query: SUBMIT_PRINTED_BOOK, variables: { input } }, result: { data: { submitPrintedBook: { id: 'pending', title: book.title, publicationStatus: 'PENDING' } } } }]);
  fireEvent.click(screen.getByRole('button', { name: 'Basılı kitap ekle' }));
  await screen.findByLabelText('Fantastik');
  fireEvent.change(screen.getByLabelText('Eser biçimi *'), { target: { value: 'format' } });
  fireEvent.click(screen.getByLabelText('Fantastik'));
  for (const [label, value] of [['Kitap adı', book.title], ['Kitapta yazan yazar adı', book.printedAuthor], ['Yayınevi / Basım adı', book.publisher], ['Bu baskının yılı', '2020'], ['Basılı sayfa sayısı', '200'], ['Kitap tanıtımı', book.description], ['Baskıyı doğrulayan yayınevi veya katalog bağlantısı', input.publicationEvidenceUrl]]) {
    fireEvent.change(screen.getByLabelText(new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Betik onayına gönder' }));
  expect(await screen.findByText(/İsteğiniz Betik'e iletildi/)).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: book.title })).not.toBeInTheDocument();
});

test('printed details allow discussion but withhold all author editing before claim approval', async () => {
  show(detail(), [quotes()]);
  expect(screen.queryByRole('link', { name: 'Bölüm ekle / düzenle' })).not.toBeInTheDocument();
  expect(screen.getByText(/Hak talebinde bulunun/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Yorum gönder' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Satın alma sayfası/ })).toHaveAttribute('rel', 'noopener noreferrer');
  expect(await screen.findByText('Bu kitaptan henüz bir alıntı paylaşılmadı.')).toBeInTheDocument();
});

test('pending submissions have neither public discussion nor claim/edit controls', () => {
  show(detail({ publicationStatus: 'PENDING' }));
  expect(screen.getByRole('status')).toHaveTextContent('incelemesinde');
  expect(screen.queryByText('Okur yorumları')).not.toBeInTheDocument();
  expect(screen.queryByText(/Hak talebinde bulunun/)).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Satın alma/ })).not.toBeInTheDocument();
});

test('pending rights claims show their status instead of offering duplicate submission', async () => {
  show(detail({ myClaim: { id: 'claim', status: 'PENDING', reviewNote: '' } }), [quotes()]);
  expect(screen.getByText(/Yazar hak talebiniz inceleniyor/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Hak talebini gönder' })).not.toBeInTheDocument();
  await screen.findByText('Bu kitaptan henüz bir alıntı paylaşılmadı.');
});

test('approved author access exposes the chapter editor while retaining the print interface', async () => {
  show(detail({ authorId: 'reader', author: { id: 'reader', username: 'onayli-yazar', fullName: 'Onaylı Yazar' }, canEditContent: true }), [quotes()]);
  expect(screen.getByRole('link', { name: 'Bölüm ekle / düzenle' })).toHaveAttribute('href', '/dashboard/printed');
  expect(screen.getByRole('link', { name: 'Onaylı Yazar' })).toHaveAttribute('href', '/yazar/onayli-yazar');
  expect(screen.queryByText(/Hak talebinde bulunun/)).not.toBeInTheDocument();
  expect(screen.getByText('Basılı eser')).toBeInTheDocument();
  await screen.findByText('Bu kitaptan henüz bir alıntı paylaşılmadı.');
});

test('a reader can propose a printed book correction while published details remain visible', async () => {
  const reason = 'Çevirmen bilgisi yayınevi künyesinde yer alıyor.';
  const refresh = jest.fn();
  show(<PrintedBookDetail book={book} comments={[]} refresh={refresh} />, [quotes(), { request: { query: REQUEST_PRINTED_BOOK_EDIT, variables: { bookId: book.id, input: { translator: 'Yeni Çevirmen' }, reason } }, result: { data: { requestPrintedBookEdit: { id: 'edit', status: 'PENDING', reviewNote: '' } } } }]);
  fireEvent.click(screen.getByText('Kitap bilgilerinde düzeltme öner'));
  fireEvent.change(screen.getByLabelText(/Çeviren \(isteğe bağlı\)/), { target: { value: 'Yeni Çevirmen' } });
  fireEvent.change(screen.getByLabelText(/Düzeltme gerekçesi/), { target: { value: reason } });
  fireEvent.click(screen.getByRole('button', { name: 'Düzenleme isteği gönder', hidden: true }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(screen.getByText('Bilgi düzenleme isteğiniz inceleniyor.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: book.title })).toBeInTheDocument();
});

test.each([null, { id: 'reader' }])('approved authors are linked publicly without granting visitors editing or new claims (viewer: %p)', async user => {
  useAuth.mockReturnValue({ user });
  show(detail({ authorId: 'verified-author', author: { id: 'verified-author', username: 'onayli-yazar', fullName: 'Onaylı Yazar' } }), [quotes()]);
  expect(screen.getByText(/Betik'te onaylanan yazar:/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Onaylı Yazar' })).toHaveAttribute('href', '/yazar/onayli-yazar');
  expect(screen.getByText(book.printedAuthor)).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Bölüm ekle / düzenle' })).not.toBeInTheDocument();
  expect(screen.queryByText(/Hak talebinde bulunun/)).not.toBeInTheDocument();
  await screen.findByText('Bu kitaptan henüz bir alıntı paylaşılmadı.');
});

test('claim evidence is submitted without granting content access locally', async () => {
  const evidence = 'Kitabın yazarı ve dijital yayın haklarının sahibiyim.';
  const refresh = jest.fn();
  show(<PrintedBookDetail book={book} comments={[]} refresh={refresh} />, [quotes(), { request: { query: REQUEST_BOOK_CLAIM, variables: { bookId: book.id, evidence, evidenceUrl: '' } }, result: { data: { requestBookClaim: { id: 'claim', status: 'PENDING', reviewNote: '' } } } }]);
  fireEvent.change(screen.getByLabelText(/Hak talebi açıklaması/), { target: { value: evidence } });
  fireEvent.click(screen.getByRole('button', { name: 'Hak talebini gönder', hidden: true }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(screen.queryByRole('link', { name: 'Bölüm ekle / düzenle' })).not.toBeInTheDocument();
});

test.each(['PUBLIC', 'PRIVATE'])('printed quote posts the source page with %s visibility without inventing a chapter', async visibility => {
  const text = 'Kitaptan paylaşılacak kısa bir alıntı.';
  show(detail(), [quotes(), quotes(), { request: { query: CREATE_PRINTED_QUOTE, variables: { bookId: book.id, text, pageNumber: 12, note: '', isSpoiler: false, visibility } }, result: { data: { createQuote: { id: 'quote', text, pageNumber: 12, visibility } } } }]);
  fireEvent.change(screen.getByLabelText(/Kısa alıntı/), { target: { value: text } });
  fireEvent.change(screen.getByLabelText(/Basılı kitaptaki sayfa numarası/), { target: { value: '12' } });
  fireEvent.change(screen.getByLabelText('Alıntı görünürlüğü'), { target: { value: visibility } });
  fireEvent.click(screen.getByRole('button', { name: visibility === 'PRIVATE' ? 'Özel olarak kaydet' : 'Alıntıyı paylaş', hidden: true }));
  expect(await screen.findByText(visibility === 'PRIVATE' ? 'Alıntınız yalnızca sizin görebileceğiniz şekilde kaydedildi.' : 'Alıntınız paylaşıldı.')).toBeInTheDocument();
});

test('admin review requires a rejection reason and approval removes the pending item after refetch', async () => {
  const pending = { ...book, submittedBy: { id: 'reader', username: 'reader', fullName: 'Reader' }, publicationEvidenceUrl: 'https://example.test/evidence' };
  const reviews = value => ({ request: { query: GET_PRINTED_REVIEWS }, result: { data: { getPrintedBookReviews: value, getBookClaimReviews: [] } } });
  show(<AdminPrintedBooks />, [reviews([pending]), reviews([]), { request: { query: GET_PRINTED_EDIT_REVIEWS }, result: { data: { getPrintedBookEditReviews: [] } } }, { request: { query: REVIEW_PRINTED_BOOK, variables: { bookId: book.id, approve: true, note: '' } }, result: { data: { reviewPrintedBook: { id: book.id, publicationStatus: 'APPROVED', reviewNote: '' } } } }]);
  fireEvent.click(await screen.findByRole('button', { name: 'Reddet' }));
  expect(screen.getByRole('alert')).toHaveTextContent('gerekçe');
  fireEvent.click(screen.getByRole('button', { name: 'Onayla' }));
  expect(await screen.findByText('Bekleyen kitap isteği yok.')).toBeInTheDocument();
});

describe('the catalog always shows exactly two rows per page', () => {
  // jsdom matchMedia sunmaz: min-width sorgularına yanıt veren, genişliği sonradan değiştirilebilen bir ekran taklidi.
  let width, listeners;
  const setViewport = value => {
    width = value; listeners = new Set();
    window.matchMedia = query => ({
      get matches() { return width >= Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? Infinity); },
      addEventListener: (_type, listener) => listeners.add(listener),
      removeEventListener: (_type, listener) => listeners.delete(listener),
    });
  };
  afterEach(() => { delete window.matchMedia; });
  const page = (size, current = 1, count = 1) => ({
    request: { query: GET_PRINTED_BOOKS, variables: { page: current, pageSize: size, search: '' } },
    result: { data: { getPrintedBooks: { books: Array.from({ length: count }, (_, index) => ({ ...book, id: `p${current}-${index}`, title: `Kitap ${current}-${index}` })), total: 40, page: current, totalPages: 4 } } },
  });
  // eslint-disable-next-line testing-library/no-node-access
  const grid = () => document.getElementById('printed-book-list');

  test.each([
    [1440, 6, 12], [1000, 5, 10], [800, 4, 8], [700, 3, 6], [390, 2, 4],
  ])('at %ipx the grid has %i columns and requests a page of %i books (2 rows)', async (viewport, columns, size) => {
    useAuth.mockReturnValue({ user: null });
    setViewport(viewport);
    show(<PrintedBooks />, [page(size, 1, size)]);
    await screen.findByRole('link', { name: /Kitap 1-0/ });
    expect(grid().style.getPropertyValue('--printed-columns')).toBe(String(columns));
    expect(size / columns).toBe(2);
    // eslint-disable-next-line testing-library/no-node-access
    expect(grid().children).toHaveLength(size);
  });

  test('a short page keeps the two-row footprint with invisible spacers so the arrows do not jump', async () => {
    useAuth.mockReturnValue({ user: null });
    setViewport(1000);
    show(<PrintedBooks />, [page(10, 1, 3)]);
    await screen.findByRole('link', { name: /Kitap 1-0/ });
    // eslint-disable-next-line testing-library/no-node-access
    expect(grid().children).toHaveLength(10);
    // eslint-disable-next-line testing-library/no-node-access
    expect(grid().querySelectorAll('.printed-grid-spacer')).toHaveLength(7);
  });

  test('resizing to a different column count returns to the first page', async () => {
    useAuth.mockReturnValue({ user: null });
    setViewport(1440);
    function Location() { return <output data-testid="catalog-location">{useLocation().search}</output>; }
    render(<MockedProvider addTypename={false} mocks={[{ ...page(12, 3, 12), request: { query: GET_PRINTED_BOOKS, variables: { page: 3, pageSize: 12, search: '' } } }, page(8, 1, 8)]}>
      <MemoryRouter initialEntries={['/printed-books?page=3']}><PrintedBooks /><Location /></MemoryRouter>
    </MockedProvider>);
    await screen.findByRole('link', { name: /Kitap 3-0/ });
    act(() => { width = 800; listeners.forEach(listener => listener()); });
    await screen.findByRole('link', { name: /Kitap 1-0/ });
    expect(screen.getByTestId('catalog-location')).toHaveTextContent('page=1');
    expect(grid().style.getPropertyValue('--printed-columns')).toBe('4');
  });
});
