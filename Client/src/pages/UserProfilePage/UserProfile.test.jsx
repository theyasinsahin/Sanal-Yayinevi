import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useQuery, useMutation } from '@apollo/client';
import { useAuth } from '../../context/AuthContext';
import { GET_USER_BY_ID, GET_PROFILE_SAVED_BOOKS } from '../../graphql/queries/user';
import { GET_QUOTES_BY_USER } from '../../graphql/queries/quote';
import { GET_FOLLOWED_BOOKS } from '../../graphql/queries/bookFollow';
import { TOGGLE_BOOK_FOLLOW } from '../../graphql/mutations/bookFollow';
import UserProfile from './index';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useLiveScoreQuery', () => ({ useLiveScoreQuery: () => ({ data: {} }) }));
jest.mock('../../hooks/useMessages', () => ({ useGetOrCreateConversation: () => ({ getOrCreateConversation: jest.fn() }) }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/Books/BookCarousel', () => ({ __esModule: true, default: ({ books = [], renderAction }) => <div>{books.map(book => <span key={book.id}>{book.title}{renderAction?.(book)}</span>)}</div> }));
jest.mock('../../components/Books/ReadingShelf', () => ({ __esModule: true, default: ({ userId, shelf }) => <div>Raf {shelf}: {userId}</div> }));
jest.mock('../../components/Books/PrintedReadingLibrary', () => ({ __esModule: true, default: ({ userId }) => <div>Basılı kitaplık: {userId}</div> }));
jest.mock('../../components/ImageUpload', () => () => null);
jest.mock('../../components/Quote/QuoteCard', () => ({ quote }) => <blockquote>{quote.text}</blockquote>);
jest.mock('../../components/Settings/UserSettings', () => () => <div>Ayarlar içeriği</div>);
jest.mock('../../components/Score/Leaderboard', () => ({ variant }) => <div data-variant={variant}>Aktiflik tablosu içeriği</div>);
jest.mock('../../components/UI/Toast', () => ({ Toast: ({ isVisible, message }) => (isVisible ? <p role="alert">{message}</p> : null) }));
jest.mock('../../components/Follow/UserFollowButton', () => () => <button type="button">Takip Et</button>);
jest.mock('../../components/Follow/RemoveFollowerButton', () => () => null);
jest.mock('../../components/Sharing/SocialShareButton', () => () => null);
jest.mock('@mui/icons-material', () => Object.fromEntries(['FlagOutlined', 'Person', 'Edit', 'Save', 'Cancel', 'Close', 'Logout', 'Verified', 'Star', 'Chat', 'Receipt', 'Lock', 'Notifications', 'NotificationsOutlined'].map(name => [name, () => null])));

let profile;
beforeEach(() => {
  window.scrollTo = jest.fn();
  profile = { id: 'owner', username: 'owner', fullName: 'Kitap Okuru', canViewProfile: true, canViewLibrary: true, canViewFollowList: true, isSearchIndexable: true, usersBooks: [], savedBooks: [], followers: [], following: [] };
  useAuth.mockReturnValue({ user: { id: 'owner' }, logout: jest.fn() });
  useQuery.mockImplementation((query, options) => {
    if (query === GET_USER_BY_ID) return { data: { getUserById: profile }, loading: false, refetch: jest.fn(), startPolling: jest.fn(), stopPolling: jest.fn() };
    if (query === GET_PROFILE_SAVED_BOOKS) return { data: options?.skip ? undefined : { getUserById: { id: profile?.id, savedBooks: profile?.savedBooks } }, loading: false, refetch: jest.fn() };
    return { data: {} };
  });
  useMutation.mockReturnValue([jest.fn(), { loading: false }]);
});
const show = (entry = '/') => render(<MemoryRouter initialEntries={[entry]}><Routes><Route path="/" element={<UserProfile resolvedId="owner" />} /><Route path="/login" element={<h1>Login destination</h1>} /></Routes></MemoryRouter>);
const visitor = () => useAuth.mockReturnValue({ user: { id: 'visitor' } });
const tab = name => screen.getByRole('tab', { name });
const authored = () => { profile.usersBooks = [{ id: 'b1', title: 'Yayında kitap', status: 'WRITING', stats: { views: 10, likes: 2 } }, { id: 'b2', title: 'Taslak kitap', status: 'DRAFT', stats: {} }]; };

test.each(['Sorgu derinlik veya işlem bütçesini aşıyor.', 'Network request failed'])('profile query failure preserves the Google session and offers retry: %s', message => {
  const implementation = useQuery.getMockImplementation(), refetch = jest.fn();
  useQuery.mockImplementation((query, options) => query === GET_USER_BY_ID
    ? { ...implementation(query, options), data: undefined, error: new Error(message), refetch }
    : implementation(query, options));
  show();
  expect(screen.getByRole('alert')).toHaveTextContent('Profil yüklenemedi');
  expect(useAuth().logout).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Tekrar Dene' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('heading', { name: 'Login destination' })).not.toBeInTheDocument();
});

test('only a successful query confirming a missing own account ends the session', () => {
  profile = null;
  show();
  expect(useAuth().logout).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('heading', { name: 'Login destination' })).toBeInTheDocument();
});

describe('identity card', () => {
  test('the person is the page heading and the card stamps the join month without exposing the account id', () => {
    profile = { ...profile, id: '665f1c2ab4d3e9a1c0ffee42', createdAt: '2026-11-03T10:00:00.000Z', bio: 'Liman kentlerinde büyüdüm.' };
    show();
    expect(screen.getByRole('heading', { level: 1, name: 'Kitap Okuru' })).toBeInTheDocument();
    expect(screen.getByText('@owner')).toBeInTheDocument();
    expect(screen.getByText('Liman kentlerinde büyüdüm.')).toBeInTheDocument();
    expect(screen.getByText('Okuyucu kartı')).toBeInTheDocument();
    expect(screen.getByText('Üye · Kasım 2026')).toBeInTheDocument();
    expect(screen.queryByText(/C0FFEE42|No\./i)).not.toBeInTheDocument();
  });

  test('a private profile seen by a visitor shows no join stamp and explains why the content is hidden', () => {
    visitor();
    profile = { ...profile, canViewProfile: false, createdAt: '2026-11-03T10:00:00.000Z', usersBooks: [{ id: 'b', title: 'Gizli kitap', status: 'WRITING' }] };
    show();
    expect(screen.queryByText(/Üye ·/)).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Bu profil yalnızca takipçilere açık');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByText('Gizli kitap')).not.toBeInTheDocument();
    expect(screen.queryByText('Kitap')).not.toBeInTheDocument();
  });

  test('everybody sees the frame of the package, and hears its name', () => {
    visitor(); profile.packageFrame = 'AUTHOR'; const { container } = show();
    expect(container.querySelector('.package-frame--author')).toHaveAttribute('title', 'Yazar paketi üyesi'); expect(screen.getByText('Yazar paketi üyesi')).toBeInTheDocument();
    cleanup(); profile.packageFrame = null; expect(show().container.querySelector('.package-frame')).toBeNull();
  });

  test('the account email is not part of the profile, even for the owner', () => {
    profile.email = 'okur@example.test';
    show();
    expect(screen.queryByText('okur@example.test')).not.toBeInTheDocument();
  });

  test('the book count sits beside the views under the works, not beside the follow counts', () => {
    show();
    expect(screen.queryByText(/\bkitap$/)).not.toBeInTheDocument();
    cleanup();
    authored();
    show();
    expect(screen.getByLabelText('Özet')).not.toHaveTextContent(/Kitap/);
    const summary = text => (_, element) => element?.tagName === 'SPAN' && element.textContent === text;
    expect(screen.getByText(summary('2 kitap'))).toBeInTheDocument();
    expect(screen.getByText(summary('10 görüntülenme'))).toBeInTheDocument();
  });

  test('empty lists say what is missing for the owner and for a visitor', () => {
    authored();
    show('/?sekme=quotes');
    expect(screen.getByText(/Henüz alıntı paylaşmadın/)).toBeInTheDocument();
    cleanup();
    visitor();
    show('/?sekme=quotes');
    expect(screen.getByText('Kitap Okuru henüz alıntı paylaşmadı.')).toBeInTheDocument();
  });

  test('points are called activity points and carry no star that reads like a book rating', () => {
    show();
    expect(screen.getByText('aktiflik puanı')).toBeInTheDocument();
  });

  test('profile totals abbreviate followers, following and book interactions consistently', () => {
    profile.followers = new Array(21530);
    profile.following = new Array(1000);
    profile.usersBooks = [{ id: 'large', title: 'Büyük kitap', status: 'WRITING', stats: { views: 999950, likes: 25300 } }];
    show();
    expect(screen.getByText('21,5 B')).toBeInTheDocument();
    expect(screen.getByText('1 B')).toBeInTheDocument();
    expect(screen.getByText('1 Mn')).toBeInTheDocument();
    expect(screen.getByText('25,3 B')).toBeInTheDocument();
    expect(screen.getByTitle('21.530')).toBeInTheDocument();
    expect(screen.getByTitle('999.950')).toBeInTheDocument();
  });

  test('hidden follow lists never expose counts through tooltips or screen reader text', () => {
    visitor();
    profile.canViewFollowList = false;
    profile.followers = new Array(21530);
    profile.following = new Array(25300);
    show();
    expect(screen.getAllByText('Gizli')).toHaveLength(2);
    expect(screen.queryByTitle('21.530')).not.toBeInTheDocument();
    expect(screen.queryByTitle('25.300')).not.toBeInTheDocument();
    expect(screen.queryByText('21.530')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Takipçi/ })).not.toBeInTheDocument();
  });

  test('the owner sees a weekly writing goal only when one is set', () => {
    show();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    profile = { ...profile, weeklyWritingWords: 40, authorSettings: { weeklyWordGoal: 100 } };
    show();
    expect(screen.getByRole('progressbar', { name: 'Haftalık yazı hedefi' })).toHaveAttribute('aria-valuenow', '40');
  });
});

