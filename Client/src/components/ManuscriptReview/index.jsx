import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { MANUSCRIPT_REVIEW, MANUSCRIPT_REVIEW_ESTIMATE, REQUEST_MANUSCRIPT_REVIEW, SET_MANUSCRIPT_REVIEW_CONSENT, SET_MANUSCRIPT_REVIEW_SHARING } from '../../graphql/manuscriptReview';
import EntitlementCard from '../Packages/EntitlementCard';
import useEntitlement from '../../hooks/useEntitlement';
import { Button } from '../UI/Button';
import ConfirmDialog from '../UI/ConfirmDialog';
import ManuscriptReport, { Metrics } from './ManuscriptReport';
import './ManuscriptReview.css';

const usd = value => `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.max(value, 0.01))} USD`;
const date = value => new Date(value).toLocaleString('tr-TR');
const WAITING = { PENDING: 'Sırada. Birkaç dakika sürebilir; bu sayfada beklemen gerekmez, hazır olunca bildirim alırsın.', RUNNING: 'Metin okunuyor. Hazır olunca bildirim alırsın.', WAITING_BUDGET: 'Bu ayki değerlendirme bütçesi doldu. İsteğin sırada bekliyor.' };
const running = review => Boolean(review && WAITING[review.state]);

/** Pre-assessment of a manuscript, asked for by its author. Nothing is sent before the author agrees. */
export default function ManuscriptReview({ bookId }) {
  const variables = { bookId }, entitled = useEntitlement('AUTHOR_MANUSCRIPT_REVIEW');
  const { data, loading, error, refetch } = useQuery(MANUSCRIPT_REVIEW, { variables, fetchPolicy: 'network-only' });
  const review = data?.manuscriptReview;
  // Looks for news only while there is something to wait for.
  useQuery(MANUSCRIPT_REVIEW, { variables, skip: !running(review), pollInterval: 15000, fetchPolicy: 'network-only', skipPollAttempt: () => document.visibilityState === 'hidden' });
  const { data: estimateData, error: estimateError, refetch: refetchEstimate } = useQuery(MANUSCRIPT_REVIEW_ESTIMATE, { variables, fetchPolicy: 'network-only' });
  const estimate = estimateData?.manuscriptReviewEstimate, consent = estimate?.consent;
  const [request] = useMutation(REQUEST_MANUSCRIPT_REVIEW), [setConsent] = useMutation(SET_MANUSCRIPT_REVIEW_CONSENT), [setSharing] = useMutation(SET_MANUSCRIPT_REVIEW_SHARING);
  const [agreed, setAgreed] = useState(false), [busy, setBusy] = useState(false), [failure, setFailure] = useState(''), [question, setQuestion] = useState(null);

  const act = async work => {
    if (busy) return;
    setBusy(true); setFailure('');
    try { await work(); } catch (problem) { setFailure(problem.message); }
    await Promise.all([refetch(), refetchEstimate()]).catch(() => {});
    setBusy(false);
  };
  const start = () => act(async () => {
    if (!consent.accepted) await setConsent({ variables: { accept: true, version: consent.version } });
    await request({ variables });
  });

  if (error || estimateError) return <section className="manuscript" aria-label="Ön Değerlendirme"><div className="ui-notice" role="alert"><p>{(error || estimateError).message}</p><Button type="button" variant="outline" size="small" onClick={() => act(async () => {})}>Yeniden dene</Button></div></section>;
  if ((loading && !data) || !estimate) return <section className="manuscript" aria-label="Ön Değerlendirme"><p role="status">Ön değerlendirme yükleniyor…</p></section>;

  const canStart = estimate.enabled && !running(review) && !estimate.alreadyReviewed && (!review || review.outdated || (review.state === 'FAILED' && review.canRetry)) && estimate.metrics.words > 0;
  return <section className="manuscript" aria-label="Ön Değerlendirme">
    <header><h2>Ön Değerlendirme</h2>
      <p>Yapay zekâ kitabını okuyup özet, güçlü ve zayıf yönler, tutarsızlıklar ve tür önerileri içeren bir rapor hazırlar. Bu bir yayın kararı değildir ve başvurunu etkilemez. Raporu sen ve Betik yöneticileri görür; yayınevleri yalnızca sen paylaşırsan görür.</p></header>
    {failure && <p className="ui-notice" role="alert">{failure}</p>}
    {running(review) && <p className="ui-notice" role="status">{WAITING[review.state]}</p>}
    {review?.state === 'FAILED' && !review.outdated && <p className="ui-notice" role="status">Son değerlendirme tamamlanamadı. {review.failure}</p>}

    {canStart && !entitled && <EntitlementCard entitlement="AUTHOR_MANUSCRIPT_REVIEW"><p>Hazır raporların sana açık kalır. Yeni bir metin için rapor istemek bir pakette.</p></EntitlementCard>}
    {canStart && entitled && <div className="manuscript-request"><h3>{review?.report ? 'Yeni metin için rapor' : 'Rapor iste'}</h3>
      {review?.report && <p>Metin, son rapordan sonra değişti.</p>}
      <p>{estimate.source === 'PRINT_VERSION' ? 'Basım başvurundaki sabitlenmiş metin okunacak.' : 'Gizli bölümler dahil, kayıtlı bütün bölümler okunacak.'} Değerlendirme en fazla {usd(estimate.estimatedUsd)} tutar; ücreti Betik karşılar.</p>
      <Metrics metrics={estimate.metrics} />
      {!estimate.withinLimit && <p role="alert">Kitap başına sınır {usd(estimate.limitUsd)} olduğu için bu uzunlukta bir metin değerlendirilemiyor.</p>}
      {!consent.accepted && <div className="manuscript-consent"><p>{consent.text}</p><label><input type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} /> Okudum, metnimin değerlendirme için gönderilmesine onay veriyorum.</label></div>}
      <Button type="button" disabled={busy || !estimate.withinLimit || !(consent.accepted || agreed)} onClick={start}>{review?.state === 'FAILED' && !review.outdated ? 'Yeniden dene' : 'Ön değerlendirme iste'}</Button>
    </div>}
    {!estimate.enabled && !running(review) && <p className="ui-notice">Ön değerlendirme şu anda kapalı.{review?.report && ' Hazır raporunu görmeye devam edebilirsin.'}</p>}

    {review?.report && <div><div className="manuscript-heading"><h3>Rapor</h3><p>{date(review.finishedAt)}</p></div>
      {review.outdated && <p className="manuscript-note">Bu rapor metnin önceki hâline ait.</p>}
      <div className="manuscript-sharing"><p>{review.sharedWithPublishers ? 'Bu rapor yayınevleriyle paylaşılıyor.' : 'Bu raporu yayınevleri göremiyor.'}</p>
        <Button type="button" variant="outline" size="small" disabled={busy} onClick={() => (review.sharedWithPublishers ? act(() => setSharing({ variables: { bookId, shared: false } })) : setQuestion('share'))}>{review.sharedWithPublishers ? 'Paylaşımı durdur' : 'Yayınevleriyle paylaş'}</Button></div>
      <ManuscriptReport report={review.report} metrics={review.metrics} /></div>}

    {consent.accepted && <footer className="manuscript-note"><p>Metnini gönderme onayını {date(consent.acceptedAt)} tarihinde verdin.</p><Button type="button" variant="ghost" size="small" disabled={busy} onClick={() => setQuestion('revoke')}>Onayı geri çek</Button></footer>}
    {question === 'share' && <ConfirmDialog title="Rapor yayınevleriyle paylaşılsın mı?" message="Portaldaki bütün yayınevleri özet, puanlar ve geliştirilecek yönler dahil raporun tamamını görür. Paylaşımı istediğin zaman durdurabilirsin." confirmLabel="Paylaş" onCancel={() => setQuestion(null)}
      onConfirm={() => { setQuestion(null); act(() => setSharing({ variables: { bookId, shared: true } })); }} />}
    {question === 'revoke' && <ConfirmDialog title="Onay geri çekilsin mi?" message="Yeni değerlendirme yapılmaz, süren değerlendirme durur. Hazır raporların kalır." confirmLabel="Geri çek" onCancel={() => setQuestion(null)}
      onConfirm={() => { setQuestion(null); setAgreed(false); act(() => setConsent({ variables: { accept: false } })); }} />}
  </section>;
}
