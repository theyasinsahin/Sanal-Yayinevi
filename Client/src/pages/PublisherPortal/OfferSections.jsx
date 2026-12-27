import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Link, useSearchParams } from 'react-router-dom';
import { CLOSE_OFFER_REQUEST, CLOSE_OFFER_TALK, DECLINE_OFFER_REQUEST, MY_PUBLISHER, OPEN_PUBLISHER_REQUEST, PRINT_CHOICES, PUBLISHER_DISCOVERY, PUBLISHER_REQUESTS, SENT_PUBLISHER_OFFER, SENT_PUBLISHER_OFFERS, WITHDRAW_OFFER } from '../../graphql/publishing';
import { GET_ALL_GENRES } from '../../graphql/queries/genre';
import PublisherManuscriptReview from '../../components/ManuscriptReview/PublisherManuscriptReview';
import OfferTalk from '../../components/Publishing/OfferTalk';
import { Dossier, Estimate, Status, Terms } from '../../components/Publishing/Parts';
import PriceTableEditor from '../../components/Publishing/PriceTableEditor';
import TemplatesEditor from '../../components/Publishing/TemplatesEditor';
import { Button } from '../../components/UI/Button';
import ConfirmDialog from '../../components/UI/ConfirmDialog';
import Feedback from '../../components/UI/Feedback';
import { Input } from '../../components/UI/Input';
import { Select } from '../../components/UI/Select';
import { Textarea } from '../../components/UI/Textarea';
import { DEAL_NAMES, OFFER_NAMES, REQUEST_NAMES, day, options, percent, specsText } from '../../utils/publishing';
import OfferForm from './OfferForm';
import '../../components/Publishing/Publishing.css';

const SECTIONS = [['kesif', 'Keşif'], ['teklifler', 'Teklifler'], ['talepler', 'Gelen talepler'], ['fiyatlar', 'Fiyat tablosu'], ['sablonlar', 'Anlaşma şablonları'], ['katalog', 'Bütün kitaplar']];
const SORTS = [{ value: 'INTEREST', label: 'Basılmasını istiyorum sayısına göre' }, { value: 'COMPLETION', label: 'Bitirme oranına göre' }, { value: 'NEWEST', label: 'En yeniler' }];
const SETUP = { PARTNERSHIP: 'ortaklık sözleşmesi', ACTIVE: 'kaydın açılması', TRADITIONAL_TEMPLATE: 'masrafı yayınevinin üstlendiği bir anlaşma şablonu', MEMBER: 'kayda bağlı bir hesap' };

const Pages = ({ list, page, setPage }) => list.totalPages > 1 && <nav className="publisher-pagination" aria-label="Sayfalar"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Önceki</Button><span>Sayfa {page} / {list.totalPages}</span><Button variant="outline" disabled={page >= list.totalPages} onClick={() => setPage(page + 1)}>Sonraki</Button></nav>;