describe('actions', () => {
  test('profile owner sees the account actions', () => {
    show();
    expect(screen.queryByRole('link', { name: /Destek/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Profili düzenle' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Çıkış Yap' })).toBeInTheDocument();
  });

  test.each([{ id: 'visitor' }, null])('editing and logout stay private when another person views the profile (%j)', user => {
    useAuth.mockReturnValue({ user });
    show();
    expect(screen.queryByRole('button', { name: 'Profili düzenle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Çıkış Yap' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mesaj Gönder' })).toBeInTheDocument();
  });

  test('a visitor cannot message a profile that limits messages', () => {
    visitor();
    profile.canMessage = false;
    show();
    expect(screen.getByRole('button', { name: 'Mesaj Gönder' })).toBeDisabled();
  });

  test('editing happens inside the card and saving requires a username', () => {
    const update = jest.fn();
    useMutation.mockReturnValue([update, { loading: false }]);
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Profili düzenle' }));
    const username = screen.getByDisplayValue('owner');
    fireEvent.change(username, { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(update).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Kullanıcı adı zorunludur.');
    fireEvent.change(username, { target: { value: 'yeni.ad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(update).toHaveBeenCalledWith({ variables: expect.objectContaining({ username: 'yeni.ad' }) });
  });
});

describe('contact details', () => {
  const phone = { kind: 'PHONE', value: '+905321234567', url: 'tel:+905321234567' };
  const instagram = { kind: 'INSTAGRAM', value: 'ayse', url: 'https://www.instagram.com/ayse' };

  test('a visitor sees what the server returned, with a labelled icon link per account', () => {
    visitor();
    profile.contactDetails = [{ ...phone, visibility: null }, { ...instagram, visibility: null }];
    show();
    expect(screen.getByRole('link', { name: 'Telefon: +90 532 123 45 67' })).toHaveAttribute('href', phone.url);
    expect(screen.getByRole('link', { name: 'Instagram: @ayse' })).toHaveAttribute('href', instagram.url);
    expect(screen.queryByText('(Herkese kapalı)')).not.toBeInTheDocument();
  });

  test('nothing is drawn when there is nothing to show; the owner is told who sees a closed entry', () => {
    show();
    expect(screen.queryByLabelText('İletişim bilgileri')).not.toBeInTheDocument();
    cleanup();
    profile.contactDetails = [{ ...phone, visibility: 'NOBODY' }];
    show();
    expect(screen.getByText('(Herkese kapalı)')).toBeInTheDocument();
  });

  test('the phone starts closed, accounts can be added and removed, and each keeps its own audience', () => {
    const update = jest.fn();
    useMutation.mockReturnValue([update, { loading: false }]);
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Profili düzenle' }));
    expect(screen.getByLabelText('Telefon bilgisini kim görsün?')).toHaveValue('NOBODY');
    fireEvent.change(screen.getByLabelText('Telefon', { selector: 'input' }), { target: { value: '0532 123 45 67' } });
    fireEvent.change(screen.getByLabelText('Telefon bilgisini kim görsün?'), { target: { value: 'FOLLOWERS' } });
    fireEvent.click(screen.getByRole('button', { name: 'Instagram ekle' }));
    expect(screen.queryByRole('button', { name: 'Instagram ekle' })).not.toBeInTheDocument();
    const account = screen.getByLabelText('Instagram', { selector: 'input' });
    expect(account).toHaveFocus();
    fireEvent.change(account, { target: { value: 'ayse' } });
    fireEvent.click(screen.getByRole('button', { name: 'X ekle' }));
    fireEvent.click(screen.getByRole('button', { name: 'X hesabını kaldır' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(update).toHaveBeenCalledWith({ variables: expect.objectContaining({ contactDetails: [
      { kind: 'PHONE', value: '0532 123 45 67', visibility: 'FOLLOWERS' },
      { kind: 'INSTAGRAM', value: 'ayse', visibility: 'EVERYONE' },
    ] }) });
  });
});

describe('sections', () => {
  test('a person with published work opens on Eserler; a reader without any opens on Kitaplık', () => {
    authored();
    show();
    expect(tab('Eserler')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Yayında kitap')).toBeInTheDocument();
  });

  test('a reader with no books starts on the library instead of an empty shelf', () => {
    show();
    expect(tab('Kitaplık')).toHaveAttribute('aria-selected', 'true');
  });

  test('the section is shareable through the address (?sekme=)', () => {
    authored();
    show('/?sekme=quotes');
    expect(tab('Alıntılar')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'profile-tab-quotes');
  });

  test('an unknown or forbidden section in the address falls back to the default one', () => {
    visitor();
    authored();
    show('/?sekme=settings');
    expect(tab('Eserler')).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Ayarlar içeriği')).not.toBeInTheDocument();
  });

  test('arrow keys move between sections and only the selected tab is in the tab order', () => {
    authored();
    show();
    expect(tab('Eserler')).toHaveAttribute('tabindex', '0');
    expect(tab('Kitaplık')).toHaveAttribute('tabindex', '-1');
    fireEvent.keyDown(tab('Eserler'), { key: 'ArrowRight' });
    expect(tab('Kitaplık')).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tab('Kitaplık'), { key: 'End' });
    expect(tab('Ayarlar')).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tab('Ayarlar'), { key: 'ArrowRight' });
    expect(tab('Eserler')).toHaveAttribute('aria-selected', 'true');
  });

  test('drafts are a private filter inside Eserler, never shown to visitors', () => {
    authored();
    show();
    expect(screen.queryByText('Taslak kitap')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Taslaklar/ }));
    expect(screen.getByText('Taslak kitap')).toBeInTheDocument();
    expect(screen.queryByText('Yayında kitap')).not.toBeInTheDocument();
  });

  test('visitors see neither the draft filter nor the draft book', () => {
    visitor();
    authored();
    show();
    expect(screen.queryByRole('button', { name: /Taslaklar/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Taslak kitap')).not.toBeInTheDocument();
    expect(screen.getByText('Yayında kitap')).toBeInTheDocument();
  });

  test('the owner starts on drafts when nothing is published yet', () => {
    profile.usersBooks = [{ id: 'only', title: 'Yalnızca taslak', status: 'DRAFT', stats: {} }];
    show();
    expect(tab('Eserler')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Yalnızca taslak')).toBeInTheDocument();
  });

  test('the saved library is requested only when its section is open', () => {
    authored();
    show();
    expect(useQuery).toHaveBeenCalledWith(GET_PROFILE_SAVED_BOOKS, expect.objectContaining({ skip: true }));
    fireEvent.click(tab('Kitaplık'));
    expect(useQuery).toHaveBeenCalledWith(GET_PROFILE_SAVED_BOOKS, expect.objectContaining({ variables: { id: 'owner' }, skip: false }));
  });

  test('a saved-library failure preserves the profile and can be retried separately', () => {
    const implementation = useQuery.getMockImplementation(), refetch = jest.fn();
    useQuery.mockImplementation((query, options) => query === GET_PROFILE_SAVED_BOOKS
      ? { error: options?.skip ? undefined : new Error('Offline'), refetch }
      : implementation(query, options));
    show();
    fireEvent.click(tab('Kitaplık'));
    expect(screen.getByRole('alert')).toHaveTextContent('Dijital kitaplık yüklenemedi');
    expect(useAuth().logout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar Dene' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  test('the printed library is a separate view that loads the target users printed books', () => {
    show();
    expect(screen.queryByText('Basılı kitaplık: owner')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Okuduğum Basılı Kitaplar' }));
    expect(screen.getByText('Basılı kitaplık: owner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dijital Kitaplık' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('a hidden library does not expose the library section to visitors', () => {
    visitor(); profile.canViewLibrary = false;
    authored();
    show();
    expect(screen.queryByRole('tab', { name: 'Kitaplık' })).not.toBeInTheDocument();
    expect(useQuery).toHaveBeenCalledWith(GET_PROFILE_SAVED_BOOKS, expect.objectContaining({ skip: true }));
  });

  test('saved physical books do not appear as read or as saved digital editions', () => {
    profile.savedBooks = [{ id: 'digital', title: 'Kaydedilmiş dijital kitap', kind: 'DIGITAL' }, { id: 'printed', title: 'Sadece kaydedilmiş fiziksel kitap', kind: 'PRINTED' }];
    show(); fireEvent.click(tab('Kitaplık'));
    expect(screen.getByText('Kaydedilmiş dijital kitap')).toBeInTheDocument();
    expect(screen.queryByText('Sadece kaydedilmiş fiziksel kitap')).not.toBeInTheDocument();
  });

  test.each([true, false])('quotes are grouped by book and private ones are limited to the owner (%s)', isOwner => {
    if (!isOwner) visitor();
    const quotes = [
      { id: 'first', text: 'First public quote', visibility: 'PUBLIC', book: { id: 'one', title: 'Birinci kitap' } },
      { id: 'private', text: 'Personal quote', visibility: 'PRIVATE', book: { id: 'two', title: 'Özel kitap' } },
      { id: 'repost', text: 'Reposted quote', visibility: 'PUBLIC', isRepost: true, originalQuote: { book: { id: 'one', title: 'Birinci kitap' } } },
    ];
    const previous = useQuery.getMockImplementation();
    useQuery.mockImplementation(query => query === GET_QUOTES_BY_USER ? { data: { getQuotesByUser: quotes } } : previous(query));
    show(); fireEvent.click(tab(/Alıntılar/));
    expect(screen.getAllByRole('heading', { name: 'Birinci kitap' })).toHaveLength(1);
    expect(screen.getByText('2 alıntı')).toBeInTheDocument();
    expect(screen.queryAllByText('Personal quote')).toHaveLength(Number(isOwner));
    expect(screen.queryAllByRole('heading', { name: 'Özel kitap' })).toHaveLength(Number(isOwner));
  });

  test('the owner opens the activity ranking and settings; visitors never see those sections', () => {
    authored();
    show();
    expect(screen.queryByText('Aktiflik tablosu içeriği')).not.toBeInTheDocument();
    fireEvent.click(tab('Aktiflik'));
    // Sayfa zaten bir h1 taşıdığı için tablo bölüm başlığıyla (h2) çizilir.
    expect(screen.getByText('Aktiflik tablosu içeriği')).toHaveAttribute('data-variant', 'section');
    fireEvent.click(tab('Ayarlar'));
    expect(screen.getByText('Ayarlar içeriği')).toBeInTheDocument();
  });

  test('visitors do not see the Aktiflik or Ayarlar tabs', () => {
    visitor();
    authored();
    show();
    expect(screen.queryByRole('tab', { name: 'Aktiflik' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Ayarlar' })).not.toBeInTheDocument();
  });
});

describe('follow lists', () => {
  const people = [{ id: 'u1', username: 'ayse', fullName: 'Ayşe Yılmaz' }, { id: 'u2', username: 'mehmet', fullName: 'Mehmet Kaya' }];

  test('followers open in a real dialog that Escape closes', () => {
    profile.followers = people;
    show();
    fireEvent.click(screen.getByRole('button', { name: /Takipçi/ }));
    const dialog = screen.getByRole('dialog', { name: 'Takipçiler' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('link', { name: /Ayşe Yılmaz/ })).toHaveAttribute('href', '/yazar/ayse');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('the following list is separate and an empty list says so', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: /Takip$/ }));
    expect(screen.getByRole('dialog', { name: 'Takip Edilenler' })).toHaveTextContent('Henüz kimseyi takip etmiyorsun.');
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('followed books', () => {
  const followed = [{ id: 'own', title: 'Kendi Kitabım', author: { id: 'owner' } }, { id: 'other', title: 'Başkasının Kitabı', author: { id: 'writer' } }];
  test('the owner can stop following any followed book, including their own', async () => {
    const refetch = jest.fn().mockResolvedValue({}), toggle = jest.fn().mockResolvedValue({});
    const implementation = useQuery.getMockImplementation();
    useQuery.mockImplementation((query, options) => query === GET_FOLLOWED_BOOKS ? { data: { getFollowedBooks: followed }, loading: false, refetch } : implementation(query, options));
    useMutation.mockImplementation(mutation => [mutation === TOGGLE_BOOK_FOLLOW ? toggle : jest.fn(), { loading: false }]);
    show();
    fireEvent.click(screen.getByRole('tab', { name: /Kitaplık/ }));
    fireEvent.click(screen.getByRole('button', { name: /Takip Ettiğim Kitaplar/ }));
    expect(screen.getByRole('button', { name: 'Başkasının Kitabı kitabını takip etmeyi bırak' })).toHaveTextContent('Takibi bırak');
    const own = screen.getByRole('button', { name: 'Kendi Kitabım kitabını takip etmeyi bırak' });
    expect(own).toHaveTextContent('Kendi kitabımı takipten çıkar');
    fireEvent.click(own);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(toggle).toHaveBeenCalledWith({ variables: { bookId: 'own' } });
    expect(await screen.findByText('"Kendi Kitabım" artık takip edilmiyor.')).toBeInTheDocument();
  });
});
