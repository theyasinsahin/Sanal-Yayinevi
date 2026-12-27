import React from 'react';
import 'whatwg-fetch';
import { act, fireEvent, render, screen, cleanup, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import BookDashboard from './index';
import { UPDATE_BOOK_STATUS_MUTATION } from '../../graphql/mutations/book';
import { CREATE_CHAPTER_MUTATION, UPDATE_CHAPTER_MUTATION, SET_CHAPTER_VISIBILITY } from '../../graphql/mutations/chapter';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
jest.mock('@mui/icons-material', () => {
  const icon = () => null;
  return Object.fromEntries(['AddPhotoAlternate', 'Add', 'Save', 'FolderOpen', 'MenuOpen', 'Close', 'Visibility', 'VisibilityOff', 'Delete', 'ArrowBack', 'Home', 'CheckCircle', 'Error', 'Info', 'Warning', 'ExpandLess', 'ExpandMore', 'Lock'].map(name => [name, icon]));
});
jest.mock('react-quill', () => function Editor({ value, onChange, readOnly }) {
  return <textarea aria-label="Editor" value={value} readOnly={readOnly} onChange={event => onChange(event.target.value, {}, 'user')} />;
});
jest.mock('../../utils/htmlPageSplitter', () => ({ parseContentToPages: content => Array(content ? 3 : 0).fill('page') }));
jest.mock('../../components/ReaderInsights', () => ({ __esModule: true, default: ({ bookId }) => <div>Okurlar: {bookId}</div> }));
jest.mock('../../components/BookExport', () => ({ __esModule: true, default: ({ book }) => <div>Dosyalar: {book.id}</div> }));
jest.mock('../../components/ManuscriptReview', () => ({ __esModule: true, default: ({ bookId }) => <div>Rapor: {bookId}</div> }));

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const settle = async () => { await act(async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); }); };
const edit = value => fireEvent.change(screen.getByLabelText('Editor'), { target: { value } });
// Publication changes are confirmed in the site's dialog instead of window.confirm.
const confirmDialog = () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /^Evet/ }));