function Discovery({ canOffer, openOffer }) {
  const [draft, setDraft] = useState(''), [filter, setFilter] = useState({ search: '', genreId: '', sort: 'INTEREST' }), [page, setPage] = useState(1), [target, setTarget] = useState(null), [message, setMessage] = useState('');
  const genres = useQuery(GET_ALL_GENRES).data?.getAllGenres || [];
  const { data, loading, error, refetch } = useQuery(PUBLISHER_DISCOVERY, { variables: { ...filter, genreId: filter.genreId || null, page }, fetchPolicy: 'no-cache' });
  const list = error ? null : data?.publisherDiscovery;
  const apply = values => { setPage(1); setMessage(''); setFilter(current => ({ ...current, ...values })); };
  return <section aria-label="Keşif">
    <h2>Tamamlanmış kitaplar</h2>
    <p className="publishing-note">Sayılar saatte bir yenilenir. “Basılmasını istiyorum” ilgi göstergesidir, satış ya da ön sipariş değildir. Tek tek okurlar hakkında bilgi verilmez.</p>
    <form className="publishing-fields" onSubmit={event => { event.preventDefault(); apply({ search: draft.trim() }); }}>
      <Input name="discovery-search" type="search" label="Kitap veya yazar" maxLength={100} value={draft} onChange={event => setDraft(event.target.value)} />
      <Select name="discovery-genre" label="Tür" value={filter.genreId} onChange={event => apply({ genreId: event.target.value })} options={[{ value: '', label: 'Bütün türler' }, ...genres.filter(genre => genre.isActive).map(genre => ({ value: genre.id, label: genre.name }))]} />
      <Select name="discovery-sort" label="Sıralama" value={filter.sort} onChange={event => apply({ sort: event.target.value })} options={SORTS} />
      <div className="publishing-actions"><Button type="submit">Ara</Button></div>
    </form>
    <Feedback message={message} />
    {loading && <p role="status">Kitaplar yükleniyor…</p>}
    {error && <p role="alert">{error.message} <Button variant="link" onClick={() => refetch().catch(() => {})}>Tekrar dene</Button></p>}
    {list?.total === 0 && <p>Bu seçime uyan kitap yok.</p>}
    <div className="publisher-books">{list?.items.map(book => <article key={book.id} className="publisher-book">
      <div className="publisher-cover">{book.imageUrl ? <img src={book.imageUrl} alt="" loading="lazy" /> : <span aria-hidden="true">B</span>}</div>
      <div className="publisher-book-info"><h3><Link to={book.urlSlug ? `/kitap/${encodeURIComponent(book.urlSlug)}` : `/book-detail/${book.id}`}>{book.title}</Link></h3>
        <p className="publisher-author">{book.authorName}</p><p className="publisher-muted">{book.genres.join(', ')}</p>
        <dl className="publishing-facts"><div><dt>Basılmasını istiyorum</dt><dd>{book.interestCount.toLocaleString('tr-TR')}</dd></div><div><dt>Okur</dt><dd>{book.readerCount.toLocaleString('tr-TR')}</dd></div>
          <div><dt>Bitirme</dt><dd>{book.completionRate == null ? '—' : percent(book.completionRate)}</dd></div></dl>
        {book.hasManuscriptReview && <PublisherManuscriptReview bookId={book.id} />}
        {book.openOfferId ? <Button variant="outline" size="small" onClick={() => openOffer(book.openOfferId)}>Açık teklifinizi görün</Button>
          : !book.acceptsOffers ? <p className="publisher-muted">Yazar şu anda teklif almıyor.</p>
            : canOffer && target !== book.id && <Button size="small" onClick={() => { setTarget(book.id); setMessage(''); }}>Teklif gönder</Button>}
        {target === book.id && <OfferForm book={book} onCancel={() => setTarget(null)} onSent={() => { setTarget(null); setMessage(`“${book.title}” için teklif gönderildi.`); refetch().catch(() => {}); }} />}
      </div></article>)}</div>
    {list && <Pages list={list} page={page} setPage={setPage} />}
  </section>;
}

function SentOffer({ id, back }) {
  const { data, error, refetch } = useQuery(SENT_PUBLISHER_OFFER, { variables: { id }, fetchPolicy: 'network-only' });
  const [withdraw] = useMutation(WITHDRAW_OFFER), [close] = useMutation(CLOSE_OFFER_TALK);
  const [asking, setAsking] = useState(false), [failure, setFailure] = useState('');
  const offer = data?.sentPublisherOffer, talking = offer?.status === 'ACCEPTED_FOR_TALKS';
  const act = async () => { setFailure(''); try { await (talking ? close : withdraw)({ variables: { id } }); await refetch(); } catch (problem) { setFailure(problem.message); } setAsking(false); };
  return <section className="publishing-panel" aria-label="Gönderilen teklif">
    <Button variant="link" onClick={back}>← Bütün teklifler</Button>
    {error && !offer && <p role="alert">{error.message}</p>}
    {offer && <><div className="publishing-head"><h3>{offer.bookTitle || 'Kitap'}</h3><Status names={OFFER_NAMES} value={offer.status} /></div>
      <Terms offer={offer} />
      {talking ? <OfferTalk type="OFFER" record={offer} side="PUBLISHER" canWrite={offer.open} closedNote="Bu görüşme kapandı." canReport refresh={refetch} /> : offer.open && <p>Yazar kabul edince mesajlaşma burada açılır.</p>}
      <Feedback error={failure} />
      {offer.open && <div className="publishing-actions"><Button variant="outline" size="small" onClick={() => setAsking(true)}>{talking ? 'Görüşmeyi kapat' : 'Teklifi geri çek'}</Button></div>}</>}
    {asking && <ConfirmDialog title={talking ? 'Görüşme kapansın mı?' : 'Teklif geri çekilsin mi?'} message="Bu işlem geri alınamaz. Yazara bildirilir." confirmLabel={talking ? 'Görüşmeyi kapat' : 'Geri çek'} tone="danger" onConfirm={act} onCancel={() => setAsking(false)} />}
  </section>;
}

