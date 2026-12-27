import ChapterMusicSection from '../../components/ChapterMusic/ChapterMusicSection';
import { hasChapterContent } from '../../utils/chapterContent';
import ClassificationEditor from '../../components/Books/Classification/ClassificationEditor';
import BookCoverChanger from '../../components/Books/BookCoverChanger';
import { bookPath, readerPath } from '../../utils/publicPaths';
import React, { Suspense, lazy, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, Link, useBlocker, useLocation } from 'react-router-dom';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { 
  Add, 
  Save, 
  FolderOpen, 
  MenuOpen,
  Close,
  Visibility, 
  VisibilityOff,
  Delete,
  ArrowBack,
  Home,
  ExpandLess,
  ExpandMore,
  CheckCircle
} from '@mui/icons-material';

// --- LOGIC & DATA ---
import { useQuery, useMutation } from '@apollo/client';
import { GET_BOOK_BY_ID } from '../../graphql/queries/book'; 
import { UPDATE_BOOK_STATUS_MUTATION } from '../../graphql/mutations/book';
import { CREATE_CHAPTER_MUTATION, UPDATE_CHAPTER_MUTATION, DELETE_CHAPTER_MUTATION, SET_CHAPTER_VISIBILITY } from '../../graphql/mutations/chapter';
import { parseContentToPages } from '../../utils/htmlPageSplitter';
import useChapterAutosave from '../../hooks/useChapterAutosave';
import ChapterSchedule from '../../components/ChapterSchedule';
import WarningSuggestions from '../../components/Books/Classification/WarningSuggestions';
import SocialShareButton from '../../components/Sharing/SocialShareButton';

// --- UI KIT ---
import { Button } from '../../components/UI/Button';
import { Typography } from '../../components/UI/Typography';
import ConfirmDialog from '../../components/UI/ConfirmDialog';
import Logo from '../../components/Logo';
import { publicationConfirmations } from '../../utils/publicationConfirmations';
import { Toast } from '../../components/UI/Toast';
import { Badge } from '../../components/UI/Badge';
import CompactNumber from '../../components/UI/CompactNumber';

import { useAuth } from '../../context/AuthContext';
import './BookDashboard.css';

const ReaderInsights = lazy(() => import('../../components/ReaderInsights'));
const ManuscriptReview = lazy(() => import('../../components/ManuscriptReview'));
const BookExport = lazy(() => import('../../components/BookExport'));
const AuthorPublishingTab = lazy(() => import('../../components/Publishing/AuthorPublishingTab'));
const VIEWS = [['write', 'Yazı'], ['insights', 'Okur Analizi'], ['review', 'Ön Değerlendirme'], ['export', 'Dışa Aktar'], ['publishing', 'Yayınevi']];

// Bölüm satırı damgası: kitap taslaksa hepsi taslak; yayındaki kitapta gizli bölümler ayrılır.
const CHAPTER_STAMPS = { draft: 'Taslak', hidden: 'Gizli', scheduled: 'Planlı', live: 'Yayında' };
const chapterStamp = (chapter, bookIsDraft) => bookIsDraft ? 'draft' : chapter.scheduleState === 'SCHEDULED' ? 'scheduled' : chapter.isHidden ? 'hidden' : 'live';
const ChapterStamp = ({ state }) => <span className={`stamp chapter-stamp chapter-stamp--${state}`}>{CHAPTER_STAMPS[state]}</span>;

// Sidebar width is adjustable on desktop and remembered per browser.
const SIDEBAR_WIDTH_KEY = 'betik:dashboard-sidebar-width';
const SIDEBAR_MIN = 240, SIDEBAR_MAX = 480, SIDEBAR_DEFAULT = 300;
const clampWidth = value => Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(value)));
const storedSidebarWidth = () => {
  try { const value = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY)); return value ? clampWidth(value) : SIDEBAR_DEFAULT; }
  catch { return SIDEBAR_DEFAULT; }
};
const rememberSidebarWidth = value => { try { localStorage.setItem(SIDEBAR_WIDTH_KEY, String(value)); } catch { /* storage blocked */ } };
// The chapter panel (wide screens) and the publication bar can be hidden for distraction-free writing; remembered per browser.
// Until the author chooses, the publication bar is open for a draft (publishing is the next step) and closed for a published book.
const PANELS_KEY = 'betik:dashboard-panels';
const storedPanels = () => {
  try { const value = JSON.parse(localStorage.getItem(PANELS_KEY) || '{}'); return { sidebar: value.sidebar !== false, publicationBar: typeof value.publicationBar === 'boolean' ? value.publicationBar : null }; }
  catch { return { sidebar: true, publicationBar: null }; }
};

