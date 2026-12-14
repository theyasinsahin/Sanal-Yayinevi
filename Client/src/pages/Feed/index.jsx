import { RegistrationCard } from '../../components/Registration/RegistrationPrompt';
import { useRestoredRegistration } from '../../hooks/useRegistration';
import GenrePreferenceChoices from '../../components/Books/Classification/GenrePreferenceChoices';
import { genreName } from '../../utils/genreDisplay';
import React, { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client';
import { Link, useSearchParams } from 'react-router-dom';

import { useFilters } from '../../context/FiltersContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useBookFeed } from '../../hooks/useBookFeed';
import { GET_ALL_GENRES } from '../../graphql/queries/genre';

import FeedFilters from '../../components/Feed/FeedFilters';
import FeedSearch from '../../components/Feed/FeedSearch';
import BookGrid from '../../components/Books/BookGrid';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { Typography } from '../../components/UI/Typography';
import { Button } from '../../components/UI/Button';
import { PageMasthead } from '../../components/UI/PageMasthead';

import { useUserPreference, useRecommendations } from '../../hooks/useRecommendations';

import './FeedPage.css';

const MOBILE_FILTERS_QUERY = '(max-width: 768px)';

// --- ONBOARDING ---
const FeedOnboarding = ({ onComplete }) => {
  const [selected, setSelected] = useState(new Set());
  const { data, loading } = useQuery(GET_ALL_GENRES);
  const { savePreference, saving } = useUserPreference();
  const { showToast } = useToast();

  const handleSave = async () => {
    if (selected.size === 0) return;
    try {
      await savePreference([...selected]);
      onComplete?.();
    } catch (err) {
      // Önceden sadece console.error yapılıyordu — kullanıcı ekranda
      // hiçbir şey görmüyordu (örn. giriş yapmadan buraya ulaşılırsa,
      // ya da oturum bir şekilde ortada düşerse). Artık toast ile bildiriliyor.
      showToast(err.message || 'Tercih kaydedilemedi.', 'error');
    }
  };

  if (loading) return null;

  const genres = data?.getAllGenres ?? [];

  return (
    <div className="feed-onboarding">
      <Typography variant="h5" weight="bold">Hangi türleri seviyorsun?</Typography>
      <Typography variant="body" color="muted">
        En az bir tür seç, sana özel kitap önerileri hazırlayalım.
      </Typography>

      <GenrePreferenceChoices genres={genres} selected={[...selected]} onChange={values => setSelected(new Set(values))} disabled={saving} />

      <button
        className="onboarding-save-btn"
        onClick={handleSave}
        disabled={selected.size === 0 || saving}
      >
        {saving
          ? 'Kaydediliyor...'
          : selected.size > 0
            ? `Devam et (${selected.size} tür seçildi)`
            : 'En az bir tür seç'}
      </button>
    </div>
  );
};

// --- TERCİH KUTUSU (sidebar) ---
const PreferenceBox = ({ preference, onEdit }) => {
  if (!preference?.onboardingCompleted) return null;

  return (
    <div className="preference-box">
      <div className="preference-box-header">
        <Typography variant="caption" weight="medium" color="muted">
          Tercihlerim
        </Typography>
        <button className="preference-edit-btn" onClick={onEdit}>
          Düzenle
        </button>
      </div>
      <div className="preference-genre-tags">
        {preference.preferredGenres?.map((genre) => (
          <span
            key={genre.id}
            className="preference-genre-tag"

          >
            {genreName(genre.name)}
          </span>
        ))}
      </div>
    </div>
  );
};

// --- ANA SAYFA ---
const FeedPage = () => {
  useRestoredRegistration('recommendations');
  const { filters } = useFilters();
  const catalogTitle = filters.sortBy === 'closestToTarget' ? 'Hedefe en yakın kitaplar' :
    filters.funding === 'FUNDED' ? 'Hedefini tamamlayan kitaplar' : filters.funding === 'ACTIVE' ? 'Desteği açık kitaplar' : 'Keşfet';
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const activeTab = params.get('tab') === 'for-you' ? 'for-you' : 'all';
  const setActiveTab = tab => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (tab === 'all') next.delete('tab');
    else next.set('tab', tab);
    return next;
  }, { replace: true });
  const [editingPreference, setEditingPreference] = useState(false);

  const { books: filteredBooks, loading: booksLoading, error: booksError, refetch, loadMore: loadMoreBooks, loadingMore, moreError, hasNextPage } = useBookFeed(filters, activeTab === 'all');
  const { preference, onboardingCompleted, preferenceLoading } = useUserPreference();

  // Recommendations her zaman hook seviyesinde çağrılmalı (hooks koşullu çağrılamaz)
  const { recommendations, loading: recLoading, loadMore } = useRecommendations(10, 0, activeTab === 'for-you' && onboardingCompleted, { fetchPolicy: 'cache-first' });
  const recommendedBooks = recommendations.map(r => r.book);

  // Telefonda filtreler kapalı başlar; kitaplar ekrana daha önce gelir
  // Masaüstünde açma/kapama düğmesi yok: telefonda kapatılıp geniş ekrana geçilince filtreler yeniden açılır.
  const [filtersOpen, setFiltersOpen] = useState(() => !window.matchMedia?.(MOBILE_FILTERS_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia?.(MOBILE_FILTERS_QUERY);
    if (!query) return undefined;
    const reopenOnDesktop = event => { if (!event.matches) setFiltersOpen(true); };
    query.addEventListener?.('change', reopenOnDesktop);
    return () => query.removeEventListener?.('change', reopenOnDesktop);
  }, []);
  const filtersPanel = (
    <details className="feed-filters-disclosure" open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)}>
      <summary>Filtreler ve sıralama</summary>
      <FeedFilters />
    </details>
  );

  const masthead = (
    <PageMasthead
      eyebrow="Betik kataloğu"
      title={<>Kitaplığı <em>keşfet</em></>}
      description="Yazarların kaleminden okurların rafına: türlere göre süzün, destek bekleyen kitapları bulun."
    />
  );

  // Loading
  if (booksLoading && activeTab === 'all') {
    return (
      <MainLayout>
        <div className="feed-page-wrapper">
          <Container maxWidth="7xl">
            {masthead}
            <div className="feed-layout-grid">
              <aside className="feed-sidebar">
                <FeedSearch />
                {filtersPanel}
              </aside>
              <main className="feed-main-content">
                <div className="feed-header">
                  <Typography variant="h4" tag="h2" weight="bold">{catalogTitle}</Typography>
                  <Typography variant="body" color="muted">Yükleniyor...</Typography>
                </div>
                <BookGrid loading={true} skeletonCount={9} />
              </main>
            </div>
          </Container>
        </div>
      </MainLayout>
    );
  }

  // Hata
  if (booksError && activeTab === 'all') {
    return (
      <MainLayout>
        <div className="feed-page-wrapper">
          <Container maxWidth="7xl">
            {masthead}
            <div className="feed-layout-grid">
              <aside className="feed-sidebar">
                <FeedSearch />
                {filtersPanel}
              </aside>
              <main className="feed-main-content">
                <div className="feed-error">
                  <Typography variant="h4" tag="h2" weight="bold">Kitaplar yüklenemedi</Typography>
                  <Typography variant="body" color="muted">
                    Geçici bir sorun olabilir. Lütfen biraz sonra tekrar deneyin.
                  </Typography>
                  <div className="feed-error-actions">
                    <Button variant="primary" onClick={() => refetch()}>Yenile</Button>
                    <Link to="/" className="btn btn-outline btn-medium">Ana Sayfaya Dön</Link>
                  </div>
                </div>
              </main>
            </div>
          </Container>
        </div>
      </MainLayout>
    );
  }

  // Veri işleme

  const handlePreferenceEdit = () => {
    setEditingPreference(true);
    setActiveTab('for-you');
  };

  const handleOnboardingComplete = () => {
    setEditingPreference(false);
  };

  return (
    <MainLayout>
      <div className="feed-page-wrapper">
        <Container maxWidth="7xl">
          {masthead}
          <div className="feed-layout-grid">

            {/* SIDEBAR */}
            <aside className="feed-sidebar">
              <FeedSearch />
              {filtersPanel}
              {!preferenceLoading && (
                <PreferenceBox
                  preference={preference}
                  onEdit={handlePreferenceEdit}
                />
              )}
            </aside>

            {/* MAIN */}
            <main className="feed-main-content">

              {/* SEKMELER */}
              <div className="feed-tabs">
                <button
                  className={`feed-tab${activeTab === 'all' ? ' active' : ''}`}
                  onClick={() => setActiveTab('all')}
                >
                  Tüm kitaplar
                </button>
                <button
                  className={`feed-tab${activeTab === 'for-you' ? ' active' : ''}`}
                  onClick={() => setActiveTab('for-you')}
                >
                  Senin için
                  {onboardingCompleted && (
                    <span className="feed-tab-badge">YENİ</span>
                  )}
                </button>
              </div>

              {/* TÜM KİTAPLAR */}
              {activeTab === 'all' && (
                <>
                  <div className="feed-header">
                    <Typography variant="h4" tag="h2" weight="bold">{catalogTitle}</Typography>
                    <Typography variant="body" color="muted">
                      {filteredBooks.length} kitap listeleniyor
                    </Typography>
                  </div>

                  {filteredBooks.length > 0 ? (
                    <BookGrid books={filteredBooks} loading={booksLoading} />
                  ) : (
                    <div className="no-results-box">
                      <Typography variant="h6" color="muted">
                        Aramanızla eşleşen kitap bulunamadı.
                      </Typography>
                      <Typography variant="body" color="muted">
                        Filtreleri değiştirmeyi deneyebilirsiniz.
                      </Typography>
                    </div>
                  )}
                  {moreError && <p className="ui-notice" role="alert">Kitaplar yüklenemedi. Yeniden deneyebilirsiniz.</p>}
                  {hasNextPage && <div className="feed-more">
                    <Button variant="outline" disabled={loadingMore} onClick={loadMoreBooks}>
                      {loadingMore ? 'Yükleniyor...' : 'Daha fazla göster'}
                    </Button>
                  </div>}
                </>
              )}

              {/* SENİN İÇİN */}
              {activeTab === 'for-you' && (
                <>
                  {!user ? (
                    // DÜZELTME: Öneriler ve tercih kaydı backend'de tamamen
                    // giriş gerektiriyor. Eskiden giriş yapmamış kullanıcı
                    // buraya girip tür seçip "Devam et" diyebiliyor, sonra
                    // hiçbir geri bildirim almadan kaydın sessizce
                    // başarısız olduğunu görüyordu. Artık baştan net bir
                    // giriş daveti gösteriliyor, boşa vakit kaybettirmiyor.
                    <RegistrationCard intent={{ action: 'recommendations', returnTo: '/feed?tab=for-you' }} />
                  ) : (!onboardingCompleted || editingPreference) ? (
                    <FeedOnboarding onComplete={handleOnboardingComplete} />
                  ) : (
                    <>
                      <div className="feed-header">
                        <Typography variant="h4" tag="h2" weight="bold">Senin için</Typography>
                        <Typography variant="body" color="muted">
                          Tercihlerine göre seçildi
                        </Typography>
                      </div>

                      <BookGrid
                        books={recommendedBooks}
                        loading={recLoading && !recommendedBooks.length}
                        recommendations={recommendations}
                        skeletonCount={6}
                      />

                      {!recLoading && recommendedBooks.length > 0 && (
                        <div className="feed-more">
                          <Button variant="outline" onClick={loadMore}>
                            Daha fazla göster
                          </Button>
                        </div>
                      )}

                      {!recLoading && recommendedBooks.length === 0 && (
                        <div className="no-results-box">
                          <Typography variant="h6" color="muted">Henüz öneri yok</Typography>
                          <Typography variant="body" color="muted">
                            Birkaç kitap beğen veya kaydet, sana özel öneriler hazırlayalım.
                          </Typography>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

            </main>
          </div>
        </Container>
      </div>
    </MainLayout>
  );
};

export default FeedPage;
