import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Link, useSearchParams } from 'react-router-dom';
import { AUTHOR_PUBLISHING, BLOCK_PUBLISHER, CLOSE_OFFER_REQUEST, CLOSE_OFFER_TALK, MY_OFFER_REQUEST, MY_OFFER_REQUESTS, MY_PUBLISHER_OFFERS, OPEN_PUBLISHER_OFFER, PRINT_CHOICES, RESPOND_TO_OFFER } from '../../graphql/publishing';
import { useAuth } from '../../context/AuthContext';
import { errorCode } from '../../utils/packages';
import { DEAL_NAMES, OFFER_NAMES, REQUEST_NAMES, day, percent, specsText } from '../../utils/publishing';
import { Button } from '../UI/Button';
import ConfirmDialog from '../UI/ConfirmDialog';
import Feedback from '../UI/Feedback';
import { Input } from '../UI/Input';
import { Textarea } from '../UI/Textarea';
import OfferTalk from './OfferTalk';
import { Dossier, Estimate, Status, Terms } from './Parts';
import PrintCalculator from './PrintCalculator';
import './Publishing.css';

const BLOCKERS = {
  NOT_COMPLETED: 'Kitap yayımlanmış ve yazımı “Tamamlandı” olarak işaretlenmiş olmalı.',
  RIGHTS_ISSUE: 'Kitapla ilgili sonuçlanmamış bir telif bildirimi ya da kaldırılmış bir içerik var.',
};

function Respond({ offer, accept, close, done }) {
  const { user } = useAuth() || {};
  const [form, setForm] = useState({ message: '', email: user?.email || '', phone: '' }), [share, setShare] = useState(false), [error, setError] = useState('');
  const [respond, { loading }] = useMutation(RESPOND_TO_OFFER);
  const change = event => setForm(values => ({ ...values, [event.target.name]: event.target.value }));
  const submit = async event => {
    event.preventDefault(); setError('');
    try { await respond({ variables: { id: offer.id, accept, message: form.message.trim() || null, email: accept && share ? form.email.trim() || null : null, phone: accept && share ? form.phone.trim() || null : null } }); await done(); }
    catch (failure) { setError(failure.message); }
  };
  return <form className="publishing-panel" onSubmit={submit} aria-label={accept ? 'Görüşmeyi kabul et' : 'Teklifi reddet'}>
    {accept ? <p><strong>Kabul etmek sözleşme imzalamak değildir.</strong> Yalnızca {offer.publisher.name} ile mesajlaşma açılır. Hakların sende kalır, hiçbir yükümlülük doğmaz.</p>
      : <p>{offer.publisher.name} teklifinin kabul edilmediğini görür. Yeniden teklif gönderebilir.</p>}
    <Textarea name="message" label="Mesajın (isteğe bağlı)" rows={3} maxLength={4000} value={form.message} onChange={change} />
    {accept && <label className="publishing-check"><input type="checkbox" checked={share} onChange={event => setShare(event.target.checked)} /> İletişim bilgimi de paylaşmak istiyorum</label>}
    {accept && share && <div className="publishing-fields"><Input name="email" type="email" label="E-posta" value={form.email} onChange={change} maxLength={254} /><Input name="phone" type="tel" label="Telefon" value={form.phone} onChange={change} maxLength={20} /></div>}
    <Feedback error={error} />
    <div className="publishing-actions"><Button type="submit" variant={accept ? 'primary' : 'danger'} isLoading={loading}>{accept ? 'Görüşmeyi kabul et' : 'Reddet'}</Button><Button type="button" variant="outline" onClick={close}>Vazgeç</Button></div>
  </form>;
}

