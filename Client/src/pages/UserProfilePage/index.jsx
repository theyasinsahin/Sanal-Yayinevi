import React, { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@apollo/client';
import { Lock } from '@mui/icons-material';

import { useLiveScoreQuery } from '../../hooks/useLiveScoreQuery';
import { useGetOrCreateConversation } from '../../hooks/useMessages';
import { profilePath } from '../../utils/publicPaths';
import { joinedMonth } from '../../utils/profileCard';
import { contactForm } from '../../utils/contactDetails';
import { useAuth } from '../../context/AuthContext';
import { GET_USER_BY_ID, GET_PROFILE_SAVED_BOOKS } from '../../graphql/queries/user';
import { UPDATE_USER_MUTATION } from '../../graphql/mutations/user';
import { GET_USER_SCORE, GET_USER_BADGES } from '../../graphql/queries/score';
import { GET_FOLLOWED_BOOKS } from '../../graphql/queries/bookFollow';
import { TOGGLE_BOOK_FOLLOW } from '../../graphql/mutations/bookFollow';
import { GET_QUOTES_BY_USER } from '../../graphql/queries/quote';

import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { Typography } from '../../components/UI/Typography';
import { Button } from '../../components/UI/Button';
import { Toast } from '../../components/UI/Toast';
import CompactNumber from '../../components/UI/CompactNumber';
import BookCarousel from '../../components/Books/BookCarousel';
import PrintedReadingLibrary from '../../components/Books/PrintedReadingLibrary';
import ReadingShelf from '../../components/Books/ReadingShelf';
import ProfileQuoteGroups from '../../components/Quote/ProfileQuoteGroups';
import UserSettings from '../../components/Settings/UserSettings';
import ReaderTools from '../../components/ReaderPackage/ReaderTools';
import Leaderboard from '../../components/Score/Leaderboard';

import ProfileCard from './ProfileCard';
import FollowDialog from './FollowDialog';
import { ProfileTabs, ProfileSegments } from './ProfileTabs';
import './UserProfile.css';

const EMPTY_FORM = { fullName: '', username: '', bio: '', profilePicture: '', website: '', contactDetails: [] };

const UserProfile = ({ resolvedId } = {}) => {
  const { userId } = useParams();
  const { user: authUser, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [usernameState, setUsernameState] = useState('idle');
  const [toast, setToast] = useState({ show: false, message: '', type: 'info' });
  const [worksView, setWorksView] = useState(null);
  const [libraryView, setLibraryView] = useState(null);
  const [followModal, setFollowModal] = useState(null);

  const targetId = resolvedId || userId || authUser?.id;
  const isMe = Boolean(authUser) && targetId === authUser.id;

  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery(GET_USER_BY_ID, {
    variables: { id: targetId },
    skip: !targetId,
    fetchPolicy: 'network-only',
  });
  const profile = data?.getUserById;

  const { data: quotesData, loading: quotesLoading, error: quotesError } = useQuery(GET_QUOTES_BY_USER, {
    variables: { userId: targetId },
    skip: !targetId,
    fetchPolicy: 'network-only',
  });
  const userQuotes = (quotesData?.getQuotesByUser || []).filter(quote => quote.visibility !== 'PRIVATE' || isMe);

  useEffect(() => {
    if (!isMe && profile?.followStatus === 'PENDING') startPolling(15000);
    else stopPolling();
    return () => stopPolling();
  }, [isMe, profile?.followStatus, startPolling, stopPolling]);

  const canView = isMe || profile?.canViewProfile !== false;
  const canViewLibrary = isMe || profile?.canViewLibrary === true;
  const canViewFollowList = isMe || profile?.canViewFollowList !== false;
  // Sunucu createdAt'i gizli profillerde de döndürür; üyelik tarihi yalnızca profil görülebiliyorsa çizilir.
  const joined = joinedMonth(profile?.createdAt);

  const books = profile?.usersBooks || [];
  const publishedBooks = books.filter(book => book.status !== 'DRAFT');
  const draftBooks = books.filter(book => book.status === 'DRAFT');

  // Etkin sekme adres çubuğundan okunur (?sekme=), böylece bağlantı paylaşılabilir ve geri düğmesi bozulmaz.
  const tabs = [
    { id: 'works', label: 'Eserler' },
    ...(canViewLibrary ? [{ id: 'library', label: 'Kitaplık' }] : []),
    { id: 'quotes', label: 'Alıntılar', count: userQuotes.length },
    ...(isMe ? [{ id: 'activity', label: 'Aktiflik' }, { id: 'settings', label: 'Ayarlar' }] : []),
  ];
  const requested = searchParams.get('sekme');
  // Hiç eseri olmayan bir okurun profili boş bir vitrinle açılmasın: kitaplığı önde göster.
  const fallbackTab = publishedBooks.length === 0 && !(isMe && draftBooks.length > 0) && canViewLibrary ? 'library' : 'works';
  const activeTab = tabs.some(tab => tab.id === requested) ? requested : fallbackTab;
  const selectTab = useCallback(id => {
    setSearchParams(id === fallbackTab ? {} : { sekme: id }, { replace: true });
  }, [fallbackTab, setSearchParams]);

  const activeWorks = worksView ?? (isMe && publishedBooks.length === 0 && draftBooks.length > 0 ? 'drafts' : 'published');
  const activeLibrary = libraryView ?? 'digital';
  const savedActive = canViewLibrary && activeTab === 'library' && activeLibrary === 'digital';

  const { data: savedBooksData, loading: savedBooksLoading, error: savedBooksError, refetch: refetchSavedBooks } = useQuery(GET_PROFILE_SAVED_BOOKS, {
    variables: { id: targetId },
    skip: !targetId || !profile || !savedActive,
    fetchPolicy: 'network-only',
  });
  const savedBooks = savedBooksData?.getUserById?.id === targetId ? savedBooksData.getUserById.savedBooks || [] : [];

  const { data: scoreData } = useLiveScoreQuery(GET_USER_SCORE, { variables: { userId: targetId }, skip: !targetId });
  const { data: badgeData } = useLiveScoreQuery(GET_USER_BADGES, { variables: { userId: targetId }, skip: !targetId });
  const { data: followedBooksData, refetch: refetchFollowedBooks } = useQuery(GET_FOLLOWED_BOOKS, { skip: !isMe });
  const [toggleBookFollow] = useMutation(TOGGLE_BOOK_FOLLOW);
  const followedBooks = followedBooksData?.getFollowedBooks || [];

  const showToast = (message, type = 'info') => setToast({ show: true, message, type });

  // Also covers the author's own books, which can be followed like any other.
  const stopFollowingBook = async book => {
    try { await toggleBookFollow({ variables: { bookId: book.id } }); await refetchFollowedBooks(); showToast(`"${book.title}" artık takip edilmiyor.`, 'success'); }
    catch (failure) { showToast(failure.message || 'Takip bırakılamadı.', 'error'); }
  };

  const [updateUser, { loading: updating }] = useMutation(UPDATE_USER_MUTATION, {
    onCompleted: updated => {
      setIsEditing(false);
      showToast('Profil başarıyla güncellendi.', 'success');
      if (resolvedId && updated?.updateProfile) navigate(profilePath(updated.updateProfile), { replace: true });
      refetch();
    },
    onError: err => showToast(err.message, 'error'),
  });
  const { getOrCreateConversation, loading: convLoading } = useGetOrCreateConversation();

  useEffect(() => {
    if (!profile) return undefined;
    let meta = document.querySelector('meta[name="robots"]');
    const existed = Boolean(meta);
    const previous = meta?.getAttribute('content');
    if (!meta) { meta = document.createElement('meta'); meta.name = 'robots'; document.head.appendChild(meta); }
    meta.content = profile.isSearchIndexable ? 'index,follow' : 'noindex,nofollow';
    return () => { if (!existed) meta.remove(); else meta.setAttribute('content', previous || ''); };
  }, [profile]);

  useEffect(() => {
    if (isEditing && profile) {
      setEditForm({
        fullName: profile.fullName || '',
        username: profile.username || '',
        bio: profile.bio || '',
        profilePicture: profile.profilePicture || '',
        website: profile.website || '',
        contactDetails: contactForm(profile.contactDetails),
      });
    }
  }, [isEditing, profile]);

  // Hayalet hesap: yalnızca başarılı bir sorgu hesabın olmadığını doğrularsa oturum kapanır.
  useEffect(() => {
    if (!loading && !error && data?.getUserById === null && isMe) {
      showToast('Oturumunuz geçersiz. Lütfen tekrar giriş yapın.', 'error');
      logout();
      navigate('/login');
    }
  }, [loading, error, data, isMe, logout, navigate]);

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);
  useEffect(() => {
    setWorksView(null); setLibraryView(null); setIsEditing(false); setFollowModal(null);
  }, [targetId]);

  const handleMessageClick = async () => {
    if (!authUser) { showToast('Mesaj göndermek için giriş yapmalısınız.', 'warning'); return; }
    try {
      const conversation = await getOrCreateConversation(targetId);
      if (conversation?.id) navigate(`/messages/${conversation.id}`);
    } catch (err) {
      showToast('Konuşma başlatılamadı.', 'error');
    }
  };
  const handleSave = async () => {
    if (!editForm.username.trim()) { showToast('Kullanıcı adı zorunludur.', 'error'); return; }
    if (usernameState === 'unavailable') { showToast('Lütfen kullanılabilir bir kullanıcı adı seç.', 'error'); return; }
    await updateUser({ variables: { ...editForm } });
  };
  const handleLogout = () => { logout(); navigate('/login'); };
  const closeFollow = useCallback(() => setFollowModal(null), []);

  if (loading) return <MainLayout><div className="profile-state"><div className="loading-spinner" role="status" aria-label="Yükleniyor" /></div></MainLayout>;

  if (error || !profile) {
    return <MainLayout>
      <div className="profile-state" role={error ? 'alert' : undefined}>
        <Typography variant="h3" weight="bold">{error ? 'Profil yüklenemedi' : 'Kullanıcı Bulunamadı'}</Typography>
        <Typography variant="body" color="muted" className="profile-state-copy">
          {error ? 'Profil bilgilerine şu anda ulaşılamıyor. Lütfen yeniden deneyin.' : 'Aradığınız profil silinmiş veya hiç var olmamış olabilir.'}
        </Typography>
        <div className="profile-state-actions">
          {error && <Button variant="primary" onClick={() => refetch()}>Tekrar Dene</Button>}
          <Button variant={error ? 'outline' : 'primary'} onClick={() => navigate('/')}>Ana Sayfaya Dön</Button>
          {isMe && <Button variant="outline" onClick={handleLogout}>Çıkış Yap</Button>}
        </div>
      </div>
    </MainLayout>;
  }

  const totalViews = books.reduce((sum, book) => sum + (book.stats?.views || 0), 0);
  const totalLikes = books.reduce((sum, book) => sum + (book.stats?.likes || 0), 0);
  const visibleBookCount = isMe ? books.length : publishedBooks.length;
  const displayName = profile.fullName || profile.username;
  const quoteCount = userQuotes.length;

  const worksPanel = <>
    <div className="profile-panel-head">
      {visibleBookCount > 0
        ? <p className="profile-summary">
          <span><CompactNumber value={visibleBookCount} /> kitap</span>
          <span aria-hidden="true">·</span>
          <span><CompactNumber value={totalViews} /> görüntülenme</span>
          <span aria-hidden="true">·</span>
          <span><CompactNumber value={totalLikes} /> beğeni</span>
        </p>
        : <span />}
      {isMe && <ProfileSegments label="Eser durumu" value={activeWorks} onChange={setWorksView} options={[
        { id: 'published', label: 'Yayınlananlar', count: publishedBooks.length },
        { id: 'drafts', label: 'Taslaklar', count: draftBooks.length },
      ]} />}
    </div>
    <BookCarousel books={activeWorks === 'drafts' && isMe ? draftBooks : publishedBooks} loading={loading} emptyText={
      activeWorks === 'drafts' && isMe ? 'Taslakta bekleyen bir kitabın yok.'
        : isMe ? (books.length ? 'Henüz yayınladığın bir kitap yok; taslaklarından birini yayınlayabilirsin.' : 'Henüz yayınladığın bir kitap yok.')
          : `${displayName} henüz bir kitap yayınlamadı.`} />
    {isMe && books.length === 0 && <p className="profile-empty-cta">İlk hikâyeni yazmaya hazırsan <Link to="/create-book">yeni bir kitap oluştur</Link>.</p>}
  </>;

  const libraryPanel = <>
    <div className="profile-panel-head">
      <span />
      <ProfileSegments label="Kitaplık türü" value={activeLibrary} onChange={setLibraryView} options={[
        { id: 'digital', label: 'Dijital Kitaplık' },
        { id: 'printed', label: 'Okuduğum Basılı Kitaplar' },
        { id: 'started', label: 'Okumaya başladıklarım' },
        { id: 'finished', label: 'Okumayı bitirdiklerim' },
        ...(isMe ? [{ id: 'followed', label: 'Takip Ettiğim Kitaplar', count: followedBooks.length }] : []),
      ]} />
    </div>
    {activeLibrary === 'digital' && (savedBooksError
      ? <div className="ui-notice ui-notice--error" role="alert">Dijital kitaplık yüklenemedi. <Button variant="link" onClick={() => refetchSavedBooks()}>Tekrar Dene</Button></div>
      : <BookCarousel books={savedBooks.filter(book => book.kind !== 'PRINTED')} loading={savedBooksLoading} emptyText={isMe
        ? 'Kitaplığına henüz kitap kaydetmedin. Beğendiğin kitapları, kitap sayfasındaki Kaydet düğmesiyle buraya ekleyebilirsin.'
        : `${displayName} kitaplığına henüz kitap kaydetmedi.`} />)}
    {activeLibrary === 'printed' && <PrintedReadingLibrary key={`${targetId}:${authUser?.id || 'guest'}`} userId={targetId} />}
    {(activeLibrary === 'started' || activeLibrary === 'finished') && <ReadingShelf key={`${targetId}:${activeLibrary}`} userId={targetId} shelf={activeLibrary.toUpperCase()} />}
    {activeLibrary === 'followed' && isMe && <BookCarousel books={followedBooks} loading={false}
      emptyText="Henüz takip ettiğin bir kitap yok. Kitap sayfasında Takip et'e basarsan yeni bölüm eklenince haber verilir."
      renderAction={book => <button type="button" className="followed-book-unfollow" onClick={() => stopFollowingBook(book)}
        aria-label={`${book.title} kitabını takip etmeyi bırak`}>{book.author?.id === authUser?.id ? 'Kendi kitabımı takipten çıkar' : 'Takibi bırak'}</button>} />}
  </>;

  const quotesPanel = quotesLoading
    ? <p role="status">Alıntılar yükleniyor…</p>
    : quotesError ? <p role="alert">Alıntılar yüklenemedi.</p>
      : quoteCount === 0 ? <p className="profile-empty">{isMe
        ? 'Henüz alıntı paylaşmadın. Okurken bir cümleyi seçip alıntı olarak ekleyebilirsin.'
        : `${displayName} henüz alıntı paylaşmadı.`}</p> : <ProfileQuoteGroups quotes={userQuotes} />;

  return <MainLayout>
    <div className="profile-page">
      <Container maxWidth="6xl">
        <div className="profile-layout">
          <ProfileCard
            profile={profile} targetId={targetId} isMe={isMe} canView={canView} joined={joined}
            score={scoreData?.getUserScore} badges={badgeData?.getUserBadges || []}
            followerCount={profile.followers?.length || 0} followingCount={profile.following?.length || 0}
            canViewFollowList={canViewFollowList}
            editing={isEditing} form={editForm} onFormChange={setEditForm} onSave={handleSave} onCancel={() => setIsEditing(false)} onUsernameStatus={setUsernameState}
            saving={updating} onEdit={() => setIsEditing(true)} onLogout={handleLogout}
            onOpenFollow={type => canViewFollowList && setFollowModal(type)}
            onFollowUpdate={refetch} showToast={showToast} onMessage={handleMessageClick} messaging={convLoading}
          />

          <section className="profile-main" aria-label={`${displayName} içerikleri`}>
            {!canView ? <div className="profile-locked" role="status">
              <Lock aria-hidden="true" />
              <h2>Bu profil yalnızca takipçilere açık</h2>
              <p>İçerikleri görmek için {displayName} kullanıcısını takip edin.</p>
            </div> : <>
              <ProfileTabs tabs={tabs} active={activeTab} onChange={selectTab} />
              <div className="profile-panel" role="tabpanel" id="profile-panel" aria-labelledby={`profile-tab-${activeTab}`} tabIndex={-1}>
                {activeTab === 'works' && worksPanel}
                {activeTab === 'library' && canViewLibrary && libraryPanel}
                {activeTab === 'quotes' && quotesPanel}
                {activeTab === 'activity' && isMe && <><ReaderTools /><Leaderboard variant="section" /></>}
                {activeTab === 'settings' && isMe && <UserSettings key={profile.id} profile={profile} onUpdate={() => refetch()} showToast={showToast} />}
              </div>
            </>}
          </section>
        </div>
      </Container>
    </div>

    {followModal && <FollowDialog
      type={followModal} users={followModal === 'followers' ? profile.followers : profile.following}
      canRemove={isMe} onClose={closeFollow} onUpdate={refetch} showToast={showToast}
    />}
    <Toast isVisible={toast.show} message={toast.message} type={toast.type} onClose={() => setToast(current => ({ ...current, show: false }))} />
  </MainLayout>;
};

export default UserProfile;