describe('book editor autosave integration', () => {
  let book, save, add, remove, status, visibility, router;
  beforeEach(() => {
    jest.useFakeTimers();
    window.scrollTo = jest.fn();
    localStorage.removeItem('betik:dashboard-panels');
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    book = { id: 'book', title: 'Book', status: 'DRAFT', chapters: [
      { id: 'a', title: 'First', content: 'original', pageCount: 1 },
      { id: 'b', title: 'Second', content: 'other', pageCount: 2 },
    ] };
    save = jest.fn().mockResolvedValue({ data: { updateChapter: { id: 'a', pageCount: 3 } } });
    add = jest.fn().mockResolvedValue({ data: {} });
    remove = jest.fn().mockResolvedValue({ data: {} });
    status = jest.fn().mockResolvedValue({ data: {} });
    visibility = jest.fn().mockImplementation(async ({ variables }) => {
      book = { ...book, chapters: book.chapters.map(chapter => chapter.id === variables.chapterId ? { ...chapter, isHidden: variables.isHidden } : chapter) };
      return { data: { updateChapter: { id: variables.chapterId, isHidden: variables.isHidden } } };
    });
    useQuery.mockImplementation(() => ({ data: { getBookById: book }, loading: false }));
    useMutation.mockImplementation(document => [document === SET_CHAPTER_VISIBILITY ? visibility : document === UPDATE_CHAPTER_MUTATION ? save : document === UPDATE_BOOK_STATUS_MUTATION ? status : document === CREATE_CHAPTER_MUTATION ? add : remove, { loading: false }]);
    router = createMemoryRouter([
      { path: '/write/:bookId', element: <BookDashboard /> },
      { path: '/profile', element: <div>Profile destination</div> },
      { path: '/book-reader/:bookId', element: <div>Reader destination</div> },
      { path: '/', element: <div>Home destination</div> },
      { path: '/book-detail/:id', element: <div>Book page destination</div> },
    ], { initialEntries: ['/write/book'] });
  });
  afterEach(async () => { cleanup(); await settle(); router.dispose(); jest.restoreAllMocks(); jest.useRealTimers(); });

  test('opening the reader insights stores the text first and a chapter leads back to the editor', async () => {
    render(<RouterProvider router={router} />); await settle();
    edit('changed');
    fireEvent.click(screen.getByRole('button', { name: 'Okur Analizi' })); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Okurlar: book')).toBeInTheDocument();
    expect(screen.queryByLabelText('Editor')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('First'));
    expect(screen.getByLabelText('Editor')).toHaveValue('changed');
  });

  test('a link to the pre-assessment opens that panel', async () => {
    render(<RouterProvider router={router} />); await settle();
    await act(async () => { await router.navigate('/write/book?panel=review'); });
    expect(await screen.findByText('Rapor: book')).toBeInTheDocument();
  });

  test('only a hidden chapter of a published book can get a publication time', async () => {
    book = { ...book, status: 'WRITING', digitalStatus: 'PUBLISHED', chapters: [book.chapters[0], { ...book.chapters[1], isHidden: true, scheduleState: 'SCHEDULED', publishAt: '2027-01-03T17:00:00.000Z' }] };
    const { unmount } = render(<RouterProvider router={router} />); await settle();
    expect(screen.queryByRole('region', { name: 'Zamanlı yayın' })).not.toBeInTheDocument();
    expect(screen.getByText('Planlı')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Second')); await settle();
    expect(screen.getByRole('region', { name: 'Zamanlı yayın' })).toHaveTextContent('kendiliğinden yayınlanacak');
    fireEvent.click(screen.getByRole('button', { name: 'Dışa Aktar' })); await settle();
    expect(await screen.findByText('Dosyalar: book')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Kitap ayarları'));
    expect(screen.getByRole('link', { name: 'Beta okur odası aç' })).toHaveAttribute('href', '/odalar?yeni=beta');
    unmount(); book = { ...book, status: 'DRAFT', digitalStatus: 'DRAFT' };
    render(<RouterProvider router={router} />); await settle();
    fireEvent.click(screen.getByText('Second')); await settle();
    expect(screen.queryByRole('region', { name: 'Zamanlı yayın' })).not.toBeInTheDocument();
  });

  test('hiding a chapter waits for pending text to save and preserves the editor draft', async () => {
    const pending = deferred(); save.mockReturnValueOnce(pending.promise);
    render(<RouterProvider router={router} />);
    edit('private draft');
    fireEvent.click(screen.getByLabelText('Bölüm işlemleri'));
    fireEvent.click(screen.getByRole('button', { name: 'Okuyuculardan gizle' }));
    expect(save).toHaveBeenCalled();
    expect(visibility).not.toHaveBeenCalled();
    pending.resolve({ data: { updateChapter: { id: 'a', pageCount: 3 } } });
    await settle();
    expect(visibility).toHaveBeenCalledWith({ variables: { chapterId: 'a', isHidden: true } });
    expect(screen.getByLabelText('Editor')).toHaveValue('private draft');
    fireEvent.click(screen.getByLabelText('Bölüm işlemleri'));
    expect(screen.getByRole('button', { name: 'Okuyuculara aç' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('new chapters can be created hidden before any content is written', async () => {
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Yeni bölümü gizli oluştur' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yeni bölüm ekle' }));
    await settle();
    expect(add).toHaveBeenCalledWith({ variables: { bookId: 'book', title: '3. Bölüm', content: '', userId: 'owner', isHidden: true } });
  });

  test('a new chapter opens at once with its numbered title selected for typing', async () => {
    add.mockImplementation(async () => {
      book = { ...book, chapters: [...book.chapters, { id: 'c', title: '3. Bölüm', content: '', pageCount: 0 }] };
      return { data: { createChapter: { id: 'c', title: '3. Bölüm' } } };
    });
    const { rerender } = render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole('button', { name: 'Yeni bölüm ekle' }));
    await settle();
    rerender(<RouterProvider router={router} />); await settle();
    const title = screen.getByLabelText('Bölüm başlığı');
    expect(title).toHaveValue('3. Bölüm');
    expect(title).toHaveFocus();
    expect(screen.getByLabelText('Editor')).toHaveValue('');
  });

  test('the chapter title is edited above the text and saved when leaving the field', async () => {
    render(<RouterProvider router={router} />);
    const title = screen.getByLabelText('Bölüm başlığı');
    expect(title).toHaveValue('First');
    expect(title).toHaveAttribute('placeholder', 'Bölüm başlığı, ör. 1. Bölüm');
    fireEvent.change(title, { target: { value: '  Yeni   başlık ' } });
    fireEvent.blur(title); await settle();
    expect(save).toHaveBeenCalledWith({ variables: { chapterId: 'a', title: 'Yeni başlık', pageCount: 3 } });
    fireEvent.change(title, { target: { value: '   ' } });
    fireEvent.blur(title); await settle();
    expect(title).toHaveValue('First');
    expect(save).toHaveBeenCalledTimes(1);
  });

  test('every chapter row has an always visible eye button for reader visibility', async () => {
    render(<RouterProvider router={router} />);
    const eye = screen.getByRole('button', { name: 'Second bölümünü okuyuculardan gizle' });
    expect(eye).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(eye); await settle();
    expect(visibility).toHaveBeenCalledWith({ variables: { chapterId: 'b', isHidden: true } });
    // The selected chapter does not change when another row's eye is used.
    expect(screen.getByLabelText('Bölüm başlığı')).toHaveValue('First');
  });

  test('the writing desk links back to the home page and to the book', () => {
    render(<RouterProvider router={router} />);
    const nav = screen.getByRole('navigation', { name: 'Yazı masası gezinmesi' });
    expect(within(nav).getByRole('link', { name: /Ana sayfa/ })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: 'Betik ana sayfa' })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: /Kitabıma dön/ })).toHaveAttribute('href', '/book-detail/book');
  });

  test('the chapter panel width is adjustable from the keyboard and remembered', () => {
    localStorage.clear();
    const { unmount } = render(<RouterProvider router={router} />);
    const handle = screen.getByRole('separator', { name: 'Bölüm panelinin genişliği' });
    expect(handle).toHaveAttribute('aria-valuenow', '300');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(handle).toHaveAttribute('aria-valuenow', '316');
    fireEvent.keyDown(handle, { key: 'End' });
    expect(handle).toHaveAttribute('aria-valuenow', '480');
    unmount();
    render(<RouterProvider router={router} />);
    expect(screen.getByRole('separator', { name: 'Bölüm panelinin genişliği' })).toHaveAttribute('aria-valuenow', '480');
    localStorage.clear();
  });

  test('first user change autosaves and the manual button retains its layout class', async () => {
    render(<RouterProvider router={router} />);
    const button = screen.getByRole('button', { name: 'Bölümü kaydet' });
    expect(button).toHaveClass('dashboard-save-button');
    expect(button).toBeDisabled();
    edit('new text');
    expect(button).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('Otomatik kayıt');
    await act(async () => { jest.advanceTimersByTime(1500); });
    expect(save).toHaveBeenCalledWith({ variables: { chapterId: 'a', content: 'new text', pageCount: 3 } });
    expect(screen.getByRole('status')).toHaveTextContent('Kaydedildi');
  });

  test('manual save bypasses the debounce', async () => {
    render(<RouterProvider router={router} />);
    edit('manual');
    fireEvent.click(screen.getByRole('button', { name: 'Bölümü kaydet' }));
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].variables.content).toBe('manual');
  });

  test('switching chapters waits for the previous text to finish saving', async () => {
    const pending = deferred(); save.mockReturnValueOnce(pending.promise);
    render(<RouterProvider router={router} />);
    edit('first draft'); fireEvent.click(screen.getByText('Second'));
    expect(screen.getByLabelText('Editor')).toHaveValue('first draft');
    expect(screen.getByLabelText('Editor')).toHaveAttribute('readonly');
    await act(async () => pending.resolve({ data: { updateChapter: { pageCount: 3 } } }));
    expect(screen.getByLabelText('Editor')).toHaveValue('other');
    edit('second draft');
    await act(async () => { jest.advanceTimersByTime(1500); });
    expect(save.mock.calls.map(([call]) => call.variables.chapterId)).toEqual(['a', 'b']);
  });

  test('failed autosave preserves the text, blocks chapter switching and permits retry', async () => {
    save.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'));
    render(<RouterProvider router={router} />);
    edit('keep me');
    await act(async () => { jest.advanceTimersByTime(1500); });
    expect(screen.getByRole('alert')).toHaveTextContent('Kaydedilemedi');
    fireEvent.click(screen.getByText('Second')); await settle();
    expect(screen.getByLabelText('Editor')).toHaveValue('keep me');
    fireEvent.click(screen.getByRole('button', { name: 'Bölümü kaydet' })); await settle();
    expect(screen.getByRole('status')).toHaveTextContent('Kaydedildi');
  });

  test('published books offer drafting and an own action that marks the writing as completed', async () => {
    book.status = 'WRITING';
    render(<RouterProvider router={router} />);
    // A published book opens on the text; its status stays in the top bar and leads to the actions.
    expect(screen.queryByRole('region', { name: 'Yayın yönetimi' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yayında: yayın panelini göster' }));
    const bar = screen.getByRole('region', { name: 'Yayın yönetimi' });
    expect(bar).toHaveTextContent('Kitabınız okuyuculara görünüyor');
    expect(bar).not.toHaveTextContent(/Destek|kampanya/i);
    expect(bar).toContainElement(screen.getByRole('button', { name: 'Taslağa Çek' }));
    expect(screen.queryByRole('button', { name: 'Yazımı Tamamla' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yazımı tamamlandı olarak işaretle' }));
    expect(screen.getByRole('alertdialog', { name: 'Yazımı tamamlandı olarak işaretle' })).toBeInTheDocument();
    expect(status).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Evet, tamamlandı' }));
    await settle();
    expect(status).toHaveBeenCalledWith({ variables: { bookId: 'book', status: 'COMPLETED' } });
    expect(screen.getByLabelText('Editor')).toBeInTheDocument();
  });

  test('the chapter panel is hidden from its own header, comes back from the top bar and keeps the focus', () => {
    const { unmount } = render(<RouterProvider router={router} />);
    const panel = screen.getByRole('complementary', { name: 'Kitap paneli' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Paneli gizle' }));
    const show = within(screen.getByRole('navigation', { name: 'Yazı masası gezinmesi' })).getByRole('button', { name: 'Paneli göster' });
    expect(show).toHaveAttribute('aria-expanded', 'false'); expect(show).toHaveFocus();
    unmount();
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole('button', { name: 'Paneli göster' }));
    expect(screen.queryByRole('button', { name: 'Paneli göster' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Paneli gizle' })).toHaveFocus();
  });

  test('the publication bar is open for a draft, and the choice of the author is remembered', () => {
    const { unmount } = render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole('button', { name: 'Taslak: yayın panelini gizle' }));
    expect(screen.queryByRole('region', { name: 'Yayın yönetimi' })).not.toBeInTheDocument();
    unmount();
    render(<RouterProvider router={router} />);
    expect(screen.queryByRole('region', { name: 'Yayın yönetimi' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Taslak: yayın panelini göster' })).toHaveAttribute('aria-expanded', 'false');
  });

  test('chapters come right after the book and can be opened from the keyboard; rarer settings are folded', async () => {
    render(<RouterProvider router={router} />);
    const panel = screen.getByRole('complementary', { name: 'Kitap paneli' });
    expect(within(panel).getByRole('link', { name: 'Beta okur odası aç', hidden: true })).not.toBeVisible();
    const second = within(panel).getByRole('button', { name: 'Second' });
    expect(within(panel).getByRole('button', { name: 'First' })).toHaveAttribute('aria-current', 'true');
    fireEvent.click(second); await settle();
    expect(second).toHaveAttribute('aria-current', 'true');
    // Deleting is not next to the eye button of a row any more.
    expect(within(panel).queryByRole('button', { name: /bölümünü sil/ })).not.toBeInTheDocument();
  });

  test.each([[[]], [[{ id: 'a', title: 'Empty', content: '<p>&nbsp;<br></p>' }]]])('empty books cannot be published and editing text enables publication', async chapters => {
    book.chapters = chapters;
    render(<RouterProvider router={router} />);
    expect(screen.getByRole('button', { name: /Yayınla/ })).toBeDisabled();
    expect(screen.getByText('Yayınlamak için en az bir bölüme metin ekleyin.')).toBeInTheDocument();
    if (chapters.length) {
      edit('<p>Bir hikâye.</p>');
    }
    expect(screen.getByRole('button', { name: /Yayınla/ })).toHaveProperty('disabled', chapters.length === 0);
  });

  test('publishing happens only after the current chapter is saved', async () => {
    const pending = deferred(); save.mockReturnValueOnce(pending.promise);
    render(<RouterProvider router={router} />);
    edit('publish text'); fireEvent.click(screen.getByRole('button', { name: /Yayınla/ }));
    confirmDialog();
    expect(status).not.toHaveBeenCalled();
    await act(async () => pending.resolve({ data: { updateChapter: { pageCount: 3 } } }));
    expect(status).toHaveBeenCalledWith({ variables: { bookId: 'book', status: 'WRITING' } });
  });

  test('adding a chapter saves first and stale query text does not replace the editor draft', async () => {
    render(<RouterProvider router={router} />);
    edit('retained text');
    fireEvent.click(screen.getByRole('button', { name: 'Yeni bölüm ekle' })); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
    book = { ...book, chapters: [...book.chapters, { id: 'c', title: 'Third', content: '', pageCount: 0 }] };
    edit('retained newer text'); await settle();
    expect(screen.getByLabelText('Editor')).toHaveValue('retained newer text');
    expect(screen.getByText('Third')).toBeInTheDocument();
  });

  test('deleting a chapter waits for the pending save and removes the editor', async () => {
    const pending = deferred(); save.mockReturnValueOnce(pending.promise);
    render(<RouterProvider router={router} />);
    edit('last text'); fireEvent.click(screen.getByLabelText('Bölüm işlemleri')); fireEvent.click(screen.getByRole('button', { name: 'First bölümünü sil' }));
    expect(remove).not.toHaveBeenCalled();
    await act(async () => pending.resolve({ data: { updateChapter: { pageCount: 3 } } }));
    expect(remove).toHaveBeenCalledWith({ variables: { id: 'a' } });
    expect(screen.queryByLabelText('Editor')).not.toBeInTheDocument();
  });

  test('internal navigation waits for saving before leaving the editor', async () => {
    const pending = deferred(); save.mockReturnValueOnce(pending.promise);
    render(<RouterProvider router={router} />);
    edit('before leaving'); fireEvent.click(screen.getByRole('link', { name: /Okuyucu Modu/ }));
    expect(screen.queryByText('Reader destination')).not.toBeInTheDocument();
    await act(async () => pending.resolve({ data: { updateChapter: { pageCount: 3 } } }));
    expect(screen.getByText('Reader destination')).toBeInTheDocument();
  });

  test('failed navigation can be cancelled without losing the draft', async () => {
    window.confirm.mockReturnValue(false);
    save.mockRejectedValue(new Error('offline'));
    render(<RouterProvider router={router} />);
    edit('stay here'); fireEvent.click(screen.getByRole('link', { name: /Okuyucu Modu/ })); await settle();
    expect(screen.getByLabelText('Editor')).toHaveValue('stay here');
    expect(screen.getByLabelText('Editor')).not.toHaveAttribute('readonly');
    expect(screen.queryByText('Reader destination')).not.toBeInTheDocument();
    save.mockResolvedValue({ data: { updateChapter: { pageCount: 3 } } });
  });

  test('marking the writing as completed first stores unsaved text, and a completed book stays editable', async () => {
    book.status = 'WRITING';
    const { unmount } = render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole('button', { name: /yayın panelini göster/ }));
    edit('longer text'); fireEvent.click(screen.getByRole('button', { name: 'Yazımı tamamlandı olarak işaretle' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Evet, tamamlandı' })); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.invocationCallOrder[0]).toBeLessThan(status.mock.invocationCallOrder[0]);
    unmount(); await settle();
    book = { ...book, status: 'COMPLETED' };
    render(<RouterProvider router={router} />);
    expect(screen.getByRole('region', { name: 'Yayın yönetimi' })).toHaveTextContent('Yazımı tamamlandı');
    expect(screen.queryByRole('button', { name: 'Yazımı tamamlandı olarak işaretle' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Editor')).not.toHaveAttribute('readonly');
  });

  test('chapter rows carry a status stamp from the book and chapter visibility', async () => {
    const { unmount } = render(<RouterProvider router={router} />);
    const draftStamps = screen.getAllByText('Taslak').filter(element => element.classList.contains('chapter-stamp'));
    expect(draftStamps).toHaveLength(2);
    unmount(); await settle();
    book = { ...book, status: 'PUBLISHED', chapters: [book.chapters[0], { ...book.chapters[1], isHidden: true }] };
    render(<RouterProvider router={router} />);
    expect(screen.getAllByText('Yayında').find(element => element.classList.contains('chapter-stamp'))).toHaveClass('chapter-stamp--live');
    expect(screen.getByText('Gizli')).toHaveClass('chapter-stamp', 'chapter-stamp--hidden');
  });

  test('the sidebar ledger lists chapter, read, like and comment counts', () => {
    book = { ...book, stats: { views: 1200, likes: 7 }, commentCount: 3 };
    render(<RouterProvider router={router} />);
    expect(screen.getAllByRole('term').map(term => term.textContent)).toEqual(['Bölüm', 'Okunma', 'Beğeni', 'Yorum']);
    const values = screen.getAllByRole('definition');
    expect(values[0]).toHaveTextContent('2');
    expect(values[1]).toHaveTextContent('1,2');
    expect(values[2]).toHaveTextContent('7');
    expect(values[3]).toHaveTextContent('3');
  });
});
