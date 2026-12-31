import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';
import { useQuery, useMutation } from '@apollo/client';
import { useAuth } from '../../context/AuthContext';
import { PRINT_INTEREST } from '../../graphql/publishing';
import BookDetail from './index';
import { GET_BOOK_DETAIL } from '../../graphql/queries/book';
import { GET_COMMENTS_BY_BOOK_ID } from '../../graphql/queries/comment';
import { GET_BOOK_VIEWER } from '../../graphql/queries/user';
import { GET_QUOTES_BY_BOOK, GET_BOOK_TOP_QUOTES } from '../../graphql/queries/quote';
import { GET_SOCIAL_SHARE } from '../../graphql/socialShare';
import { UPDATE_BOOK_STATUS_MUTATION } from '../../graphql/mutations/book';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/Books/BookFollowButton', () => () => null);
jest.mock('../../components/Comments/CommentList', () => () => null);
jest.mock('../../components/Quote/QuoteCard', () => ({ quote }) => <p data-testid="quote-card">{quote.text}</p>);
jest.mock('../../components/Messaging/ShareModal', () => ({ __esModule: true, default: ({ attachedBookId, currentUserId }) => <div role="dialog" aria-label="Betik mesajı">{attachedBookId} / {currentUserId}</div> }));
jest.mock('@mui/icons-material', () => Object.fromEntries(['FlagOutlined', 'AddPhotoAlternate', 'ArrowBack', 'FavoriteBorder', 'Favorite', 'BookmarkBorder', 'Bookmark', 'MenuBook', 'InfoOutlined', 'Edit', 'Delete', 'CardGiftcard', 'Comment', 'CheckCircle', 'Error', 'Info', 'Close', 'Warning'].map(name => [name, () => null])));

const baseBook = { id: 'book-1', kind: 'DIGITAL', title: 'Paylaşılacak kitap', description: 'Kitabın tanıtım metni.', status: 'WRITING', authorId: 'author', author: { id: 'author', username: 'author', fullName: 'Yazar' }, chapters: [], likedBy: [], stats: { likes: 0 }, pageCount: 200, imageUrl: '', tags: [], commentCount: 0 };
let book, topQuotes;
beforeEach(() => {
  topQuotes = { top: { total: 0, items: [] }, all: { total: 0 } };
  book = baseBook;
  localStorage.clear();
  window.scrollTo = jest.fn();
  useAuth.mockReturnValue({ user: null });
  useQuery.mockImplementation((document, options) => {
    if (document === GET_BOOK_DETAIL) return { data: { getBookById: book }, loading: false, refetch: jest.fn() };
    if (document === GET_COMMENTS_BY_BOOK_ID) return { data: { getCommentsByBookId: [] }, refetch: jest.fn() };
    if (document === GET_QUOTES_BY_BOOK) return { data: { getQuotesByBook: [] }, refetch: jest.fn() };
    if (document === GET_BOOK_TOP_QUOTES) return { data: topQuotes, loading: false };
    if (document === GET_BOOK_VIEWER) return { data: { getUserById: { id: 'reader', role: 'USER', savedBooks: [] } } };
    return jest.requireActual('@apollo/client').useQuery(document, options);
  });
  useMutation.mockReturnValue([jest.fn().mockResolvedValue({ data: {} }), { loading: false }]);
  global.fetch = jest.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['photo'], { type: 'image/jpeg' }) });
  URL.createObjectURL = jest.fn().mockReturnValue('blob:book-share'); URL.revokeObjectURL = jest.fn();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: jest.fn().mockResolvedValue() } });
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
});

const show = (path = '/book-detail/book-1') => render(<MockedProvider addTypename={false} mocks={[{
  request: { query: GET_SOCIAL_SHARE, variables: { type: 'BOOK', id: 'book-1' } },
  result: { data: { getSocialShare: { type: 'BOOK', id: 'book-1', title: book.title, description: book.description, path: '/book-detail/book-1', imagePath: '/social-share/book.jpg', webOrigin: 'https://betik.example', card: { scene: 'kitap', heading: book.title, byline: 'Yazar', detail: '', text: '', username: null, imageUrl: null } } } },
}]}><MemoryRouter initialEntries={[path]}><Routes><Route path="/book-detail/:id" element={<BookDetail />} /><Route path="/kitap/:slug" element={<BookDetail resolvedId="book-1" />} /></Routes></MemoryRouter></MockedProvider>);