function Offers({ id, go }) {
  const [status, setStatus] = useState(''), [page, setPage] = useState(1);
  const { data, error } = useQuery(SENT_PUBLISHER_OFFERS, { variables: { status: status || null, page }, skip: Boolean(id), fetchPolicy: 'network-only' });
  if (id) return <SentOffer id={id} back={() => go({ bolum: 'teklifler' })} />;
  const list = data?.sentPublisherOffers;
  return <section aria-label="Teklifler"><h2>Gönderdiğiniz teklifler</h2>
    <Select name="offer-status" label="Durum" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} options={options(OFFER_NAMES, 'Hepsi')} />
    {error && <p role="alert">{error.message}</p>}{list?.total === 0 && <p>Bu durumda teklif yok. Keşif bölümünden bir kitaba teklif gönderebilirsiniz.</p>}
    <ul className="publishing-list">{list?.items.map(offer => <li key={offer.id}><div><strong>{offer.bookTitle || 'Kitap'}</strong><p>{DEAL_NAMES[offer.dealType]} · {day(offer.createdAt)} · {day(offer.validUntil)} gününe kadar</p></div>
      <Status names={OFFER_NAMES} value={offer.status} /><Button variant="outline" size="small" aria-label={`${offer.bookTitle || 'Kitap'} teklifini aç`} onClick={() => go({ bolum: 'teklifler', teklif: offer.id })}>Aç</Button></li>)}</ul>
    {list && <Pages list={list} page={page} setPage={setPage} />}
  </section>;
}

function IncomingRequest({ id, back }) {
  const labels = useQuery(PRINT_CHOICES).data?.printChoices;
  const [open, { data, error }] = useMutation(OPEN_PUBLISHER_REQUEST, { fetchPolicy: 'no-cache' });
  const [decline, { loading }] = useMutation(DECLINE_OFFER_REQUEST), [close] = useMutation(CLOSE_OFFER_REQUEST);
  const [asking, setAsking] = useState(''), [note, setNote] = useState(''), [failure, setFailure] = useState('');
  useEffect(() => { open({ variables: { id } }).catch(() => {}); }, [id, open]);
  const reload = () => open({ variables: { id } });
  const request = data?.openPublisherRequest;
  const act = async () => {
    setFailure('');
    try { if (asking === 'close') await close({ variables: { id } }); else await decline({ variables: { id, message: note.trim() || null } }); await reload(); } catch (problem) { setFailure(problem.message); }
    setAsking('');
  };
  return <section className="publishing-panel" aria-label="Yazar talebi">
    <Button variant="link" onClick={back}>← Bütün talepler</Button>
    {error && !request && <p role="alert">{error.message}</p>}
    {request && <><div className="publishing-head"><h3>{request.bookTitle || 'Kitap'}</h3><Status names={REQUEST_NAMES} value={request.status} /></div>
      {request.respondBy && <p>Yanıt için taahhüt ettiğiniz son gün: {day(request.respondBy)}.</p>}
      {request.specs && <p>{specsText(request.specs, labels)}</p>}
      {request.estimate && <Estimate estimate={request.estimate} />}
      {request.dossier && <Dossier dossier={request.dossier} />}
      <OfferTalk type="REQUEST" record={request} side="PUBLISHER" canWrite={request.open} closedNote="Bu talep kapandı." canReport={['REPLIED', 'CONTACT_SHARED'].includes(request.status)} refresh={reload} />
      <Feedback error={failure} />
      {request.open && <div className="publishing-actions">{request.status !== 'CONTACT_SHARED' && <Button variant="outline" size="small" onClick={() => setAsking('decline')}>Talebi reddet</Button>}
        <Button variant="outline" size="small" onClick={() => setAsking('close')}>Görüşmeyi kapat</Button></div>}</>}
    {asking && <ConfirmDialog title={asking === 'close' ? 'Görüşme kapansın mı?' : 'Talep reddedilsin mi?'} message="Bu işlem geri alınamaz. Yazara bildirilir." confirmLabel={asking === 'close' ? 'Görüşmeyi kapat' : 'Reddet'} tone="danger" busy={loading} onConfirm={act} onCancel={() => setAsking('')}>
      {asking === 'decline' && <Textarea name="decline-note" label="Yazara not (isteğe bağlı)" rows={3} maxLength={2000} value={note} onChange={event => setNote(event.target.value)} />}</ConfirmDialog>}
  </section>;
}

