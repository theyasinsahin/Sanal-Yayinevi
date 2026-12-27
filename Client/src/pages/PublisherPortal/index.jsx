import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { Link } from 'react-router-dom';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Button } from '../../components/UI/Button';
import PublisherManuscriptReview from '../../components/ManuscriptReview/PublisherManuscriptReview';
import { PORTAL_FEATURES } from '../../graphql/publishing';
import { PUBLISHER_CATALOG } from '../../graphql/publisher';
import OfferSections from './OfferSections';
import './PublisherPortal.css';

const date = value => value ? new Date(value).toLocaleString('tr-TR') : '—';

function Catalog() {
  const [draft, setDraft] = useState('');
  const [selection, setSelection] = useState({ page: 1, search: '' });
  const { data, loading, error, refetch } = useQuery(PUBLISHER_CATALOG, {
    variables: { ...selection, limit: 20 }, fetchPolicy: 'no-cache',
    pollInterval: 30000, notifyOnNetworkStatusChange: true,
    skipPollAttempt: () => document.visibilityState === 'hidden',
  });
  // Never retain privileged catalog content after an authorization/network error.
  const catalog = error ? null : data?.publisherCatalog;
  const applySearch = event => {
    event.preventDefault();
    setSelection(current => ({ ...current, search: draft.trim(), page: 1 }));
  };
  return <>
    <section className="publisher-toolbar" aria-label="Kitap araması">
      <form onSubmit={applySearch} className="publisher-search">
        <label htmlFor="publisher-search">Kitap veya yazar ara</label>
        <div><input id="publisher-search" type="search" maxLength={100} placeholder="Kitap adı, yazar adı veya kullanıcı adı" value={draft} onChange={event => setDraft(event.target.value)} />
          <Button type="submit" variant="primary">Ara</Button></div>
      </form>
    </section>
    <div className="publisher-list-heading">
      <h2>Dijital kitaplar</h2>
      {catalog && <p>{catalog.total} kitap · Son yenileme: <time dateTime={catalog.refreshedAt}>{date(catalog.refreshedAt)}</time></p>}
      <Button variant="outline" size="small" disabled={loading} onClick={() => refetch().catch(() => {})}>Yenile</Button>
    </div>
    {loading && <p role="status">Kitaplar güncelleniyor…</p>}
    {error && <div className="publisher-error" role="alert"><p>Portal verileri alınamadı. Erişiminiz değiştiyse yeniden giriş yapın; bağlantınızı kontrol ederek tekrar deneyebilirsiniz.</p><Button variant="outline" onClick={() => refetch().catch(() => {})}>Tekrar dene</Button></div>}
    {catalog?.items.length === 0 && <div className="publisher-empty"><h3>Aramanıza uygun kitap bulunamadı.</h3><p>Aramanızı değiştirerek yeniden deneyin.</p>
      <Button variant="outline" onClick={() => { setDraft(''); setSelection({ page: 1, search: '' }); }}>Aramayı temizle</Button></div>}
    <div className="publisher-books" aria-busy={loading}>
      {catalog?.items.map(book => <article key={book.id} className="publisher-book">
        <div className="publisher-cover">{book.imageUrl ? <img src={book.imageUrl} alt="" loading="lazy" /> : <span aria-hidden="true">B</span>}</div>
        <div className="publisher-book-info"><p className="publisher-eyebrow">{book.writingStatus === 'COMPLETED' ? 'Yazımı tamamlandı' : 'Yazımı sürüyor'}</p>
          <h3><Link to={book.urlSlug ? `/kitap/${encodeURIComponent(book.urlSlug)}` : `/book-detail/${book.id}`}>{book.title}</Link></h3>
          <p className="publisher-author">{book.authorName}</p>
          <p className="publisher-muted">Dijital yayın: {date(book.publishDate)}</p>
          {book.hasManuscriptReview && <PublisherManuscriptReview bookId={book.id} />}
        </div>
      </article>)}
    </div>
    {catalog && <nav className="publisher-pagination" aria-label="Kitap sayfaları">
      <Button variant="outline" disabled={loading || selection.page <= 1} onClick={() => setSelection(current => ({ ...current, page: current.page - 1 }))}>Önceki</Button>
      <span>Sayfa {catalog.page} / {Math.max(1, catalog.totalPages)}</span>
      <Button variant="outline" disabled={loading || selection.page >= catalog.totalPages} onClick={() => setSelection(current => ({ ...current, page: current.page + 1 }))}>Sonraki</Button>
    </nav>}
  </>;
}

/** The catalogue alone until publisher offers are switched on; then one section per kind of work. */
export default function PublisherPortal() {
  const { data, loading } = useQuery(PORTAL_FEATURES);
  return <MainLayout><div className="publisher-page">
    <header className="publisher-header"><div><p className="publisher-eyebrow">BETİK · YAYINEVLERİ İÇİN</p><h1>Yayınevi <em>Portalı</em></h1>
      <p>Betik’te yayınlanan eserleri keşfedin.</p></div></header>
    {loading ? <p role="status">Portal açılıyor…</p> : data?.appFeatures.publisherOffers ? <OfferSections catalog={<Catalog />} /> : <Catalog />}
  </div></MainLayout>;
}