test('a readable book address queries comments and content with the resolved ID', () => {
  show('/kitap/roman-author');
  expect(screen.getByRole('button', { name: 'Kitabı paylaş' })).toBeInTheDocument();
  expect(useQuery).toHaveBeenCalledWith(GET_BOOK_DETAIL, expect.objectContaining({ variables: { id: 'book-1' } }));
  expect(useQuery).toHaveBeenCalledWith(GET_COMMENTS_BY_BOOK_ID, expect.objectContaining({ variables: { bookId: 'book-1' } }));
  expect(screen.getByRole('link', { name: 'Yazar' })).toHaveAttribute('href', '/yazar/author');
});

test('book detail uses the same compact likes as book cards', () => {
  book = { ...baseBook, stats: { likes: 21530 } };
  show();
  expect(screen.getByText('21,5 B')).toBeInTheDocument();
  expect(screen.getByTitle('21.530 beğeni')).toBeInTheDocument();
});

test('the draft author publishes from the publication box after confirming in a dialog', async () => {
  book = { ...baseBook, status: 'DRAFT', digitalStatus: 'DRAFT', chapters: [{ id: 'chapter', title: 'Bölüm', wordCount: 5 }] };
  useAuth.mockReturnValue({ user: { id: 'author' } });
  const publish = jest.fn().mockImplementation(async () => { book = { ...book, status: 'WRITING', digitalStatus: 'PUBLISHED' }; return { data: { updateBookStatus: book } }; });
  useMutation.mockImplementation(document => [document === UPDATE_BOOK_STATUS_MUTATION ? publish : jest.fn(), { loading: false }]);
  const confirm = jest.spyOn(window, 'confirm');
  show();
  const box = screen.getByRole('region', { name: 'Yayın yönetimi' });
  expect(box).toHaveTextContent('Kitabınız taslak; yalnızca siz görüyorsunuz');
  const button = within(box).getByRole('button', { name: 'Yayınla (Görünür Yap)' });
  // Yazmaya devam etmek açılış ekranındadır; okuma eylemleriyle aynı bölgede durur.
  expect(screen.getByRole('region', { name: 'Kitabın başlık sayfası' })).toContainElement(screen.getByRole('link', { name: 'Yazmaya Devam Et' }));
  fireEvent.click(button);
  const dialog = screen.getByRole('alertdialog', { name: 'Kitabı yayınla' });
  expect(publish).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Evet, yayınla' }));
  await waitFor(() => expect(publish).toHaveBeenCalledWith({ variables: { bookId: 'book-1', status: 'WRITING' } }));
  expect(await screen.findByText('Kitabınız yayınlandı ve okuyuculara açıldı.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Yayınla (Görünür Yap)' })).not.toBeInTheDocument();
  expect(confirm).not.toHaveBeenCalled();
});
test('cancelling the publish dialog changes nothing', () => {
  book = { ...baseBook, status: 'DRAFT', digitalStatus: 'DRAFT', chapters: [{ id: 'chapter', title: 'Bölüm', wordCount: 5 }] };
  useAuth.mockReturnValue({ user: { id: 'author' } });
  const publish = jest.fn();
  useMutation.mockImplementation(document => [document === UPDATE_BOOK_STATUS_MUTATION ? publish : jest.fn(), { loading: false }]);
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Yayınla (Görünür Yap)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(publish).not.toHaveBeenCalled();
});

test('a visitor cannot see author publication controls on a draft', () => {
  book = { ...baseBook, status: 'DRAFT' };
  show();
  expect(screen.queryByRole('button', { name: 'Yayınla (Görünür Yap)' })).not.toBeInTheDocument();
});