function ReceivedOffer({ id, back, changed }) {
  const [open, { data, error }] = useMutation(OPEN_PUBLISHER_OFFER, { fetchPolicy: 'no-cache' });
  const [endTalk] = useMutation(CLOSE_OFFER_TALK), [block] = useMutation(BLOCK_PUBLISHER);
  const [answer, setAnswer] = useState(null), [asking, setAsking] = useState(''), [failure, setFailure] = useState(''), [note, setNote] = useState('');
  useEffect(() => { open({ variables: { id } }).catch(() => {}); }, [id, open]);
  const offer = data?.openPublisherOffer;
  const reload = async () => { await open({ variables: { id } }); changed(); };
  const act = async () => {
    setFailure('');
    try {
      if (asking === 'close') await endTalk({ variables: { id } });
      else { await block({ variables: { publisherId: offer.publisher.id, blocked: true } }); setNote(`${offer.publisher.name} sana yeni teklif gönderemez. Ayarlar > Yazar bölümünden geri alabilirsin.`); }
      await reload();
    } catch (problem) { setFailure(problem.message); }
    setAsking('');
  };
  const pending = offer?.open && ['SENT', 'VIEWED'].includes(offer.status);
  return <section className="publishing-panel" aria-label="Yayınevi teklifi">
    <Button type="button" variant="link" onClick={back}>← Bütün teklifler</Button>
    {error && !offer && <p role="alert">{error.message}</p>}
    {!offer && !error && <p role="status">Teklif açılıyor…</p>}
    {offer && <>
      <div className="publishing-head"><h3>{offer.publisher.name}</h3><Status names={OFFER_NAMES} value={offer.status} /></div>
      {offer.publisher.intro && <p>{offer.publisher.intro}</p>}
      <Terms offer={offer} />
      <p className="publishing-note">Bu bir görüşme davetidir, bağlayıcı bir teklif değildir. Betik sözleşmenin tarafı değildir. <Link to="/imza-oncesi">İmzadan önce nelere bakmalı?</Link></p>
      {pending && answer === null && <div className="publishing-actions"><Button type="button" onClick={() => setAnswer(true)}>Görüşmeyi kabul et</Button><Button type="button" variant="outline" onClick={() => setAnswer(false)}>Reddet</Button></div>}
      {pending && answer !== null && <Respond offer={offer} accept={answer} close={() => setAnswer(null)} done={async () => { setAnswer(null); await reload(); }} />}
      {offer.status === 'ACCEPTED_FOR_TALKS' && <OfferTalk type="OFFER" record={offer} side="AUTHOR" canWrite={offer.open} closedNote="Bu görüşme kapandı." canShare={offer.open} refresh={reload} />}
      <Feedback error={failure} message={note} />
      <div className="publishing-actions">{offer.status === 'ACCEPTED_FOR_TALKS' && offer.open && <Button type="button" variant="outline" size="small" onClick={() => setAsking('close')}>Görüşmeyi kapat</Button>}
        <Button type="button" variant="link" onClick={() => setAsking('block')}>Bu yayınevini engelle</Button></div>
    </>}
    {asking && <ConfirmDialog title={asking === 'close' ? 'Görüşme kapansın mı?' : 'Yayınevi engellensin mi?'} message={asking === 'close' ? 'İki taraf da artık mesaj gönderemez. Bu işlem geri alınamaz.' : `${offer.publisher.name} kitaplarına yeni teklif gönderemez. Açık görüşmelerin sürer.`}
      confirmLabel={asking === 'close' ? 'Görüşmeyi kapat' : 'Engelle'} tone="danger" onConfirm={act} onCancel={() => setAsking('')} />}
  </section>;
}

function SentRequest({ id, back, changed, labels }) {
  const { data, error, refetch } = useQuery(MY_OFFER_REQUEST, { variables: { id }, fetchPolicy: 'cache-and-network' });
  const [close] = useMutation(CLOSE_OFFER_REQUEST);
  const [asking, setAsking] = useState(false), [failure, setFailure] = useState('');
  const request = data?.myOfferRequest;
  const reload = async () => { await refetch(); changed(); };
  const end = async () => { setFailure(''); try { await close({ variables: { id } }); await reload(); } catch (problem) { setFailure(problem.message); } setAsking(false); };
  return <section className="publishing-panel" aria-label="Teklif talebi">
    <Button type="button" variant="link" onClick={back}>← Bütün talepler</Button>
    {error && !request && <p role="alert">{error.message}</p>}
    {!request && !error && <p role="status">Talep açılıyor…</p>}
    {request && <>
      <div className="publishing-head"><h3>{request.publisher.name}</h3><Status names={REQUEST_NAMES} value={request.status} /></div>
      {request.respondBy && <p>Yayınevinin yanıt için taahhüt ettiği son gün: {day(request.respondBy)}.</p>}
      {request.specs && <p>{specsText(request.specs, labels)}</p>}
      {request.estimate && <Estimate estimate={request.estimate} />}
      {request.dossier && <details><summary>Gönderdiğin dosya</summary><Dossier dossier={request.dossier} /></details>}
      <OfferTalk type="REQUEST" record={request} side="AUTHOR" canWrite={request.open} closedNote="Bu talep kapandı." canShare={request.status === 'REPLIED'} refresh={reload} />
      <Feedback error={failure} />
      {request.open && <div className="publishing-actions"><Button type="button" variant="outline" size="small" onClick={() => setAsking(true)}>Talebi kapat</Button></div>}
    </>}
    {asking && <ConfirmDialog title="Talep kapansın mı?" message="Yayınevi artık bu talep üzerinden yazamaz. Sonra yeni bir talep gönderebilirsin." confirmLabel="Talebi kapat" tone="danger" onConfirm={end} onCancel={() => setAsking(false)} />}
  </section>;
}

