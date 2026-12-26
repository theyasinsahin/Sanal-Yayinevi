import ClassificationSummary from '../../components/Books/Classification/ClassificationSummary';
import CompactNumber from '../../components/UI/CompactNumber';
import MentionInput from '../../components/Mentions/MentionInput';
import ClassificationEditor from '../../components/Books/Classification/ClassificationEditor';
import { useAuth } from '../../context/AuthContext';
import { profilePath, readerPath } from '../../utils/publicPaths';
import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useMutation } from '@apollo/client';
import { 
  ArrowBack, 
  FavoriteBorder, 
  Favorite, 
  BookmarkBorder, 
  Bookmark, 
  MenuBook, 
  Edit,
  Delete,
  CardGiftcard,
  Comment as CommentIcon
} from '@mui/icons-material';

// --- GRAPHQL ---
import { GET_BOOK_DETAIL } from '../../graphql/queries/book';
import { GET_BOOK_VIEWER, ME_QUERY } from '../../graphql/queries/user';
import { LIKE_BOOK_MUTATION, DELETE_BOOK_MUTATION, UPDATE_BOOK_STATUS_MUTATION } from '../../graphql/mutations/book';
import { TOGGLE_SAVED_BOOK_MUTATION } from '../../graphql/mutations/user';
import { CREATE_COMMENT_MUTATION } from '../../graphql/mutations/comment';
import { GET_COMMENTS_BY_BOOK_ID } from '../../graphql/queries/comment';

// --- UI KIT ---
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { Typography } from '../../components/UI/Typography';
import { Button } from '../../components/UI/Button';
import { Toast } from '../../components/UI/Toast';
import ShowMore, { SHOW_MORE_STEP } from '../../components/UI/ShowMore';
import { Textarea } from '../../components/UI/Textarea';
import ReportButton from '../../components/Moderation/ReportButton';
import BookFollowButton from '../../components/Books/BookFollowButton';
import ConfirmDialog from '../../components/UI/ConfirmDialog';
import BookReaders from '../../components/Books/BookReaders';
import { publicationConfirmations } from '../../utils/publicationConfirmations';
import BookQuotesSection from '../../components/Books/BookQuotesSection';
import CatalogBackLink from '../../components/Books/CatalogBackLink';

// --- COMPONENTS ---
import CommentList from '../../components/Comments/CommentList';
import BookFundingPanel from '../../components/PrintFunding/BookFundingPanel';
import PrintedBookDetail from '../../components/Books/PrintedBookDetail';
import BookShareButton from '../../components/Books/BookShareButton';

import { Book3D } from '../../components/UI/Book3D';
import { getOptimizedImage } from '../../utils/ImageUtils';
import { bookStatusStamp } from '../../utils/bookStatus';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import './BookDetail.css';
import { useRegistration, useRestoredRegistration } from '../../hooks/useRegistration';

// İçindekilerde, okuyucu kenar çubuğundaki etiketlerle aynı dil kullanılır.
const chapterAccessLabel = chapter => {
  if (chapter.isHidden || chapter.accessStatus === 'HIDDEN') return 'Okuyuculara kapalı';
  if (chapter.accessStatus === 'REGISTRATION_REQUIRED') return 'Ücretsiz üyelikle oku';
  if (chapter.accessStatus === 'UNAVAILABLE') return 'Artık erişilebilir değil';
  return null;
};

// Açılış ekranındaki özet bu uzunluğu aşarsa "Devamını oku" tam metne götürür.
const BLURB_LIMIT = 220;