function Requests({ id, go }) {
  const [status, setStatus] = useState(''), [page, setPage] = useState(1);
  const { data, error } = useQuery(PUBLISHER_REQUESTS, { variables: { status: status || null, page }, skip: Boolean(id), fetchPolicy: 'network-only' });
  if (id) return <IncomingRequest id={id} back={() => go({ bolum: 'talepler' })} />;
  const list = data?.publisherRequests;
  return <section aria-label="Gelen talepler"><h2>Yazarlardan gelen talepler</h2>
    <Select name="request-status" label="Durum" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} options={options(REQUEST_NAMES, 'Hepsi')} />
    {error && <p role="alert">{error.message}</p>}{list?.total === 0 && <p>Bu durumda talep yok.</p>}
    <ul className="publishing-list">{list?.items.map(request => <li key={request.id}><div><strong>{request.bookTitle || 'Kitap'}</strong><p>{day(request.createdAt)}{request.respondBy && ` · Yanıt için son gün ${day(request.respondBy)}`}</p></div>
      <Status names={REQUEST_NAMES} value={request.status} /><Button variant="outline" size="small" aria-label={`${request.bookTitle || 'Kitap'} talebini aç`} onClick={() => go({ bolum: 'talepler', talep: request.id })}>Aç</Button></li>)}</ul>
    {list && <Pages list={list} page={page} setPage={setPage} />}
  </section>;
}

/** The portal of a partner publisher. An account without a publisher keeps the catalogue. */
export default function OfferSections({ catalog }) {
  const [params, setParams] = useSearchParams();
  const { data, loading, error, refetch } = useQuery(MY_PUBLISHER, { fetchPolicy: 'network-only' });
  const publisher = data?.myPublisher, section = SECTIONS.some(([id]) => id === params.get('bolum')) ? params.get('bolum') : 'kesif';
  const go = values => setParams(values);
  if (loading && !data) return <p role="status">Yayınevi bilgileri yükleniyor…</p>;
  if (error && !data) return <p role="alert">{error.message} <Button variant="link" onClick={() => refetch().catch(() => {})}>Tekrar dene</Button></p>;
  if (!publisher) return <><p className="ui-notice">Hesabınız henüz bir yayınevi kaydına bağlı değil. Teklif gönderip almak için Betik yönetimiyle görüşün.</p>{catalog}</>;
  return <div className="publishing publisher-offers">
    <div className="publishing-partner">{publisher.logoUrl && <img className="publishing-logo" src={publisher.logoUrl} alt="" />}<div><h2>{publisher.name}</h2><p className="publishing-note">Talep için gereken “Basılmasını istiyorum” sayısı {publisher.interestThreshold}, yanıt süreniz {publisher.responseDays} gün. Değiştirmek için Betik yönetimiyle görüşün.</p></div></div>
    {publisher.setupNeeded.length > 0 && <p className="ui-notice">Yazarlar sizi henüz görmüyor. Eksik: {publisher.setupNeeded.map(step => SETUP[step]).join(', ')}.</p>}
    <nav className="publishing-tabs" aria-label="Portal bölümleri">{SECTIONS.map(([id, label]) => <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => go({ bolum: id })}>{label}</button>)}</nav>
    {section === 'kesif' && <Discovery canOffer={!publisher.setupNeeded.length} openOffer={id => go({ bolum: 'teklifler', teklif: id })} />}
    {section === 'teklifler' && <Offers id={params.get('teklif')} go={go} />}
    {section === 'talepler' && <Requests id={params.get('talep')} go={go} />}
    {section === 'fiyatlar' && <section aria-label="Fiyat tablosu"><h2>Fiyat tablosu</h2><PriceTableEditor publisher={publisher} onSaved={refetch} /></section>}
    {section === 'sablonlar' && <section aria-label="Anlaşma şablonları"><h2>Anlaşma şablonları</h2><TemplatesEditor publisher={publisher} onSaved={refetch} /></section>}
    {section === 'katalog' && <div>{catalog}</div>}
  </div>;
}