function Partner({ publisher, publishing, labels, bookId, onSent, openRequest }) {
  const [open, setOpen] = useState(false);
  return <article className="publishing-panel">
    <div className="publishing-partner">{publisher.logoUrl && <img className="publishing-logo" src={publisher.logoUrl} alt="" loading="lazy" />}
      <div><h4>{publisher.name}</h4><p>{publisher.intro}</p>
        <p className="publishing-note">{publisher.genres.length > 0 && `Yayımladığı türler: ${publisher.genres.map(genre => genre.name).join(', ')}. `}
          Talep için en az {publisher.interestThreshold} kişinin “Basılmasını istiyorum” demiş olması gerekir; kitabında {publishing.interestCount.toLocaleString('tr-TR')}.</p></div></div>
    <details><summary>Anlaşma biçimleri</summary><ul>{publisher.dealTemplates.map(item => <li key={item.id}><strong>{item.title}</strong> ({item.typeLabel}): telif {percent(item.royaltyPercent)}{item.authorCostPercent > 0 && `, baskı masrafının ${percent(item.authorCostPercent)} kadarı yazardan`}. {item.summary}</li>)}</ul></details>
    {publisher.openRequestId ? <div className="publishing-actions"><Button type="button" variant="outline" onClick={() => openRequest(publisher.openRequestId)}>Açık talebini gör</Button></div>
      : publisher.pricesExpired || !publisher.options?.length ? <p>{publisher.pricesExpired ? 'Fiyat tablosunun süresi doldu.' : 'Yayınevi henüz fiyat tablosu girmedi.'} Yenilenince hesap yapabilirsin.</p>
        : open ? <PrintCalculator bookId={bookId} publisher={publisher} publishing={publishing} labels={labels} onSent={onSent} />
          : <div className="publishing-actions"><Button type="button" variant="outline" onClick={() => setOpen(true)}>Baskı hesabı yap</Button></div>}
  </article>;
}

const Pages = ({ list, page, setPage }) => list.totalPages > 1 && <div className="publishing-actions"><Button type="button" variant="outline" size="small" disabled={page <= 1} onClick={() => setPage(page - 1)}>Önceki</Button><span>{page} / {list.totalPages}</span><Button type="button" variant="outline" size="small" disabled={page >= list.totalPages} onClick={() => setPage(page + 1)}>Sonraki</Button></div>;