test('an author with no chapter content is sent to write instead of publishing', () => {
  useAuth.mockReturnValue({ user: { id: 'author' } });
  book = { ...baseBook, status: 'DRAFT', chapters: [{ id: 'empty', title: 'Boş bölüm', wordCount: 0 }] };
  show();
  expect(screen.queryByRole('button', { name: 'Yayınla (Görünür Yap)' })).not.toBeInTheDocument();
  const box = screen.getByRole('region', { name: 'Yayın yönetimi' });
  expect(box).toHaveTextContent('Yayınlamak için önce en az bir bölüme metin ekleyin.');
  expect(within(box).getByRole('link', { name: 'Bölüm yaz' })).toHaveAttribute('href', '/dashboard/book-1');
});

test.each([['Taslağa Çek', 'DRAFT'], ['Yazımı tamamlandı olarak işaretle', 'COMPLETED']])('published book detail exposes %s and sends the intended status', async (label, status) => {
  useAuth.mockReturnValue({ user: { id: 'author' } });
  book = { ...baseBook, chapters: [{ id: 'chapter', title: 'Bölüm', wordCount: 5 }] };
  const updateStatus = jest.fn().mockResolvedValue({ data: {} });
  useMutation.mockImplementation(document => [document === UPDATE_BOOK_STATUS_MUTATION ? updateStatus : jest.fn(), { loading: false }]);
  show();
  expect(screen.getByRole('region', { name: 'Yayın yönetimi' })).toContainElement(screen.getByRole('button', { name: label }));
  fireEvent.click(screen.getByRole('button', { name: label }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /^Evet/ }));
  await waitFor(() => expect(updateStatus).toHaveBeenCalledWith({ variables: { bookId: book.id, status } }));
});

test('completed books say so and offer the author nothing to pay for or apply to', () => {
  useAuth.mockReturnValue({ user: { id: 'author' } });
  book = { ...baseBook, status: 'COMPLETED', writingStatus: 'COMPLETED' };
  show();
  expect(screen.getByRole('region', { name: 'Yayın yönetimi' })).toHaveTextContent('Yazımı tamamlandı');
  expect(screen.queryByRole('button', { name: /tamamlandı olarak işaretle/ })).not.toBeInTheDocument();
  expect(screen.queryByText(/Destek|fon/i)).not.toBeInTheDocument();
});

test.each(['DIGITAL', 'PRINTED'])('%s book detail opens social/story options without copying a link on click', async kind => {
  book = { ...baseBook, kind, publicationStatus: 'APPROVED', printedAuthor: 'Yazar', publisher: 'Yayınevi', publicationYear: 2024 };
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Kitabı paylaş' }));
  expect(await screen.findByRole('dialog', { name: 'Paylaş' })).toBeInTheDocument();
  const whatsapp = await screen.findByRole('link', { name: 'WhatsApp' });
  expect(new URL(whatsapp.href).searchParams.get('text')).toContain('/share/book/book-1');
  expect(screen.getByRole('link', { name: 'Telegram' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'X’te paylaş' })).toBeInTheDocument();
  expect(await screen.findByRole('link', { name: 'Görseli indir' })).toHaveAttribute('download', 'betik-book-book-1.jpg');
  expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
});