const BookDetailPage = ({ resolvedId } = {}) => {
  const params = useParams();
  const id = resolvedId || params.id;
  const navigate = useNavigate();
  const { hash, pathname } = useLocation();
  const { user } = useAuth();
  const currentUserId = user?.id;
  const requestRegistration = useRegistration();
  const restoredComment = useRestoredRegistration('comment', { bookId: id });
  const restoredSave = useRestoredRegistration('save', { bookId: id });
  const restoredLike = useRestoredRegistration('like', { bookId: id });
  // Kapak sayfası: geniş ekranda CSS 3D kitap, dar ekranda düz kapak (tek kavram, üst üste binmez).
  const coverIn3D = useMediaQuery('(min-width: 768px)');
  const [commentText, setCommentText] = useState("");
  const [commentSpoiler, setCommentSpoiler] = useState(false);
  // The contents list starts at five chapters; "Devamını gör" reveals five more each time.
  const [visibleChapters, setVisibleChapters] = useState(SHOW_MORE_STEP);
  const [toast, setToast] = useState({ show: false, message: '', type: 'info' });
  const [pendingStatus, setPendingStatus] = useState(null);

  const [optimisticLiked, setOptimisticLiked] = useState(null);
  const [optimisticSaved, setOptimisticSaved] = useState(null);
  const [optimisticLikeCount, setOptimisticLikeCount] = useState(null);

  useEffect(() => {
    setOptimisticLiked(null);
    setOptimisticSaved(null);
    setOptimisticLikeCount(null);
    setCommentText('');
  }, [currentUserId]);
  useEffect(() => { if (restoredComment) setCommentText(restoredComment.draft || ''); }, [restoredComment]);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  // --- QUERIES ---
  const { data: bookData, loading: bookLoading, error: bookError, refetch: refreshBook } = useQuery(GET_BOOK_DETAIL, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });

  const { 
    data: commentsData, 
    loading: commentsLoading,
    refetch: refetchComments
  } = useQuery(GET_COMMENTS_BY_BOOK_ID, {
    variables: { bookId: id },
    fetchPolicy: "cache-and-network"
  });

  const book = bookData ? bookData.getBookById : null;
  useEffect(() => {
    if (restoredSave || restoredLike) document.getElementById(restoredSave ? 'book-save' : 'book-like')?.focus();
  }, [restoredSave, restoredLike, book]);
  const hasContent = book?.chapters?.some(chapter => chapter.wordCount > 0);
  useEffect(() => {
    if (book && hash === '#comments') document.getElementById('comments')?.scrollIntoView?.({ block: 'start' });
  }, [book, hash]);
  const rawComments = commentsData ? commentsData.getCommentsByBookId : [];

  const { data: currentUserData } = useQuery(GET_BOOK_VIEWER, {
    variables: { id: currentUserId },
    skip: !currentUserId, 
  });

  // --- MUTATIONS ---
  const [deleteBook, { loading: deleting }] = useMutation(DELETE_BOOK_MUTATION, {
    refetchQueries: [{ query: ME_QUERY }],
    onCompleted: () => navigate('/profile'),
    onError: (err) => showToast(err.message, 'error')
  });

  const [likeBook] = useMutation(LIKE_BOOK_MUTATION);
  const [publishBook, { loading: publishing }] = useMutation(UPDATE_BOOK_STATUS_MUTATION, {
    refetchQueries: [{ query: GET_BOOK_DETAIL, variables: { id } }],
    awaitRefetchQueries: true,
  });
  const [toggleSavedBook] = useMutation(TOGGLE_SAVED_BOOK_MUTATION);
  
  const [createComment, { loading: commentSending }] = useMutation(CREATE_COMMENT_MUTATION, {
    onCompleted: () => {
      setCommentText("");
      setCommentSpoiler(false);
      showToast('Yorum gönderildi', 'success');
      refetchComments();
    },
    onError: (err) => {
      console.log("Mutation Hatası:", err);
      showToast(err.message || "Bir hata oluştu", 'error');
    }
  });

  // --- HANDLERS ---
  const showToast = (message, type = 'info') => {
    setToast({ show: true, message, type });
  };

  const handleDelete = async () => {
    if (window.confirm("Bu kitabı kalıcı olarak silmek istediğinize emin misiniz?")) {
       await deleteBook({ variables: { id } });
    }
  };

  const handlePublish = () => {
    if (!hasContent) { showToast('Yayınlamak için en az bir bölüme metin ekleyin.', 'error'); return; }
    setPendingStatus('WRITING');
  };
  const handlePublicationStatus = status => setPendingStatus(status);
  const publicationSuccess = { WRITING: 'Kitabınız yayınlandı ve okuyuculara açıldı.', DRAFT: 'Kitabınız taslağa çekildi.' };
  const confirmPublicationStatus = async () => {
    const status = pendingStatus;
    setPendingStatus(null);
    try {
      await publishBook({ variables: { bookId: book.id, status } });
      // No separate "finish writing" step: confirming the support fund marks the book complete and opens the application.
      if (status === 'COMPLETED') navigate(`/print/${book.id}`);
      else showToast(publicationSuccess[status], 'success');
    } catch (error) { showToast(error.message || 'Yayın durumu değiştirilemedi. Lütfen tekrar deneyin.', 'error'); }
  };

  const handleLike = async () => {
    if (!currentUserId) return requestRegistration({ action: 'like', bookId: id });
    const currentlyLiked = optimisticLiked !== null ? optimisticLiked : isLikedFromServer;
    const currentCount = optimisticLikeCount !== null ? optimisticLikeCount : (book.stats?.likes || 0);
    setOptimisticLiked(!currentlyLiked);
    setOptimisticLikeCount(currentlyLiked ? currentCount - 1 : currentCount + 1);
    try { 
      await likeBook({ variables: { bookId: book.id } }); 
    } catch (err) { 
      setOptimisticLiked(currentlyLiked);
      setOptimisticLikeCount(currentCount);
      showToast("Beğeni işlemi başarısız", 'error');
    }
  };

  const handleSave = async () => {
    if (!currentUserId) return requestRegistration({ action: 'save', bookId: id });
    const currentlySaved = optimisticSaved !== null ? optimisticSaved : isSavedFromServer;
    setOptimisticSaved(!currentlySaved);
    showToast(!currentlySaved ? 'Kitaplığına eklendi' : 'Kitaplıktan çıkarıldı', 'success');
    try {
      await toggleSavedBook({
        variables: { bookId: book.id },
        refetchQueries: [{ query: GET_BOOK_VIEWER, variables: { id: currentUserId } }]
      });
    } catch (err) { 
      setOptimisticSaved(currentlySaved);
      showToast("Kaydetme işlemi başarısız", 'error');
    }
  };

  const handleCommentSubmit = async () => {
    if (!currentUserId) return requestRegistration({ action: 'comment', bookId: id, draft: commentText, returnTo: `${pathname}#comments` });
    if (!commentText.trim()) return; 
    try {
        await createComment({ 
            variables: { 
                bookId: book.id, 
                content: commentText,
                ...(commentSpoiler ? { isSpoiler: true } : {})
            } 
        });
    } catch (e) {
        console.log("Hata yakalandı (Graceful handling)");
    }
  };

  // --- RENDER CHECKS ---
  if (bookLoading) return (
    <MainLayout>
      <div className="book-detail-page">
        <Container maxWidth="5xl">
          <div className="back-link" style={{ width: 140, height: 20, background: 'var(--skeleton-base)', borderRadius: 6 }} />
          <div className="book-detail-grid">
            <aside className="left-panel">
              <div className="cover-wrapper">
                <div style={{
                  width: '100%',
                  aspectRatio: '2/3',
                  background: 'var(--skeleton-base)',
                  borderRadius: 12,
                  animation: 'shimmer 1.5s ease-in-out infinite'
                }} />
              </div>
              <div className="meta-info-card">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="meta-row" style={{ gap: '0.5rem' }}>
                    <div style={{ width: 80, height: 14, background: 'var(--skeleton-base)', borderRadius: 4 }} />
                    <div style={{ width: 60, height: 14, background: 'var(--skeleton-base)', borderRadius: 4 }} />
                  </div>
                ))}
              </div>
            </aside>
            <main className="right-panel">
              <div className="book-header">
                <div style={{ width: '75%', height: 36, background: 'var(--skeleton-base)', borderRadius: 8, marginBottom: '0.75rem' }} />
                <div style={{ width: '40%', height: 36, background: 'var(--skeleton-base)', borderRadius: 8, marginBottom: '1rem' }} />
                <div style={{ width: 160, height: 16, background: 'var(--skeleton-base)', borderRadius: 4 }} />
              </div>
              <div className="action-toolbar">
                <div className="primary-actions">
                  <div style={{ width: 140, height: 44, background: 'var(--skeleton-base)', borderRadius: 8 }} />
                  <div style={{ width: 140, height: 44, background: 'var(--skeleton-base)', borderRadius: 8 }} />
                </div>
                <div className="secondary-actions">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} style={{ width: 40, height: 40, background: 'var(--skeleton-base)', borderRadius: 8 }} />
                  ))}
                </div>
              </div>
              <div className="description-box">
                <div style={{ width: 140, height: 22, background: 'var(--skeleton-base)', borderRadius: 6, marginBottom: '1rem' }} />
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} style={{ width: i === 4 ? '60%' : '100%', height: 14, background: 'var(--skeleton-base)', borderRadius: 4, marginBottom: '0.5rem' }} />
                ))}
              </div>
            </main>
          </div>
        </Container>
      </div>
    </MainLayout>
  );

  if (bookError) return (
    <MainLayout>
      <Container maxWidth="5xl">
        <div style={{ textAlign: 'center', padding: '5rem 1rem' }}>
          <Typography variant="h4" weight="bold">Kitap açılamadı</Typography>
          <Typography variant="body" color="muted" style={{ marginTop: '0.5rem' }}>
            Bu kitaba şu an ulaşılamıyor. Silinmiş ya da geçici bir sorun yaşanıyor olabilir.
          </Typography>
          <div style={{ marginTop: '1.5rem', display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
            <Button variant="outline" onClick={() => window.location.reload()}>Tekrar Dene</Button>
            <Link to="/feed" style={{ textDecoration: 'none' }}>
              <Button variant="primary">Kitaplığa Dön</Button>
            </Link>
          </div>
        </div>
      </Container>
    </MainLayout>
  );  
  
  if (!book) return <MainLayout><Container maxWidth="5xl"><section className="printed-panel"><Typography variant="h2">Kitap bulunamadı</Typography><p>Bu kayıt henüz yayımlanmamış veya erişime kapalı olabilir.</p><Link className="ui-text-link" to="/printed-books">Basılı kitaplara dön</Link></section></Container></MainLayout>;
  if (book.kind === 'PRINTED') return <><PrintedBookDetail book={book} comments={rawComments} commentsLoading={commentsLoading} currentUserId={currentUserId} commentText={commentText} onCommentChange={event => setCommentText(event.target.value)} onCommentSubmit={handleCommentSubmit} commentSending={commentSending} refresh={refreshBook} /><Toast isVisible={toast.show} message={toast.message} type={toast.type} onClose={() => setToast({ ...toast, show: false })} /></>;

  // --- VARIABLES ---
  const author = book.author;
  const isAuthor = currentUserId && book.authorId === currentUserId;
  const isDraft = (book.digitalStatus || (book.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')) === 'DRAFT';
  const isCompleted = book.writingStatus ? book.writingStatus === 'COMPLETED' : ['COMPLETED', 'FUNDING', 'FUNDED', 'PUBLISHED'].includes(book.status);
  const viewer = currentUserId && currentUserData?.getUserById?.id === currentUserId ? currentUserData.getUserById : null;
  const isAdmin = viewer?.role === 'ADMIN';

  const isLikedFromServer = book.likedBy && currentUserId ? book.likedBy.includes(currentUserId) : false;
  const savedBooks = viewer?.savedBooks || [];
  const isSavedFromServer = savedBooks.some(sb => (typeof sb === 'string' ? sb : sb.id) === book.id);

  const isLiked = optimisticLiked !== null ? optimisticLiked : isLikedFromServer;
  const isSaved = optimisticSaved !== null ? optimisticSaved : isSavedFromServer;
  const likeCount = optimisticLikeCount !== null ? optimisticLikeCount : (book.stats?.likes || 0);

  const displayAuthorName = author?.fullName || author?.username || "Bilinmeyen Yazar";
  const formattedPublishDate = book.publishDate ? new Date(book.publishDate).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  return (
    <MainLayout>
      <div className="book-detail-page">
        <Container maxWidth="5xl">
          
          <CatalogBackLink to="/feed" className="back-link">
            <ArrowBack fontSize="small" /> Kitaplığa Dön
          </CatalogBackLink>

          <section className="detail-hero" aria-label="Kitabın başlık sayfası">
            <div className={`detail-cover-page${coverIn3D ? ' detail-cover-page--3d' : ''}`} data-testid="detail-cover-page">
              {coverIn3D
                ? <Book3D src={book.imageUrl ? getOptimizedImage(book.imageUrl, 480, 720) : ''} alt={book.title} size="lg" angle={-18} loading="eager" className="detail-cover-3d" />
                : <img src={book.imageUrl ? getOptimizedImage(book.imageUrl, 720, 1120) : '/images/book-placeholder.svg'}
                  alt={book.title} loading="eager" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = '/images/book-placeholder.svg'; }} />}
            </div>
            <div className="detail-title-page">
              <div className="detail-eyebrow">
                <p className="type-label">Betik · Kitap</p>
                {bookStatusStamp(book.status) && <span className="detail-publication-stamp">{bookStatusStamp(book.status)}</span>}
              </div>
              <div className="book-header">
                <Typography variant="h1" weight="bold" className="book-title-lg">{book.title}</Typography>
                <div className="author-link-wrapper">
                  <Typography variant="body" color="muted">Yazar:</Typography>
                  <Link to={profilePath(book.author || { id: book.authorId })} className="author-link">{displayAuthorName}</Link>
                </div>
              </div>
              <ClassificationSummary book={book} compact />
              <dl className="meta-info-card">
                <div className="meta-row"><dt className="meta-label">Sayfa</dt><dd className="meta-value">{book.pageCount}</dd></div>
                {book.chapters?.length > 0 && <div className="meta-row"><dt className="meta-label">Bölüm</dt><dd className="meta-value"><a href="#icindekiler" className="meta-link">{book.chapters.length}</a></dd></div>}
                {formattedPublishDate && <div className="meta-row"><dt className="meta-label">Yayın</dt><dd className="meta-value">{formattedPublishDate}</dd></div>}
                <div className="meta-row"><dt className="meta-label">Beğeni</dt><dd className="meta-value"><CompactNumber value={likeCount} label="beğeni" /></dd></div>
              </dl>
              {book.description && <div className="detail-blurb">
                <p className="detail-blurb-text">{book.description}</p>
                {book.description.length > BLURB_LIMIT && <a className="detail-blurb-more" href="#ozet">Devamını oku</a>}
              </div>}
              <div className="action-toolbar">
                <div className="primary-actions">
                  <Link to={readerPath(book)} className="btn btn-primary btn-large">
                    <MenuBook aria-hidden="true" /> Kitabı Oku
                  </Link>
                  <Link to={`/donate/${book.id}`} className="btn btn-outline btn-large">
                    <CardGiftcard aria-hidden="true" /> Destek Ol
                  </Link>
                </div>
                {/* Ş6: takip etmek ikincil ikonların arasında kaybolmasın; okuma eylemlerinin hemen altında. */}
                <div className="detail-follow-row">
                  <BookFollowButton bookId={book.id} prominent />
                  <span className="detail-follow-hint">Yeni bölüm eklenince bildirim al.</span>
                </div>
                <div className="secondary-actions">
                   <button
                     type="button"
                     id="book-like" onClick={handleLike}
                     className={`book-icon-action${isLiked ? ' is-active' : ''}`}
                     aria-label={isLiked ? 'Beğeniyi kaldır' : 'Beğen'}
                     aria-pressed={isLiked}
                     title={isLiked ? 'Beğeniyi kaldır' : 'Beğen'}
                   >
                     {isLiked ? <Favorite aria-hidden="true" /> : <FavoriteBorder aria-hidden="true" />}
                   </button>
                   <button
                     type="button"
                     id="book-save" onClick={handleSave}
                     className={`book-icon-action book-icon-action--labelled${isSaved ? ' is-active' : ''}`}
                     aria-label={isSaved ? 'Kaydedildi, kayıtlılardan çıkar' : 'Kitaplığıma kaydet'}
                     aria-pressed={isSaved}
                     title={isSaved ? 'Kayıtlılardan çıkar' : 'Kitaplığıma kaydet'}
                   >
                     {/* Testte yalnız ikon yorum düğmesi sanıldı; görünür etiket bunu önler. */}
                     {isSaved ? <Bookmark aria-hidden="true" /> : <BookmarkBorder aria-hidden="true" />}
                     <span aria-hidden="true">{isSaved ? 'Kaydedildi' : 'Kaydet'}</span>
                   </button>
                   {book.status !== 'DRAFT' && <BookShareButton book={book} variant="ghost" />}
                   {!isDraft && <ReportButton type="BOOK" id={book.id} ownerId={book.author?.id || book.authorId} label="Kitabı şikayet et" />}
                </div>
              </div>
              {isAuthor && (
                <Link to={`/dashboard/${book.id}`} className="btn btn-outline btn-small detail-write-link">
                  <Edit fontSize="small" aria-hidden="true" /> Yazmaya Devam Et
                </Link>
              )}
            </div>
          </section>
          <div className="book-detail-grid detail-body">
            <main className="right-panel">
              {/* Taslak kitapta da aynı yayın kutusu: testte "Yayınla" butonu Sil'in yanında gözden kaçıyordu. */}
              {isAuthor && isDraft && <section className="book-publication-actions book-publication-actions--draft" aria-label="Yayın yönetimi">
                <div><strong>Kitabınız taslak; yalnızca siz görüyorsunuz</strong>
                  <p>{hasContent ? 'Hazır olduğunuzda yayınlayarak okuyuculara açabilirsiniz.' : 'Yayınlamak için önce en az bir bölüme metin ekleyin.'}</p>
                </div>
                <div className="book-publication-buttons">
                  {hasContent ? <Button variant="primary" size="small" onClick={handlePublish} isLoading={publishing} disabled={deleting}>Yayınla (Görünür Yap)</Button>
                    : <Link to={`/dashboard/${book.id}`} className="btn btn-primary btn-small">Bölüm yaz</Link>}
                </div>
              </section>}
              {isAuthor && !isDraft && <section className="book-publication-actions" aria-label="Yayın yönetimi">
                <div><strong>{book.editLocked ? 'Destek kampanyası sürüyor' : 'Kitabınız okuyuculara görünüyor'}</strong>
                  <p>{book.editLocked ? 'Kampanya süresince bölümler ve kitap bilgileri değiştirilemez.' : 'Yazmaya devam edebilirsiniz; okurlar yeni bölümleri görür. Hazır olduğunuzda destek fonuna başvurabilirsiniz.'}</p>
                </div>
                <div className="book-publication-buttons">
                  {!book.editLocked && <Button variant="danger" size="small" onClick={() => handlePublicationStatus('DRAFT')} disabled={deleting} isLoading={publishing}>Taslağa Çek</Button>}
                  {isCompleted || book.editLocked ? <Link to={`/print/${book.id}`} className={`btn btn-primary btn-small${deleting || publishing ? ' is-disabled' : ''}`} aria-disabled={deleting || publishing || undefined}>{book.editLocked ? 'Kampanyayı gör' : 'Destek Fonu İçin Başvur / Başvurumu Gör'}</Link>
                    : <Button variant="primary" size="small" onClick={() => handlePublicationStatus('COMPLETED')} disabled={deleting || !hasContent} isLoading={publishing}>Destek Fonu İçin Başvur</Button>}
                </div>
              </section>}
              {isAuthor && book.kind !== 'PRINTED' && !isDraft && <div className="detail-readers"><BookReaders bookId={book.id} /></div>}
              {(isAuthor || isAdmin) && (
                <div className="admin-actions">
                   <Button 
                     variant="danger" 
                     size="small" 
                     onClick={handleDelete} 
                     isLoading={deleting}
                     disabled={publishing}
                     icon={<Delete fontSize="small"/>}
                   >
                     Sil
                   </Button>
                </div>
              )}

              {book.description?.length > BLURB_LIMIT && <div className="description-box" id="ozet">
                <Typography variant="h5" tag="h2" weight="bold" className="detail-section-title">Hikaye Özeti</Typography>
                <Typography variant="body" className="book-description-text">
                  {book.description}
                </Typography>
              </div>}
              <ClassificationSummary book={book} />
              {(isAuthor || isAdmin) && <ClassificationEditor key={book.id} book={book} />}
              <BookFundingPanel bookId={book.id} />
              {book.chapters?.length > 0 && <section className="detail-contents" id="icindekiler" aria-labelledby="detail-contents-title">
                <Typography variant="h5" tag="h2" className="detail-section-title" id="detail-contents-title">İçindekiler <span className="detail-contents-count">· {book.chapters.length} bölüm</span></Typography>
                <ol>{book.chapters.slice(0, visibleChapters).map((chapter, index) => {
                  const access = chapterAccessLabel(chapter);
                  return <li key={chapter.id} className={access ? 'contents-restricted' : undefined}>
                    <Link to={`${readerPath(book)}?chapter=${encodeURIComponent(chapter.id)}`}>
                      <span className="contents-number">{String(index + 1).padStart(2, '0')}</span>
                      <span className="contents-title">{chapter.title}{access && <span className="contents-access">{access}</span>}</span>
                      <span className="contents-leader" aria-hidden="true" />
                      {chapter.pageCount > 0 && <span className="contents-pages">{chapter.pageCount} s.</span>}
                    </Link>
                  </li>;
                })}</ol>
                <ShowMore remaining={book.chapters.length - visibleChapters} onClick={() => setVisibleChapters(count => count + SHOW_MORE_STEP)} />
              </section>}


              {!isDraft && <BookQuotesSection book={book} />}

              <div className="comments-wrapper" id="comments">
                <Typography variant="h5" tag="h2" weight="bold" className="detail-section-title">
                  Yorumlar (<CompactNumber value={rawComments.length} />)
                </Typography>
                
                <div className="comment-input-area">
                  <MentionInput as={Textarea}
                    name="comment"
                    placeholder="Yorumunuzu buraya yazın..."
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    rows={3}
                  />
                  <div className="comment-submit-row">
                    {currentUserId && <label className="comment-spoiler-check"><input type="checkbox" checked={commentSpoiler} onChange={event => setCommentSpoiler(event.target.checked)} /> Yorumum sürprizbozan içeriyor</label>}
                    <Button 
                      variant="primary" 
                      onClick={handleCommentSubmit} 
                      isLoading={commentSending}                      
                      icon={<CommentIcon fontSize="small"/>}
                    >
                      Gönder
                    </Button>
                  </div>
                </div>

                {commentsLoading ? (
                  <div className="comments-loading" role="status">Yorumlar yükleniyor...</div>
                ) : (
                  <CommentList 
                    comments={rawComments}
                    currentUserId={currentUserId}
                    bookId={id}
                  />
                )}
              </div>

            </main>
          </div>
        </Container>
      </div>

      {pendingStatus && <ConfirmDialog {...publicationConfirmations[pendingStatus]}
        onConfirm={confirmPublicationStatus} onCancel={() => setPendingStatus(null)} />}
      <Toast 
        isVisible={toast.show}
        message={toast.message}
        type={toast.type}
        onClose={() => setToast({ ...toast, show: false })}
      />
    </MainLayout>
  );
};

export default BookDetailPage;
