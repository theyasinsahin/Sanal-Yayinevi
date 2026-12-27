import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import { Button } from '../../UI/Button';
import Feedback from '../../UI/Feedback';
import StudentVerification from '../../Packages/StudentVerification';
import { CANCEL_SUBSCRIPTION, MY_SUBSCRIPTIONS, RETRY_SUBSCRIPTION_PAYMENT } from '../../../graphql/subscription';
import { money } from '../../../utils/money';
import { PACKAGE_NAMES, PERIOD_NAMES } from '../../../utils/packages';
import '../../Packages/Packages.css';

const day = value => new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeZone: 'Europe/Istanbul' }).format(new Date(value));
const EVENTS = { STARTED: 'Abonelik başladı', TRIAL_STARTED: 'Ücretsiz deneme başladı', PAYMENT: 'Ödeme alındı', PAYMENT_FAILED: 'Ödeme alınamadı', CANCELED: 'İptal edildi', REPLACED: 'Yerine yeni abonelik başladı', EXPIRED: 'Sona erdi', PRICE_CHANGED: 'Normal fiyata geçti' };
const STATUS = {
  TRIALING: item => `Ücretsiz deneme. ${day(item.trialEndsAt)} tarihinde bitince ${money(item.renewalMinor ?? item.priceMinor)} çekilir.`,
  ACTIVE: item => `Açık. ${day(item.renewsAt)} tarihinde ${money(item.renewalMinor ?? item.priceMinor)} ile yenilenir.`,
  PAST_DUE: item => `Ödeme alınamadı. Paketin ${day(item.accessEndsAt)} tarihine kadar açık.`,
  CANCELED: item => `İptal edildi, yenilenmeyecek. Paketin ${day(item.accessEndsAt)} tarihine kadar açık.`,
  EXPIRED: () => 'Sona erdi.',
};
const MONTH = 30 * 86400000;
/** Shown for the last month of the verification, and until the price has changed. */
const studentEnds = item => item.variant === 'STUDENT' && ['TRIALING', 'ACTIVE'].includes(item.status) && item.studentUntil && new Date(item.studentUntil) - Date.now() <= MONTH;
const resumePath = item => `/paketler/odeme?paket=${item.plan}&donem=${item.period === 'YEARLY' ? 'yillik' : 'aylik'}${item.variant === 'STUDENT' ? '&fiyat=ogrenci' : ''}&yenile=${item.id}`;

function Subscription({ item, refresh }) {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [cancel, { loading: canceling }] = useMutation(CANCEL_SUBSCRIPTION);
  const [retry, { loading: retrying }] = useMutation(RETRY_SUBSCRIPTION_PAYMENT);
  const act = (work, done) => async () => {
    setError(''); setMessage('');
    try { await work({ variables: { id: item.id } }); setMessage(done); refresh().catch(() => {}); } catch (failure) { setError(failure.message); }
  };
  const canCancel = item.open && ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(item.status);
  return <article className="package-subscription" aria-label={`${PACKAGE_NAMES[item.plan]} aboneliği`}>
    <h3>{PACKAGE_NAMES[item.plan]}</h3>
    <p>{PERIOD_NAMES[item.period]}{item.variant === 'STUDENT' ? ', öğrenci' : ''} · {money(item.priceMinor)}</p>
    <p>{STATUS[item.status](item)}</p>
    {item.open && item.creditDays > 0 && <p>Önceki paketinden kalan {item.creditDays} gün, ödenmiş dönemin sonuna eklenir.</p>}
    {item.open && <div className="package-subscription__actions">
      {item.canRetryPayment && <Button onClick={act(retry, 'Ödeme alındı.')} isLoading={retrying}>Ödemeyi yeniden dene</Button>}
      {['CANCELED', 'PAST_DUE'].includes(item.status) && <Link className="btn btn-outline btn-medium" to={resumePath(item)}>{item.status === 'CANCELED' ? 'Yeniden başlat' : 'Kartını yenile'}</Link>}
      {canCancel && <Button variant="outline" onClick={act(cancel, 'Aboneliğin iptal edildi.')} isLoading={canceling}>İptal et</Button>}
    </div>}
    {studentEnds(item) && <><p className="ui-notice">Öğrenci doğrulaman {day(item.studentUntil)} tarihinde {new Date(item.studentUntil) > new Date() ? 'bitiyor' : 'bitti'}. Yeniden doğrularsan fiyatın değişmez. Doğrulamazsan paketin sonraki yenilemeden itibaren normal fiyatla sürer.</p>
      <StudentVerification onVerified={refresh} /></>}
    <Feedback error={error} message={message} />
    {item.events?.length > 0 && <details><summary>Geçmiş</summary><ul>{item.events.map(event => <li key={event.id}>{day(event.at)} · {EVENTS[event.type] || event.type}{event.amountMinor && ['PAYMENT', 'PAYMENT_FAILED', 'PRICE_CHANGED'].includes(event.type) ? ` · ${money(event.amountMinor)}` : ''}</li>)}</ul></details>}
  </article>;
}

export default function SubscriptionSettings() {
  const { data, loading, error, refetch } = useQuery(MY_SUBSCRIPTIONS, { fetchPolicy: 'network-only' });
  const open = data?.mySubscriptions.filter(item => item.open) || [], ended = data?.mySubscriptions.filter(item => !item.open) || [], gifts = data?.myComplimentaryPackages || [];
  return <div className="settings-section">
    <div className="settings-section-header"><h2 className="settings-section-title">Aboneliğim</h2>
      <p className="settings-section-desc">Paketlerin, yenileme tarihleri ve ödeme geçmişin.</p></div>
    {loading && !data && <p role="status">Aboneliklerin yükleniyor…</p>}
    <Feedback error={error && !data && 'Aboneliklerin yüklenemedi. Biraz sonra yeniden dene.'} />
    {data && <>
      {gifts.map(gift => <p key={gift.id} className="ui-notice">Betik sana {PACKAGE_NAMES[gift.plan]} paketini hediye etti. {day(gift.endsAt)} tarihine kadar açık, ücret alınmaz.</p>)}
      {open.map(item => <Subscription key={item.id} item={item} refresh={refetch} />)}
      {!open.length && !gifts.length && <p>Açık bir paketin yok.</p>}
      <Link className="ui-text-link" to="/paketler">Paketlere bak</Link>
      {ended.length > 0 && <details className="package-subscription"><summary>Biten abonelikler ({ended.length})</summary>{ended.map(item => <Subscription key={item.id} item={item} refresh={refetch} />)}</details>}
    </>}
  </div>;
}