const BookDashboard = () => {
  const { bookId } = useParams();

  const { user } = useAuth();

  // --- QUERY & MUTATIONS ---
  const { data: bookData, loading: bookLoading, error: bookError } = useQuery(GET_BOOK_BY_ID, {
    variables: { id: bookId },
    skip: !bookId,
    fetchPolicy: "network-only" 
  });
  const fetchedBook = bookData?.getBookById;

  // Status Mutation
  const [updateStatus, { loading: statusLoading }] = useMutation(UPDATE_BOOK_STATUS_MUTATION, {
     refetchQueries: [{ query: GET_BOOK_BY_ID, variables: { id: bookId } }],
     awaitRefetchQueries: true
  });

  const [addChapter] = useMutation(CREATE_CHAPTER_MUTATION, {
    refetchQueries: [{ query: GET_BOOK_BY_ID, variables: { id: bookId } }],
    awaitRefetchQueries: true,
  });
  
  const [saveChapterContent] = useMutation(UPDATE_CHAPTER_MUTATION);
  const [renameChapter] = useMutation(UPDATE_CHAPTER_MUTATION, {
    refetchQueries: [{ query: GET_BOOK_BY_ID, variables: { id: bookId } }], awaitRefetchQueries: true,
  });
  const [setChapterVisibility] = useMutation(SET_CHAPTER_VISIBILITY, {
    refetchQueries: [{ query: GET_BOOK_BY_ID, variables: { id: bookId } }], awaitRefetchQueries: true,
  });
  const [deleteChapterMutation] = useMutation(DELETE_CHAPTER_MUTATION);

  const persistChapter = useCallback(async ({ chapterId, content, title }) => {
    const pageCount = parseContentToPages(content, title).length;
    const response = await saveChapterContent({ variables: { chapterId, content, pageCount } });
    if (!response.data?.updateChapter) throw new Error('Bölüm kaydedilemedi.');
    return response.data.updateChapter;
  }, [saveChapterContent]);
  const { manager, chapters, selectedChapter, content, status: saveStatus, error: saveError, hasUnsaved } = useChapterAutosave({ bookId, save: persistChapter });

  // --- STATE ---
  const [book, setBook] = useState(null);
  const [chapterMusic, setChapterMusic] = useState({});
  const [newChapterHidden, setNewChapterHidden] = useState(false);
  // The chapter just created; opened as soon as the refetch brings it into the autosave session.
  const [pendingChapterId, setPendingChapterId] = useState(null);
  const [focusTitle, setFocusTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [pendingStatus, setPendingStatus] = useState(null);
  const [sidebarWidth, setSidebarWidth] = useState(storedSidebarWidth);
  const titleRef = useRef(null);
  const [notification, setNotification] = useState({ isVisible: false, message: '', type: 'info' });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [panels, setPanels] = useState(storedPanels);
  const [openedAsDraft, setOpenedAsDraft] = useState(null);
  const publishOpen = panels.publicationBar ?? openedAsDraft === true;
  const setPanel = (name, open) => {
    const next = { ...panels, [name]: open };
    try { localStorage.setItem(PANELS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
    setPanels(next);
  };
  // The button that was pressed disappears with the panel, so the focus moves to the one that undoes it.
  const hidePanelRef = useRef(null), showPanelRef = useRef(null), moveFocus = useRef(false);
  const toggleSidebar = () => { moveFocus.current = true; setPanel('sidebar', !panels.sidebar); };
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (panels.sidebar ? hidePanelRef : showPanelRef).current?.focus();
  }, [panels.sidebar]);

  const dashboardRef = useRef(null);
  const chapterActionsRef = useRef(null);
  const [isActionBusy, setIsActionBusy] = useState(false);
  const actionBusy = useRef(false);
  const notificationTimer = useRef(null);
  const showNotification = useCallback((message, type) => {
    clearTimeout(notificationTimer.current);
    setNotification({ isVisible: true, message, type });
    notificationTimer.current = setTimeout(() => setNotification({ isVisible: false, message: '', type: 'info' }), 3000);
  }, []);
  useEffect(() => () => clearTimeout(notificationTimer.current), []);
  const blocker = useBlocker(manager.hasUnsaved);
  const { state: blockerState, proceed, reset } = blocker;
  const editorLocked = isActionBusy || blockerState === 'blocked';
  useEffect(() => {
    if (blockerState !== 'blocked') return undefined;
    let active = true;
    manager.flush().then(() => { if (active) proceed(); }).catch(() => {
      if (!active) return;
      showNotification('Değişiklikler kaydedilemedi.', 'error');
      if (window.confirm('Değişiklikler kaydedilemedi. Kaydetmeden ayrılmak istiyor musunuz?')) proceed();
      else reset();
    });
    return () => { active = false; };
  }, [blockerState, proceed, reset, manager, showNotification]);

  const runAfterSaving = async operation => {
    if (actionBusy.current || blockerState === 'blocked') return false;
    actionBusy.current = true; setIsActionBusy(true);
    try {
      await manager.flush();
      await operation();
      return true;
    } catch (error) {
      showNotification(error.message || 'İşlem tamamlanamadı. Değişiklikleriniz korunuyor.', 'error');
      return false;
    } finally { actionBusy.current = false; setIsActionBusy(false); }
  };

  // Gerçek üst konuma göre kalan yüksekliği hesapla. Böylece navbar veya
  // üst layout boşlukları için sabit 64px gibi bir tahminde bulunmayız.
  useLayoutEffect(() => {
    const element = dashboardRef.current;
    if (!element) return undefined;

    // Başka bir sayfadan kalan scroll pozisyonu editörün üstünü kesmesin.
    window.scrollTo(0, 0);

    let frame = null;
    const measure = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
        const viewportOffset = window.visualViewport?.offsetTop ?? 0;
        const top = element.getBoundingClientRect().top - viewportOffset;
        const remaining = Math.max(240, viewportHeight - Math.max(0, top));
        element.style.setProperty('--dashboard-measured-height', `${remaining}px`);
        element.classList.toggle('dashboard-short-viewport', remaining < 500);
        frame = null;
      });
    };

    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.visualViewport?.addEventListener('resize', measure);
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(measure)
      : null;
    if (element.parentElement) observer?.observe(element.parentElement);

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.visualViewport?.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [bookLoading, bookError, book?.id]);


  // --- HANDLERS ---
  
  // 1. Taslak <-> Yayında geçişi ve 2. tamamlandı işaretleme: önce onay penceresi.
  const togglePublish = () => {
     setPendingStatus((book.digitalStatus || (book.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')) === 'DRAFT' ? 'WRITING' : 'DRAFT');
  };
  // Notifications link straight to a panel.
  const { key: visit, search } = useLocation();
  const [view, setView] = useState('write');
  useEffect(() => {
    const requested = new URLSearchParams(search).get('panel');
    if (VIEWS.some(([id]) => id === requested)) setView(requested);
  }, [visit, search]);
  // Unsaved text is stored before the editor leaves the page.
  const openView = id => runAfterSaving(() => setView(id));
  const confirmStatus = async () => {
     const status = pendingStatus;
     setPendingStatus(null);
     await runAfterSaving(() => updateStatus({ variables: { bookId, status } }));
  };

  // --- QUILL MODULES ---
  const modules = useMemo(() => ({
    toolbar: [
      [{ 'header': [1, 2, false] }],
      ['bold', 'italic', 'underline', 'strike', 'blockquote'],
      [{'list': 'ordered'}, {'list': 'bullet'}],
      ['link', 'image'],
      ['clean']
    ],
  }), []);

  // Keep drafts authoritative when mutations or status changes refetch the book.
  useEffect(() => {
    if (!fetchedBook || fetchedBook.id !== bookId) return;
    setBook(fetchedBook);
    // Kept for the whole visit: the bar must not vanish under the author who has just published.
    setOpenedAsDraft(previous => previous ?? (fetchedBook.digitalStatus || fetchedBook.status) === 'DRAFT');
    manager.load(fetchedBook.chapters || []);
  }, [fetchedBook, bookId, manager]);

  const handleContentChange = (value, delta, source) => {
    if (source === 'api' || source === 'silent' || editorLocked) return;
    manager.edit(value);
  };

  const handleChapterSelect = chapterId => {
    setView('write');
    if (chapterId === selectedChapter) { setIsMobileSidebarOpen(false); return; }
    runAfterSaving(() => { manager.select(chapterId); setIsMobileSidebarOpen(false); });
  };

  // "+ Yeni bölüm" creates the chapter at once with a numbered title, then opens it with the title
  // field focused; testers typed their story into the old title box or pressed an empty "+ Ekle".
  const addNewChapter = async () => {
    if (!bookId) return;
    setView('write');
    await runAfterSaving(async () => {
      const response = await addChapter({ variables: { bookId, title: `${chapters.length + 1}. Bölüm`, content: '', userId: user?.id, ...(newChapterHidden ? { isHidden: true } : {}) } });
      const id = response?.data?.createChapter?.id;
      if (id) setPendingChapterId(id);
      setIsMobileSidebarOpen(false);
    });
  };
  // The refetch that follows creation brings the chapter into the autosave session; open it then.
  // State, not a ref: the refetch can land before the mutation resolves, and the chapter must still open.
  // Select only once: select() notifies the store synchronously, and that re-render can run before the
  // cleared id lands, so selecting again on every pass would loop.
  useEffect(() => {
    if (!pendingChapterId || !chapters.some(chapter => chapter.id === pendingChapterId)) return;
    setPendingChapterId(null);
    setFocusTitle(true);
    if (selectedChapter !== pendingChapterId) manager.select(pendingChapterId);
  }, [chapters, manager, pendingChapterId, selectedChapter]);
  useEffect(() => {
    if (!focusTitle || !titleRef.current) return;
    titleRef.current.focus();
    titleRef.current.select();
    setFocusTitle(false);
  }, [focusTitle, selectedChapter]);

  const scheduledRecord = fetchedBook?.chapters?.find(chapter => chapter.id === selectedChapter);
  const selectedRecord = chapters.find(chapter => chapter.id === selectedChapter);
  useEffect(() => { setTitleDraft(selectedRecord?.title || ''); }, [selectedChapter, selectedRecord?.title]);
  const commitTitle = async () => {
    if (!selectedRecord) return;
    const title = titleDraft.replace(/\s+/gu, ' ').trim();
    if (title === selectedRecord.title) { setTitleDraft(title); return; }
    if (!title) { setTitleDraft(selectedRecord.title); showNotification('Bölüm başlığı boş bırakılamaz.', 'error'); return; }
    const saved = await runAfterSaving(() => renameChapter({ variables: { chapterId: selectedRecord.id, title, pageCount: parseContentToPages(content, title).length } }));
    if (!saved) setTitleDraft(selectedRecord.title);
  };

  const handleDeleteChapter = async chapterId => {
    if (!window.confirm('Bu bölümü silmek istediğinize emin misiniz?')) return;
    await runAfterSaving(async () => {
      await deleteChapterMutation({ variables: { id: chapterId } });
      manager.remove(chapterId);
      showNotification('Bölüm silindi', 'success');
    });
  };

  const toggleChapterVisibility = async (chapterId = selectedChapter) => {
    const chapter = chapters.find(item => item.id === chapterId);
    if (!chapter) return;
    await runAfterSaving(async () => {
      await setChapterVisibility({ variables: { chapterId: chapter.id, isHidden: !chapter.isHidden } });
    });
  };

  const saveChapter = async () => {
    try { await manager.flush(); showNotification('Kaydedildi!', 'success'); }
    catch { showNotification('Değişiklikler kaydedilemedi. Yeniden deneyin.', 'error'); }
  };
  const saveMessages = { saved: 'Kaydedildi', saving: 'Kaydediliyor…', pending: 'Otomatik kayıt bekleniyor…', error: saveError?.graphQLErrors?.some(item => item.extensions?.code === 'CONTENT_BLOCKED') ? saveError.message : 'Kaydedilemedi — Kaydet ile tekrar deneyin.' };

  const hasContent = chapters.some(chapter => hasChapterContent(chapter.content));
  const isDraft = (book?.digitalStatus || (book?.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')) === 'DRAFT';
  const isCompleted = book?.writingStatus ? book.writingStatus === 'COMPLETED' : ['COMPLETED', 'FUNDING', 'FUNDED', 'PUBLISHED'].includes(book?.status);

  const startResize = event => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX, startWidth = sidebarWidth;
    let latest = startWidth;
    const move = moveEvent => { latest = clampWidth(startWidth + moveEvent.clientX - startX); setSidebarWidth(latest); };
    const end = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end);
      rememberSidebarWidth(latest);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end);
  };
  const resizeWithKeys = event => {
    const next = { ArrowLeft: sidebarWidth - 16, ArrowRight: sidebarWidth + 16, Home: SIDEBAR_MIN, End: SIDEBAR_MAX }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const width = clampWidth(next);
    setSidebarWidth(width); rememberSidebarWidth(width);
  };

  // --- RENDER ---
  if (bookLoading) return <div className="p-8 text-center">Yükleniyor...</div>;
  if (bookError) return <div className="p-8 text-center text-red-600">Hata: {bookError.message}</div>;
  if (!book) return <div className="p-8 text-center">Kitap yükleniyor…</div>;
  if (book.kind === 'PRINTED' && !book.canEditContent) return <div className="ui-notice" role="status">Bu kitaba içerik eklemek için yazar hak talebinizin onaylanması gerekir. <Link className="ui-text-link" to={bookPath(book)}>Kitaba dön</Link></div>;

  return (
    <div className={`dashboard-container${panels.sidebar ? '' : ' sidebar-collapsed'}`} ref={dashboardRef} style={{ '--dashboard-sidebar-width': `${sidebarWidth}px` }}>
      {/* Mobil: bölüm menüsü açılınca editörü örten karartma */}
      {isMobileSidebarOpen && (
        <button
          type="button"
          className="dashboard-sidebar-backdrop"
          aria-label="Bölüm menüsünü kapat"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* --- SIDEBAR --- */}
      <aside
        id="dashboard-chapter-sidebar"
        className={`dashboard-sidebar ${isMobileSidebarOpen ? 'mobile-open' : ''}`}
        aria-label="Kitap paneli"
      >
        {/* The panel is closed from its own header, on wide screens and in the drawer alike. */}
        <div className="dashboard-panel-head">
          <strong>Kitap paneli</strong>
          <button type="button" ref={hidePanelRef} className="dashboard-topnav__toggle dashboard-topnav__toggle--wide" aria-controls="dashboard-chapter-sidebar" aria-expanded="true" onClick={toggleSidebar}>
            <MenuOpen fontSize="small" aria-hidden="true" /> Paneli gizle
          </button>
          <button type="button" className="dashboard-mobile-icon-button"
            aria-label="Menüyü kapat" onClick={() => setIsMobileSidebarOpen(false)}>
            <Close />
          </button>
        </div>
        {/* Kitap Bilgisi */}
        <div className="book-summary">
          <div className="book-cover-mini">
             <img src={book?.imageUrl || 'https://via.placeholder.com/150'} alt="Kapak" />
          </div>
          <div className="book-details-mini">
             <Typography variant="h6" weight="bold" className="truncate">{book?.title}</Typography>
          </div>
          <dl className="dashboard-ledger">
            <div><dt>Bölüm</dt><dd>{chapters.length}</dd></div>
            <div><dt>Okunma</dt><dd><CompactNumber value={book?.stats?.views || 0} /></dd></div>
            <div><dt>Beğeni</dt><dd><CompactNumber value={book?.stats?.likes || 0} /></dd></div>
            <div><dt>Yorum</dt><dd><CompactNumber value={book?.commentCount || 0} /></dd></div>
          </dl>
        </div>

        {/* Seldom needed while writing: one row under the book it belongs to, so that the chapters come first. */}
        <details className="dashboard-settings">
          <summary><span><strong>Kitap ayarları</strong><small>{book.kind === 'PRINTED' ? 'Sınıflandırma' : 'Sınıflandırma, kapak, beta okur odası'}</small></span><ExpandMore fontSize="small" aria-hidden="true" /></summary>
          <div className="sidebar-actions">
            <ClassificationEditor key={book.id} book={book} />
            {book.kind !== 'PRINTED' && <details className="dashboard-cover-edit">
              <summary>Kapağı değiştir</summary>
              <BookCoverChanger book={book} showToast={showNotification} />
            </details>}
            {book.kind !== 'PRINTED' && <Link to="/odalar?yeni=beta" className="btn btn-outline btn-small">Beta okur odası aç</Link>}
          </div>
        </details>
        {book.kind !== 'PRINTED' && <div className="dashboard-suggestions"><WarningSuggestions bookId={book.id} revision={`${book.updatedAt || ''}:${(book.contentWarnings || []).map(item => item.id).join()}`} /></div>}

        {/* Bölüm Listesi */}
        <section className="chapters-section" aria-labelledby="dashboard-chapters-title">
          <div className="new-chapter-form">
            <h2 id="dashboard-chapters-title">Bölümler</h2>
            <Button variant="secondary" size="small" onClick={addNewChapter} disabled={editorLocked} className="w-full" icon={<Add fontSize="small" />}>
               Yeni bölüm ekle
            </Button>
            <label className="new-chapter-visibility"><input type="checkbox" checked={newChapterHidden} disabled={editorLocked} onChange={event => setNewChapterHidden(event.target.checked)} /> Yeni bölümü gizli oluştur</label>
            {newChapterHidden && !isDraft && <p className="new-chapter-hint">Gizli bölüme sonra bir yayın zamanı verebilirsin.</p>}
          </div>

          <div className="chapter-list-scroll">
            {chapters.map(chapter => (
              <div
                key={chapter.id}
                className={`chapter-row ${selectedChapter === chapter.id ? 'active' : ''}`}
                onClick={() => handleChapterSelect(chapter.id)}
              >
                {/* A click or Enter on the title reaches the row. */}
                <button type="button" className="chapter-row-content" aria-current={selectedChapter === chapter.id ? 'true' : undefined}>
                  <span className="chapter-title-text">{chapter.title}</span>
                </button>
                <ChapterStamp state={chapterStamp(chapter, isDraft)} />
                <button
                  type="button"
                  className={`visibility-btn ${chapter.isHidden ? 'is-hidden' : ''}`}
                  disabled={editorLocked}
                  aria-pressed={chapter.isHidden === true}
                  aria-label={`${chapter.title} bölümünü ${chapter.isHidden ? 'okuyuculara aç' : 'okuyuculardan gizle'}`}
                  title={chapter.isHidden ? 'Okuyuculardan gizli — açmak için tıkla' : 'Okuyuculara açık — gizlemek için tıkla'}
                  onClick={event => { event.stopPropagation(); toggleChapterVisibility(chapter.id); }}
                >
                  {chapter.isHidden ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                </button>
              </div>
            ))}
          </div>
        </section>
        <Link to="/profile" className="dashboard-topnav__link dashboard-panel-foot"><ArrowBack fontSize="small" aria-hidden="true" />Profile dön</Link>

      </aside>
      <div className="dashboard-resize-handle" role="separator" aria-orientation="vertical" tabIndex={0}
        aria-label="Bölüm panelinin genişliği" aria-valuemin={SIDEBAR_MIN} aria-valuemax={SIDEBAR_MAX} aria-valuenow={sidebarWidth}
        onPointerDown={startResize} onKeyDown={resizeWithKeys} />

      {/* --- EDITOR AREA --- */}
      <main className="dashboard-main">
        <nav className="dashboard-topnav" aria-label="Yazı masası gezinmesi">
          {/* The panel opens from the edge it slides out of; its own header closes it. */}
          {!panels.sidebar && <button type="button" ref={showPanelRef} className="dashboard-topnav__toggle dashboard-topnav__toggle--wide" aria-controls="dashboard-chapter-sidebar" aria-expanded="false" onClick={toggleSidebar}>
            <MenuOpen fontSize="small" aria-hidden="true" className="is-flipped" /> Paneli göster
          </button>}
          <button type="button" className="dashboard-topnav__toggle dashboard-topnav__toggle--narrow" aria-controls="dashboard-chapter-sidebar" aria-expanded={isMobileSidebarOpen}
            onClick={() => setIsMobileSidebarOpen(true)}>
            <MenuOpen fontSize="small" aria-hidden="true" className="is-flipped" /> Bölümler ({chapters.length})
          </button>
          <Link to="/" className="dashboard-topnav__brand" aria-label="Betik ana sayfa"><Logo emblem className="dashboard-topnav__logo" /></Link>
          <Link to="/" className="dashboard-topnav__link" aria-label="Ana sayfa" title="Ana sayfa"><Home fontSize="small" aria-hidden="true" /><span className="dashboard-topnav__label">Ana sayfa</span></Link>
          <Link to={bookPath(book)} className="dashboard-topnav__link" aria-label="Kitabıma dön" title="Kitabıma dön"><ArrowBack fontSize="small" aria-hidden="true" /><span className="dashboard-topnav__label">Kitabıma dön</span></Link>
          {!panels.sidebar && <span className="dashboard-topnav__book">{book?.title}</span>}
          <div className="dashboard-topnav__tools">
            <Link to={readerPath(book)} className="dashboard-topnav__link" aria-label="Okuyucu Modu" title="Okuyucu Modu"><Visibility fontSize="small" aria-hidden="true" /><span className="dashboard-topnav__label">Okuyucu Modu</span></Link>
            {book.kind !== 'PRINTED' && <button type="button" className={`dashboard-topnav__toggle dashboard-topnav__toggle--status${isDraft ? '' : ' is-live'}`} aria-controls="dashboard-publish-bar" aria-expanded={publishOpen}
              aria-label={`${isDraft ? 'Taslak' : 'Yayında'}: yayın panelini ${publishOpen ? 'gizle' : 'göster'}`} title={publishOpen ? 'Yayın panelini gizle' : 'Yayın panelini göster'}
              onClick={() => setPanel('publicationBar', !publishOpen)}>
              {isDraft ? 'Taslak' : 'Yayında'}
              {publishOpen ? <ExpandLess fontSize="small" aria-hidden="true" /> : <ExpandMore fontSize="small" aria-hidden="true" />}
            </button>}
          </div>
        </nav>
        {book.kind !== 'PRINTED' && publishOpen && (
          <section className="dashboard-publish-bar" id="dashboard-publish-bar" aria-label="Yayın yönetimi">
            <div className="dashboard-publish-summary">
              <strong className="dashboard-publish-desktop-status">{isDraft ? 'Kitabınız taslak olarak kayıtlı' : 'Kitabınız okuyuculara görünüyor'}</strong>
              <strong className="dashboard-publish-mobile-status">{isDraft ? 'Taslak' : 'Yayında'}</strong>
              <p className={!hasContent && isDraft ? 'dashboard-publish-hint is-required' : 'dashboard-publish-hint'}>{!hasContent ? 'Yayınlamak için en az bir bölüme metin ekleyin.' : isDraft
                ? 'Hazır olduğunuzda yayınlayarak okuyuculara açabilirsiniz.'
                : 'Yazmaya devam edebilirsiniz; okurlar yeni bölümleri görür.'}</p>
            </div>
            <div className="dashboard-publish-actions">
              <Button variant={isDraft ? 'primary' : 'outline'} size="small" icon={<Visibility />} onClick={togglePublish}
                disabled={editorLocked || (isDraft && !hasContent)} isLoading={statusLoading || isActionBusy}>
                {isDraft ? 'Yayınla (Görünür Yap)' : 'Taslağa Çek'}
              </Button>
              {!isDraft && (isCompleted
                ? <span className="dashboard-done"><CheckCircle aria-hidden="true" />Yazımı tamamlandı</span>
                : <Button variant="primary" size="small" disabled={editorLocked || !hasContent} isLoading={isActionBusy}
                  onClick={() => setPendingStatus('COMPLETED')}>Yazımı tamamlandı olarak işaretle</Button>)}
            </div>
          </section>
        )}
        {book.kind !== 'PRINTED' && <nav className="dashboard-views" aria-label="Kitap paneli bölümleri">{VIEWS.map(([id, label]) =>
          <button key={id} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => openView(id)}>{label}</button>)}</nav>}
        {view !== 'write' ? (
          <div className="dashboard-panel"><Suspense fallback={<p role="status">Yükleniyor…</p>}>{view === 'insights' ? <ReaderInsights bookId={book.id} /> : view === 'review' ? <ManuscriptReview bookId={book.id} /> : view === 'publishing' ? <AuthorPublishingTab book={book} /> : <BookExport book={fetchedBook || book} />}</Suspense></div>
        ) : selectedChapter ? (
          <>
            <header className="editor-topbar">
              <div className="topbar-left">
                <div className="editor-title-field">
                  <label htmlFor="editor-chapter-title" className="editor-title-label">Bölüm başlığı</label>
                  <input id="editor-chapter-title" ref={titleRef} className="editor-chapter-title" value={titleDraft} maxLength={160}
                    placeholder="Bölüm başlığı, ör. 1. Bölüm" disabled={editorLocked} autoComplete="off"
                    onChange={event => setTitleDraft(event.target.value)} onBlur={commitTitle}
                    onKeyDown={event => {
                      if (event.key === 'Escape') { setTitleDraft(selectedRecord?.title || ''); return; }
                      if (event.key !== 'Enter') return;
                      event.preventDefault();
                      // Enter moves on to the text; leaving the field saves the title.
                      const editor = dashboardRef.current?.querySelector('.ql-editor');
                      if (editor) editor.focus(); else event.currentTarget.blur();
                    }} />
                </div>
                <span role={saveStatus === 'error' ? 'alert' : 'status'} aria-live="polite" className="editor-save-status">
                  <Badge variant={saveStatus === 'saved' ? 'success' : saveStatus === 'error' ? 'danger' : 'warning'}>{saveMessages[saveStatus]}</Badge>
                </span>
              </div>
              <div className="editor-topbar-actions">
                <details className="editor-chapter-actions" ref={chapterActionsRef}
                  onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}
                  onKeyDown={event => {
                    if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); }
                  }}>
                  <summary aria-label="Bölüm işlemleri" title="Bölüm işlemleri">⋯</summary>
                  <div className="editor-chapter-actions-menu">
                    <Button type="button" variant="ghost" size="small" disabled={editorLocked}
                      aria-pressed={chapters.find(c => c.id === selectedChapter)?.isHidden === true}
                      onClick={() => { chapterActionsRef.current.open = false; toggleChapterVisibility(); }}>
                      {chapters.find(c => c.id === selectedChapter)?.isHidden ? 'Okuyuculara aç' : 'Okuyuculardan gizle'}
                    </Button>
                    {book.status !== 'DRAFT' && !chapters.find(c => c.id === selectedChapter)?.isHidden && <SocialShareButton type="CHAPTER" id={selectedChapter} label="Bölümü paylaş"
                      beforeOpen={async () => { await manager.flush(); if (chapterActionsRef.current) chapterActionsRef.current.open = false; }} disabled={editorLocked} />}
                    {/* Apart from the harmless actions, and only for the chapter that is open. */}
                    <Button type="button" variant="ghost" size="small" className="editor-chapter-delete" disabled={editorLocked} icon={<Delete fontSize="small" />}
                      aria-label={`${selectedRecord?.title} bölümünü sil`}
                      onClick={() => { chapterActionsRef.current.open = false; handleDeleteChapter(selectedChapter); }}>Bölümü sil</Button>
                  </div>
                </details>
              <Button variant="primary" size="small" onClick={saveChapter}
                className="dashboard-save-button"
                aria-label="Bölümü kaydet"
                aria-busy={saveStatus === 'saving'}
                disabled={!hasUnsaved || saveStatus === 'saving' || editorLocked}
                icon={<Save />}
              >
                Kaydet
              </Button>
              </div>
            </header>

            {book.kind !== 'PRINTED' && !isDraft && scheduledRecord?.isHidden && <ChapterSchedule key={`schedule:${selectedChapter}`} chapter={scheduledRecord} bookId={bookId} disabled={editorLocked}
              beforeChange={() => manager.flush()} onDone={message => showNotification(message, 'success')} />}
            <ChapterMusicSection key={`${bookId}:${selectedChapter}`} chapterId={selectedChapter}
              music={Object.prototype.hasOwnProperty.call(chapterMusic, selectedChapter) ? chapterMusic[selectedChapter] : fetchedBook?.chapters?.find(chapter => chapter.id === selectedChapter)?.music}
              disabled={editorLocked}
              onChange={(id, music) => setChapterMusic(previous => ({ ...previous, [id]: music }))} />
            <div className="quill-wrapper">
              <ReactQuill
                theme="snow"
                readOnly={editorLocked}
                value={content}
                onChange={handleContentChange}
                modules={modules}
                placeholder="Hikayenizi buraya yazın..."
              />
            </div>
          </>
        ) : (
          <div className="empty-state">
             <Typography variant="h4" color="muted">Hoş geldiniz</Typography>
             <Typography variant="body" color="muted">
               {chapters.length ? 'Düzenlemek için bir bölüm seçin veya yeni bir bölüm ekleyin.' : 'Yazmaya başlamak için ilk bölümünü ekle.'}
             </Typography>
             <Button variant="primary" onClick={addNewChapter} disabled={editorLocked} icon={<Add fontSize="small" />}>
               {chapters.length ? 'Yeni bölüm ekle' : 'İlk bölümü ekle'}
             </Button>
             <button
               type="button"
               className="dashboard-empty-action"
               onClick={() => setIsMobileSidebarOpen(true)}
             >
               <FolderOpen fontSize="small" /> Bölümleri Aç
             </button>
          </div>
        )}
      </main>

      {pendingStatus && <ConfirmDialog {...publicationConfirmations[pendingStatus]}
        onConfirm={confirmStatus} onCancel={() => setPendingStatus(null)} />}

      <Toast 
        isVisible={notification.isVisible}
        message={notification.message}
        type={notification.type}
        onClose={() => setNotification({ ...notification, isVisible: false })}
      />

    </div>
  );
};

export default BookDashboard;