/** The "Yayınevi" panel of a book: received offers (free), partner publishers, the cost calculator and sent requests. */
export default function AuthorPublishingTab({ book }) {
  const bookId = book.id;
  const [params, setParams] = useSearchParams();
  const [offerPage, setOfferPage] = useState(1), [requestPage, setRequestPage] = useState(1);
  const main = useQuery(AUTHOR_PUBLISHING, { variables: { bookId }, fetchPolicy: 'cache-and-network' });
  const offers = useQuery(MY_PUBLISHER_OFFERS, { variables: { bookId, page: offerPage }, fetchPolicy: 'cache-and-network' });
  const requests = useQuery(MY_OFFER_REQUESTS, { variables: { bookId, page: requestPage }, fetchPolicy: 'cache-and-network' });
  const labels = useQuery(PRINT_CHOICES).data?.printChoices;
  const publishing = main.data?.authorPublishing, received = offers.data?.myPublisherOffers, sent = requests.data?.myOfferRequests;
  const offerId = params.get('teklif'), requestId = params.get('talep');
  const go = values => setParams({ panel: 'publishing', ...values }, { replace: true });
  const refresh = () => Promise.all([main.refetch(), offers.refetch(), requests.refetch()]).catch(() => {});

  if (errorCode(main.error) === 'FEATURE_DISABLED') return <section className="publishing"><h2>Yayınevi</h2><p>Yayınevi teklifleri henüz açılmadı. Açılınca anlaşmalı yayınevlerini, baskı hesabını ve sana gelen teklifleri burada göreceksin.</p></section>;
  if (offerId) return <div className="publishing"><ReceivedOffer id={offerId} back={() => go({})} changed={refresh} /></div>;
  if (requestId) return <div className="publishing"><SentRequest id={requestId} back={() => go({})} changed={refresh} labels={labels} /></div>;
  return <section className="publishing" aria-label="Yayınevi">
    <header className="publishing-lead">{publishing && <p className="publishing-lead__count"><strong>{publishing.interestCount.toLocaleString('tr-TR')}</strong> okur “Basılmasını istiyorum” dedi</p>}<div><h2>Yayınevi</h2><p>Betik sözleşmenin tarafı değildir. <Link to="/imza-oncesi">İmzadan önce nelere bakmalı?</Link></p></div></header>
    {main.error && !publishing && <p role="alert">{main.error.message} <Button type="button" variant="link" onClick={refresh}>Tekrar dene</Button></p>}
    {!publishing && !main.error && <p role="status">Yükleniyor…</p>}
    <section aria-label="Gelen teklifler"><h3>Gelen teklifler</h3><p className="publishing-note">Teklif almak ve yanıtlamak ücretsizdir. Kabul etmek yalnızca görüşme açar, hiçbir şey imzalamış olmazsın.</p>
      {offers.error && !received && <p role="alert">Teklifler yüklenemedi.</p>}
      {received?.total === 0 && <p>Henüz teklif gelmedi. Tamamlanmış kitabını yayınevleri keşif listesinde görür.</p>}
      {received?.items.length > 0 && <ul className="publishing-list">{received.items.map(offer => <li key={offer.id}><div><strong>{offer.publisher.name}</strong><p>{DEAL_NAMES[offer.dealType]} · {day(offer.createdAt)}{offer.open && ['SENT', 'VIEWED'].includes(offer.status) && ` · ${day(offer.validUntil)} gününe kadar`}</p></div>
        <Status names={OFFER_NAMES} value={offer.status} /><Button type="button" variant="outline" size="small" aria-label={`${offer.publisher.name} teklifini aç`} onClick={() => go({ teklif: offer.id })}>Aç</Button></li>)}</ul>}
      {received && <Pages list={received} page={offerPage} setPage={setOfferPage} />}
    </section>
    {sent?.total > 0 && <section aria-label="Taleplerin"><h3>Gönderdiğin talepler</h3>
      <ul className="publishing-list">{sent.items.map(request => <li key={request.id}><div><strong>{request.publisher.name}</strong><p>{day(request.createdAt)}{request.respondBy && ` · Yanıt için son gün ${day(request.respondBy)}`}</p></div>
        <Status names={REQUEST_NAMES} value={request.status} /><Button type="button" variant="outline" size="small" aria-label={`${request.publisher.name} talebini aç`} onClick={() => go({ talep: request.id })}>Aç</Button></li>)}</ul>
      <Pages list={sent} page={requestPage} setPage={setRequestPage} />
    </section>}
    {publishing && <section aria-label="Anlaşmalı yayınevleri"><h3>Anlaşmalı yayınevleri</h3>
      {publishing.blockers.map(blocker => <p key={blocker} className="ui-notice">{BLOCKERS[blocker]} Bu yüzden şu anda talep gönderemezsin, hesap yapabilirsin.</p>)}
      {publishing.publishers.length === 0 && <p>Şu anda anlaşmalı yayınevi yok.</p>}
      {publishing.publishers.map(publisher => <Partner key={publisher.id} publisher={publisher} publishing={publishing} labels={labels} bookId={bookId} onSent={refresh} openRequest={id => go({ talep: id })} />)}
    </section>}
  </section>;
}