test('book detail copies only when the copy option is selected', async () => {
  show(); fireEvent.click(screen.getByRole('button', { name: 'Kitabı paylaş' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Bağlantıyı kopyala' }));
  await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining('/share/book/book-1')));
});

test('signed-in readers can continue from book detail to Betik messaging with the same book', async () => {
  localStorage.setItem('userId', 'reader');
  useAuth.mockReturnValue({ user: { id: 'reader' } });
  show(); fireEvent.click(screen.getByRole('button', { name: 'Kitabı paylaş' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Betik’te mesajla gönder' }));
  expect(screen.getByRole('dialog', { name: 'Betik mesajı' })).toHaveTextContent('book-1 / reader');
  expect(screen.queryByRole('dialog', { name: 'Paylaş' })).not.toBeInTheDocument();
});

test('a book still being written is stamped as being written, never as published', () => {
  show();
  expect(screen.getByText('Yazılıyor')).toBeInTheDocument();
  expect(screen.queryByText('Yayında')).not.toBeInTheDocument();
  expect(screen.queryByText('Yayımlandı')).not.toBeInTheDocument();
});

test('the contents list is omitted when the book has no chapters', () => {
  show();
  expect(screen.queryByRole('heading', { name: 'İçindekiler' })).not.toBeInTheDocument();
});

test('the contents list shows five chapters and "Devamını gör" reveals five more at a time', () => {
  book = { ...baseBook, chapters: Array.from({ length: 12 }, (_, index) => ({ id: `c${index}`, title: `Bölüm ${index + 1}`, pageCount: 3, isHidden: false, canReadContent: true, accessStatus: 'READABLE' })) };
  show();
  const contents = screen.getByRole('region', { name: 'İçindekiler · 12 bölüm' });
  expect(within(contents).getAllByRole('listitem')).toHaveLength(5);
  fireEvent.click(within(contents).getByRole('button', { name: 'Devamını gör (+5)' }));
  expect(within(contents).getAllByRole('listitem')).toHaveLength(10);
  fireEvent.click(within(contents).getByRole('button', { name: 'Devamını gör (+2)' }));
  expect(within(contents).getAllByRole('listitem')).toHaveLength(12);
  expect(within(contents).queryByRole('button', { name: /Devamını gör/ })).not.toBeInTheDocument();
});

test('authors do not get a "Kapağı değiştir" control on the book page', () => {
  useAuth.mockReturnValue({ user: { id: 'author' } });
  book = { ...baseBook, status: 'WRITING', chapters: [{ id: 'c', title: 'Bölüm', wordCount: 5 }] };
  show();
  expect(screen.queryByText('Kapağı değiştir')).not.toBeInTheDocument();
});

test('the contents list marks restricted chapters with the reader labels', () => {
  book = { ...baseBook, chapters: [
    { id: 'c1', title: 'Açık bölüm', pageCount: 12, isHidden: false, canReadContent: true, accessStatus: 'READABLE' },
    { id: 'c2', title: 'Üyelik bölümü', pageCount: 0, isHidden: false, canReadContent: false, accessStatus: 'REGISTRATION_REQUIRED' },
    { id: 'c3', title: 'Gizli bölüm', pageCount: 4, isHidden: true, canReadContent: false, accessStatus: 'HIDDEN' },
  ] };
  show();
  const contents = screen.getByRole('region', { name: 'İçindekiler · 3 bölüm' });
  expect(within(contents).getAllByRole('listitem')).toHaveLength(3);
  expect(within(contents).getByText('12 s.')).toBeInTheDocument();
  expect(within(contents).queryByText('0 s.')).not.toBeInTheDocument();
  expect(within(contents).getByText('Ücretsiz üyelikle oku')).toBeInTheDocument();
  expect(within(contents).getByText('Okuyuculara kapalı')).toBeInTheDocument();
  expect(within(contents).getByRole('link', { name: /Açık bölüm/ })).toHaveAttribute('href', expect.stringContaining('?chapter=c1'));
});

test('without a wide-screen media match the cover page shows a flat cover image', () => {
  show();
  const coverPage = screen.getByTestId('detail-cover-page');
  expect(coverPage).not.toHaveClass('detail-cover-page--3d');
  expect(within(coverPage).getAllByRole('img', { name: baseBook.title })).toHaveLength(1);
});

test('wide screens put the CSS 3D book into the cover page instead of a second cover', () => {
  const original = window.matchMedia;
  window.matchMedia = jest.fn().mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() });
  try {
    show();
    const coverPage = screen.getByTestId('detail-cover-page');
    expect(coverPage).toHaveClass('detail-cover-page--3d');
    expect(within(coverPage).getAllByRole('img', { name: baseBook.title })).toHaveLength(1);
    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 768px)');
  } finally {
    window.matchMedia = original;
  }
});

test('the first screen carries the read and save actions with the blurb', () => {
  book = { ...baseBook, description: 'Kısa tanıtım.', publishDate: '2026-03-14T00:00:00.000Z' };
  show();
  const hero = screen.getByRole('region', { name: 'Kitabın başlık sayfası' });
  expect(within(hero).getByRole('link', { name: 'Kitabı Oku' })).toBeInTheDocument();
  expect(within(hero).queryByRole('link', { name: /Destek/ })).not.toBeInTheDocument();
  expect(within(hero).getByRole('button', { name: 'Beğen' })).toBeInTheDocument();
  // O4: the save button carries a visible word so it is not mistaken for comments.
  expect(within(hero).getByRole('button', { name: 'Kitaplığıma kaydet' })).toHaveTextContent('Kaydet');
  expect(within(hero).getByText('Kısa tanıtım.')).toBeInTheDocument();
  expect(within(hero).getByText('14 Mart 2026')).toBeInTheDocument();
  expect(within(hero).queryByRole('link', { name: 'Devamını oku' })).not.toBeInTheDocument();
});

test('a long blurb is clamped on the first screen and links to the full summary', () => {
  book = { ...baseBook, description: 'Uzun bir hikâye. '.repeat(30) };
  show();
  expect(screen.getByRole('link', { name: 'Devamını oku' })).toHaveAttribute('href', '#ozet');
  expect(screen.getByRole('heading', { name: 'Hikaye Özeti' })).toBeInTheDocument();
});

test('an unknown publish date is omitted instead of printing a placeholder', () => {
  book = { ...baseBook, publishDate: null };
  show();
  expect(screen.queryByText('Bilinmiyor')).not.toBeInTheDocument();
});

test('the book page shows its three most liked quotes and links to all of them', () => {
  topQuotes = { top: { total: 4, items: ['Bir', 'İki', 'Üç'].map((text, index) => ({ id: `q${index}`, text })) }, all: { total: 5 } };
  show();
  const section = screen.getByRole('region', { name: 'Alıntılar' });
  expect(within(section).getAllByTestId('quote-card').map(card => card.textContent)).toEqual(['Bir', 'İki', 'Üç']);
  expect(within(section).getByRole('link', { name: 'Tümünü gör (5)' })).toHaveAttribute('href', '/quotes/book/book-1');
  expect(useQuery).toHaveBeenCalledWith(GET_BOOK_TOP_QUOTES, expect.objectContaining({ variables: { bookId: 'book-1' } }));
});

test('a book without quotes invites the reader to add the first one', () => {
  show();
  const section = screen.getByRole('region', { name: 'Alıntılar' });
  expect(section).toHaveTextContent('Henüz alıntı yok.');
  expect(within(section).queryByRole('link', { name: /Tümünü gör/ })).not.toBeInTheDocument();
});

test('the chapter count appears beside the page count and in the contents heading', () => {
  book = { ...baseBook, chapters: [{ id: 'c1', title: 'Bir', wordCount: 5 }, { id: 'c2', title: 'İki', wordCount: 5 }] };
  show();
  expect(screen.getByRole('link', { name: '2' })).toHaveAttribute('href', '#icindekiler');
  expect(screen.getByRole('heading', { name: 'İçindekiler · 2 bölüm' })).toBeInTheDocument();
});

test('following the book has its own row under the reading actions', () => {
  show();
  expect(within(screen.getByRole('region', { name: 'Kitabın başlık sayfası' })).getByText('Yeni bölüm eklenince bildirim al.')).toBeInTheDocument();
});

test('a finished book asks about print above its contents, a book still being written does not', () => {
  book = { ...book, status: 'COMPLETED', digitalStatus: 'PUBLISHED', writingStatus: 'COMPLETED', chapters: [{ id: 'c1', title: 'Birinci' }] };
  const original = useQuery.getMockImplementation();
  useQuery.mockImplementation((document, options) => document === PRINT_INTEREST
    ? { data: { getBookById: { id: 'book-1', printInterest: { count: 3, mine: false } } } } : original(document, options));
  const view = show();
  const interest = screen.getByRole('button', { name: 'Basılmasını istiyorum' });
  const follows = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(screen.getByRole('heading', { name: 'Bu kitabın basılmasını istiyorum' })).toBeInTheDocument();
  expect(follows(screen.getByRole('button', { name: 'Beğen' }), interest)).toBe(true);
  expect(follows(interest, screen.getByRole('heading', { name: /İçindekiler/ }))).toBe(true);
  expect(screen.getByRole('button', { name: 'Takip etmek ne sağlar?' })).toHaveAccessibleDescription('Yeni bölüm eklenince bildirim al.');
  view.unmount();
  book = { ...book, status: 'WRITING', writingStatus: 'WRITING' };
  show();
  expect(screen.queryByRole('button', { name: 'Basılmasını istiyorum' })).not.toBeInTheDocument();
});
