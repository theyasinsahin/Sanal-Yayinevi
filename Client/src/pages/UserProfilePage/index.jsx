import { useLiveScoreQuery } from '../../hooks/useLiveScoreQuery';
import { profilePath } from '../../utils/publicPaths';
import CompactNumber from '../../components/UI/CompactNumber';
import { useGetOrCreateConversation } from '../../hooks/useMessages';

import React, { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@apollo/client';
import { 
  Person, Email,
  Book, Bookmark, 
  Edit, Save, Cancel, Close,
  Logout,
  Verified, TrendingUp, Star, Chat, Settings, Receipt
} from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { GET_USER_BY_ID, GET_PROFILE_SAVED_BOOKS } from '../../graphql/queries/user';
import { UPDATE_USER_MUTATION } from '../../graphql/mutations/user';
import { GET_USER_SCORE, GET_USER_BADGES } from '../../graphql/queries/score';
import { GET_FOLLOWED_BOOKS } from '../../graphql/queries/bookFollow';


import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { Typography } from '../../components/UI/Typography';
import { Button } from '../../components/UI/Button';
import { Input } from '../../components/UI/Input';
import { Textarea } from '../../components/UI/Textarea';
import { Toast } from '../../components/UI/Toast';
import BookCarousel from '../../components/Books/BookCarousel';
import PrintedReadingLibrary from '../../components/Books/PrintedReadingLibrary';
import ImageUpload from '../../components/ImageUpload';

import { FormatQuote } from '@mui/icons-material';
import { GET_QUOTES_BY_USER } from '../../graphql/queries/quote';
import ProfileQuoteGroups from '../../components/Quote/ProfileQuoteGroups';
import UserSettings from '../../components/Settings/UserSettings';
import UserFollowButton from '../../components/Follow/UserFollowButton';
import RemoveFollowerButton from '../../components/Follow/RemoveFollowerButton';
import SocialShareButton from '../../components/Sharing/SocialShareButton';

import Leaderboard from '../../components/Score/Leaderboard';
import { joinedMonth } from '../../utils/profileCard';

import './UserProfile.css';

const UserProfile = ({ resolvedId } = {}) => {

  const { userId } = useParams();
  const { user: authUser, logout } = useAuth();
  const navigate = useNavigate();

  // State
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: '', username: '', bio: '', profilePicture: '', website: ''
  });
  const [toast, setToast] = useState({ show: false, message: '', type: 'info' });
  const [activeTab, setActiveTab] = useState('published');
  
  // YENİ: Takipçi/Takip Edilen Modalı için State
  const [followModal, setFollowModal] = useState({ show: false, type: 'followers' });

  // Determine target user
  const targetId = resolvedId || userId || authUser?.id;
  const isMe = authUser && targetId === authUser.id;

  // Queries
  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery(GET_USER_BY_ID, {
    variables: { id: targetId },
    skip: !targetId,
    fetchPolicy: 'network-only'
  });

  const { data: quotesData, loading: quotesLoading, error: quotesError } = useQuery(GET_QUOTES_BY_USER, {
    variables: { userId: targetId },
    skip: !targetId,
    fetchPolicy: 'network-only',
  });
  const userQuotes = (quotesData?.getQuotesByUser || []).filter(quote => quote.visibility !== 'PRIVATE' || isMe);

  const profile = data?.getUserById;
  useEffect(() => {
    if (!isMe && profile?.followStatus === 'PENDING') startPolling(15000);
    else stopPolling();
    return () => stopPolling();
  }, [isMe, profile?.followStatus, startPolling, stopPolling]);
  const canView = isMe || profile?.canViewProfile !== false;
  // Sunucu createdAt'i gizli profillerde de döndürür; damga yalnızca profil görülebiliyorsa çizilir.
  const joined = joinedMonth(profile?.createdAt);
  const canViewLibrary = isMe || profile?.canViewLibrary === true;
  const canViewFollowList = isMe || profile?.canViewFollowList !== false;
  const { data: savedBooksData, loading: savedBooksLoading, error: savedBooksError, refetch: refetchSavedBooks } = useQuery(GET_PROFILE_SAVED_BOOKS, {
    variables: { id: targetId },
    skip: !targetId || !profile || !canViewLibrary || activeTab !== 'saved',
    fetchPolicy: 'network-only',
  });
  const savedBooks = savedBooksData?.getUserById?.id === targetId ? savedBooksData.getUserById.savedBooks || [] : [];
  useEffect(() => {
    if (!profile) return;
    let meta = document.querySelector('meta[name="robots"]');
    const existed = Boolean(meta);
    const previous = meta?.getAttribute('content');
    if (!meta) { meta = document.createElement('meta'); meta.name = 'robots'; document.head.appendChild(meta); }
    meta.content = profile.isSearchIndexable ? 'index,follow' : 'noindex,nofollow';
    return () => { if (!existed) meta.remove(); else meta.setAttribute('content', previous || ''); };
  }, [profile]);

  const { data: scoreData } = useLiveScoreQuery(GET_USER_SCORE, {
    variables: { userId: targetId },
    skip: !targetId,
  });

  const { data: badgeData } = useLiveScoreQuery(GET_USER_BADGES, {
    variables: { userId: targetId },
    skip: !targetId,
  });

  const userScore = scoreData?.getUserScore;
  const userBadges = badgeData?.getUserBadges || [];

  const { data: followedBooksData } = useQuery(GET_FOLLOWED_BOOKS, {
  skip: !isMe,
});
const followedBooks = followedBooksData?.getFollowedBooks || [];

  // Mutations
  const [updateUser, { loading: updating }] = useMutation(UPDATE_USER_MUTATION, {
    onCompleted: updated => {
      setIsEditing(false);
      showToast('Profil başarıyla güncellendi.', 'success');
      if (resolvedId && updated?.updateProfile) navigate(profilePath(updated.updateProfile), { replace: true });
      refetch();
    },
    onError: (err) => showToast(err.message, 'error')
  });


  // Hooks
  const { getOrCreateConversation, loading: convLoading } = useGetOrCreateConversation();

  // Effects
  useEffect(() => {
    if (isEditing && profile) {
      setEditForm({
        fullName: profile.fullName || '',
        username: profile.username || '',
        bio: profile.bio || '',
        profilePicture: profile.profilePicture || '',
        website: profile.website || ''
      });
    }
  }, [isEditing, profile]);

  // HAYALET HESAP KONTROLÜ
  useEffect(() => {
    if (!loading && !error && data?.getUserById === null && isMe) {
      showToast("Oturumunuz geçersiz. Lütfen tekrar giriş yapın.", "error");
      logout();
      navigate('/login');
    }
  }, [loading, error, data, isMe, logout, navigate]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Handlers
  const showToast = (message, type = 'info') => 
    setToast({ show: true, message, type });


  const handleMessageClick = async () => {
    if (!authUser) {
      showToast('Mesaj göndermek için giriş yapmalısınız.', 'warning');
      return;
    }
    try {
      const conversation = await getOrCreateConversation(targetId);
      if (conversation?.id) {
        navigate(`/messages/${conversation.id}`);
      }
    } catch (err) {
      showToast('Konuşma başlatılamadı.', 'error');
    }
  };

  const handleSave = async () => {
    if (!editForm.username.trim()) {
      showToast("Kullanıcı adı zorunludur.", 'error');
      return;
    }
    await updateUser({ variables: { ...editForm } });
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const followerCount = profile?.followers?.length || 0;

  const totalViews = profile?.usersBooks?.reduce((sum, book) => 
    sum + (book.stats?.views || 0), 0) || 0;
  const totalLikes = profile?.usersBooks?.reduce((sum, book) => 
    sum + (book.stats?.likes || 0), 0) || 0;

  const publishedBooks = profile?.usersBooks?.filter(b => b.status !== 'DRAFT') || [];
  const draftBooks = profile?.usersBooks?.filter(b => b.status === 'DRAFT') || [];
  
  // YENİ: Modal Yardımcı Fonksiyonları
  const openModal = (type) => setFollowModal({ show: true, type });
  const closeModal = () => setFollowModal({ show: false, type: 'followers' });
  useEffect(() => {
    setActiveTab('published'); setIsEditing(false);
    setFollowModal({ show: false, type: 'followers' });
  }, [targetId]);

  if (loading) return <MainLayout><div className="loading-state"><div className="loading-spinner"></div></div></MainLayout>;

  if (error || !profile) {
    return (
      <MainLayout>
        <div className="error-state" role={error ? 'alert' : undefined} style={{ textAlign: 'center', padding: '100px 20px' }}>
          <Typography variant="h3" weight="bold">{error ? 'Profil yüklenemedi' : 'Kullanıcı Bulunamadı'}</Typography>
          <Typography variant="body" color="muted" className="mt-2 mb-4">
            {error ? 'Profil bilgilerine şu anda ulaşılamıyor. Lütfen yeniden deneyin.' : 'Aradığınız profil silinmiş veya hiç var olmamış olabilir.'}
          </Typography>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '20px' }}>
            {error && <Button variant="primary" onClick={() => refetch()}>Tekrar Dene</Button>}
            <Button variant={error ? 'outline' : 'primary'} onClick={() => navigate('/')}>Ana Sayfaya Dön</Button>
            {isMe && <Button variant="outline" onClick={handleLogout} icon={<Logout />}>Çıkış Yap</Button>}
          </div>
        </div>
      </MainLayout>
    );
  }
  return (
    <MainLayout>
      <div className="profile-page">
        <Container maxWidth="5xl">
          
          <div className="profile-header-card">
            {/* Kütüphane kartı başlığı: süs; ad ve kullanıcı adı aşağıda zaten okunuyor. */}
            <div className="library-card-strip" aria-hidden="true">
              <span>Okuyucu kartı</span>
              <span className="library-card-member">Üye: @{profile.username}</span>
            </div>

            <div className="header-left">
              <div className={`profile-photo${isEditing ? ' is-editing' : ''}`}>
              <div className="avatar-wrapper-lg">
                {isEditing ? (
                  <ImageUpload 
                    currentImage={editForm.profilePicture}
                    onUploadSuccess={(url) => setEditForm(prev => ({...prev, profilePicture: url}))}
                  />
                ) : profile.profilePicture ? (
                  <img src={profile.profilePicture} alt={profile.username} className="avatar-img-lg" 
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.target.onerror = null; 
                      e.target.style.display = 'none'; 
                    }}/>
                ) : (
                  <div className="avatar-placeholder-wrapper"><Person className="avatar-placeholder" /></div>
                )}
              </div>
              </div>
              
              {!isEditing && profile.isVerified && (
                <div className="verified-badge">
                  <Verified style={{ fontSize: '1rem' }} /><span>Doğrulanmış</span>
                </div>
              )}
            </div>

            <div className="header-center">
              {isEditing ? (
                <div className="edit-form-grid">
                   <Input label="Ad Soyad" value={editForm.fullName} onChange={(e) => setEditForm({...editForm, fullName: e.target.value})} />
                   <Input label="Kullanıcı Adı" value={editForm.username} onChange={(e) => setEditForm({...editForm, username: e.target.value})} required />
                   <Textarea label="Hakkımda" value={editForm.bio} onChange={(e) => setEditForm({...editForm, bio: e.target.value})} rows={3} />
                   <div className="edit-actions">
                     <Button variant="primary" onClick={handleSave} isLoading={updating} icon={<Save fontSize="small"/>}>Kaydet</Button>
                     <Button variant="outline" onClick={() => setIsEditing(false)} icon={<Cancel fontSize="small"/>}>İptal</Button>
                   </div>
                </div>
              ) : (
                <>
                  <div className="name-section">
                    <Typography variant="h2" weight="bold">{profile.fullName}</Typography>
                    <Typography variant="body" color="muted" className="username-text">@{profile.username}</Typography>
                  </div>
                  {canView && joined && <p className="stamp profile-joined-stamp">Kayıt: {joined}</p>}
                  
                  {profile.bio && (
                    <Typography variant="body" className="bio-text">{profile.bio}</Typography>
                  )}

                  {userBadges.length > 0 && (
                    <div className="profile-badges">
                      {userBadges.map(ub => (
                        <span key={ub.id} className="profile-badge" data-tooltip={`${ub.badge.name}: ${ub.badge.description}`}>
                          {ub.badge.icon}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="contact-info">
                    {isMe && <div className="contact-item"><Email fontSize="small" /><span>{profile.email}</span></div>}
                  </div>

                  <div className="profile-stats-row">
                    <div className="stat-item-profile">
                      {/* DÜZELTME: Başkasının profilinde taslaklar carousel'de
                          gösterilmiyor (publishedBooks), ama sayaç tüm
                          kitapları (taslaklar dahil) sayıyordu — bu da
                          "3 Books" yazıp yalnızca 2 kitap göstermeye
                          sebep oluyordu. Artık sayaç, ziyaretçiye göre
                          gerçekten görünen kitap sayısını yansıtıyor. */}
                      <span className="stat-value">
                        <CompactNumber value={isMe ? profile.usersBooks?.length : publishedBooks.length} />
                      </span>
                      <span className="stat-label">Kitaplar</span>
                    </div>
                    <div className="stat-divider"></div>
                    
                    {/* YENİ: Tıklanabilir Followers */}
                    <div className="stat-item-profile clickable" onClick={() => canViewFollowList && openModal('followers')}>
                      <span className="stat-value">{canViewFollowList ? <CompactNumber value={followerCount} /> : 'Gizli'}</span>
                      <span className="stat-label">Takipçiler</span>
                    </div>
                    <div className="stat-divider"></div>

                    {/* YENİ: Tıklanabilir Following */}
                    <div className="stat-item-profile clickable" onClick={() => canViewFollowList && openModal('following')}>
                      <span className="stat-value">{canViewFollowList ? <CompactNumber value={profile.following?.length} /> : 'Gizli'}</span>
                      <span className="stat-label">Takip Edilenler</span>
                    </div>
                    <div className="stat-divider"></div>
                    
                    <div className="stat-item-profile">
                      <span className="stat-value">⭐ <CompactNumber value={userScore?.totalPoints} /></span>
                      <span className="stat-label">Puan</span>
                    </div>
                  
                  </div>
                  
                  <div className="mini-stats-row">
                     <span><TrendingUp fontSize="small"/> <CompactNumber value={totalViews} /> görüntülenme</span>
                     <span>&bull;</span>
                     <span><Star fontSize="small"/> <CompactNumber value={totalLikes} /> beğeni</span>
                  </div>
                </>
              )}
            </div>

            <div className="header-right">
              {!isEditing && <SocialShareButton type="PROFILE" id={targetId} label="Profili paylaş" />}
              {isMe ? (
                !isEditing && (
                  <div className="my-actions">
                    <Link to="/funding-history" className="btn btn-outline btn-medium profile-funding-link" title="Desteklerim ve ön siparişlerim">
                      <Receipt fontSize="small" />
                      <span>Desteklerim</span>
                    </Link>
                    <Button variant="outline" onClick={() => setIsEditing(true)} icon={<Edit fontSize="small"/>}>Düzenle</Button>
                    <Button variant="outline" onClick={handleLogout} icon={<Logout fontSize="small"/>}>Çıkış Yap</Button>
                  </div>
                )
              ) : (
                <div className="other-actions">
                  <UserFollowButton key={targetId} targetId={targetId} status={profile.followStatus}
                    onUpdate={refetch} showToast={showToast} />
                  {profile.followStatus === 'PENDING' && <span role="status">Takip isteği onay bekliyor.</span>}

                  <Button
                    variant="outline"
                    disabled={!profile.canMessage}
                    title={!profile.canMessage ? 'Bu kullanıcı mesaj almayı sınırlandırmış.' : undefined}
                    onClick={handleMessageClick}
                    isLoading={convLoading}
                    icon={<Chat fontSize="small" />}
                  >
                    Mesaj Gönder
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* DÜZELTME: Tab çubuğu artık ziyaretçiler için de gösteriliyor
              (sadece isMe değil), ama sekmeler filtreleniyor. Kaydedilenler,
              Taslaklar, Takip ve Ayarlar profil sahibine özel kalıyor —
              Takip özellikle GET_FOLLOWED_BOOKS sorgusu bir userId parametresi
              almadığı için (her zaman giriş yapmış kullanıcıyı baz alıyor),
              backend değişmeden ziyaretçiye açılamaz. Alıntılar ise
              GET_QUOTES_BY_USER zaten targetId ile sorgulandığı için
              herkese güvenle açılabiliyor. */}
          <div className="tabs-wrapper">
            <button className={`tab-btn ${activeTab === 'published' ? 'active' : ''}`} onClick={() => setActiveTab('published')}>
              <Book /><span>Yayınlananlar</span>
            </button>

            {canViewLibrary && (
              <button className={`tab-btn ${activeTab === 'saved' ? 'active' : ''}`} onClick={() => setActiveTab('saved')}>
                <Bookmark /><span>Dijital Kitaplık</span>
              </button>
            )}

            {canViewLibrary && <button className={`tab-btn ${activeTab === 'printed-read' ? 'active' : ''}`} onClick={() => setActiveTab('printed-read')}>
              <Book /><span>Okuduğum Basılı Kitaplar</span>
            </button>}

            {isMe && (
              <button className={`tab-btn ${activeTab === 'drafts' ? 'active' : ''}`} onClick={() => setActiveTab('drafts')}>
                <Edit /><span>Taslaklar</span>
                {draftBooks?.length > 0 && (
                  <CompactNumber className="draft-count-badge" value={draftBooks.length} />
                )}
              </button>
            )}

            <button className={`tab-btn ${activeTab === 'quotes' ? 'active' : ''}`} onClick={() => setActiveTab('quotes')}>
              <FormatQuote /><span>Alıntılar</span>
              {userQuotes.length > 0 && (
                <CompactNumber className="draft-count-badge" value={userQuotes.length} />
              )}
            </button>

            {isMe && (
              <button 
                className={`tab-btn ${activeTab === 'followed' ? 'active' : ''}`} 
                onClick={() => setActiveTab('followed')}
              >
                <span>Takip</span>
                {followedBooks.length > 0 && (
                  <CompactNumber className="draft-count-badge" value={followedBooks.length} />
                )}
              </button>
            )}

            {isMe && (
              <button className={`tab-btn ${activeTab === 'activity' ? 'active' : ''}`} onClick={() => setActiveTab('activity')}>
                <TrendingUp fontSize="small" /><span>Aktiflik</span>
              </button>
            )}

            {isMe && (
              <button
                className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
                onClick={() => setActiveTab('settings')}
              >
                <Settings fontSize="small" />
                <span>Ayarlar</span>
              </button>
            )}
          </div>

          <div className="books-section">
            {!canView && <p role="status">Bu profil yalnızca takipçilere açık. İçerikleri görmek için kullanıcıyı takip edin.</p>}
            {canView && activeTab === 'published' && (
              <BookCarousel books={publishedBooks} loading={loading} />
            )}
            {canViewLibrary && activeTab === 'saved' && (
              savedBooksError ? <div className="ui-notice ui-notice--error" role="alert">
                Dijital kitaplık yüklenemedi. <Button variant="link" onClick={() => refetchSavedBooks()}>Tekrar Dene</Button>
              </div> : <BookCarousel books={savedBooks.filter(book => book.kind !== 'PRINTED')} loading={savedBooksLoading} />
            )}
            {isMe && activeTab === 'drafts' && (
              <BookCarousel books={draftBooks} loading={loading} />
            )}
            {canViewLibrary && activeTab === 'printed-read' && <PrintedReadingLibrary key={`${targetId}:${authUser?.id || 'guest'}`} userId={targetId} />}
            {canView && activeTab === 'quotes' && (
              <div>
                {quotesLoading ? <p role="status">Alıntılar yükleniyor…</p> : quotesError ? <p role="alert">Alıntılar yüklenemedi.</p> : <>
                {userQuotes.length === 0 ? (
                  <Typography variant="body" color="muted">Henüz alıntı yok.</Typography>
                ) : (
                  <ProfileQuoteGroups quotes={userQuotes} />
                )}
                </>}
              </div>
            )}
            {isMe && activeTab === 'followed' && (
              <BookCarousel books={followedBooks} loading={false} />
            )}

            {isMe && activeTab === 'activity' && <Leaderboard variant="section" />}

            {isMe && activeTab === 'settings' && (
              <UserSettings
                key={profile.id}
                profile={profile}
                onUpdate={() => refetch()}
                showToast={showToast}
              />
            )}
          </div>

        </Container>
      </div>

      {/* YENİ: Takipçiler / Takip Edilenler Modalı */}
      {followModal.show && (
        <div className="follow-modal-overlay" onClick={closeModal}>
          <div className="follow-modal-content" onClick={e => e.stopPropagation()}>
            <div className="follow-modal-header">
              <Typography variant="h5" weight="bold">
                {followModal.type === 'followers' ? 'Takipçiler' : 'Takip Edilenler'}
              </Typography>
              <button className="close-modal-btn" onClick={closeModal}><Close /></button>
            </div>
            
            <div className="follow-modal-list">
              {(() => {
                const listData = followModal.type === 'followers' ? profile.followers : profile.following;
                
                if (!listData || listData.length === 0) {
                  return (
                    <div className="follow-modal-empty">
                      <Typography color="muted">Burada henüz kimse yok.</Typography>
                    </div>
                  );
                }

                return listData.map((user) => {
                  // Eger API sadece ID dönüyorsa listeleme kisitli olur, ideal olan obje donmesidir.
                  const uid = typeof user === 'object' ? user.id : user;
                  const uName = typeof user === 'object' ? user.fullName : 'Kullanıcı';
                  const uUsername = typeof user === 'object' ? user.username : uid;
                  const uPic = typeof user === 'object' ? user.profilePicture : null;

                  return (
                    <div 
                      key={uid} 
                      className="follow-user-item" 
                      onClick={() => {
                        closeModal();
                        navigate(profilePath(typeof user === 'object' ? user : { id: uid }));
                      }}
                    >
                      <div className="follow-user-avatar">
                        {uPic ? (
                          <img src={uPic} alt={uUsername} referrerPolicy="no-referrer" />
                        ) : (
                          <Person />
                        )}
                      </div>
                      <div className="follow-user-info">
                        <span className="follow-user-name">{uName}</span>
                        <span className="follow-user-username">@{uUsername}</span>
                      </div>
                      {isMe && followModal.type === 'followers' && <RemoveFollowerButton
                        followerId={uid} username={uUsername} onUpdate={refetch} showToast={showToast}
                      />}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      <Toast isVisible={toast.show} message={toast.message} type={toast.type} onClose={() => setToast({...toast, show: false})} />
    </MainLayout>
  );
};

export default UserProfile;
