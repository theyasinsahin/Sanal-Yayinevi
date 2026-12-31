import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { PageMasthead } from '../../components/UI/PageMasthead';
import Feedback from '../../components/UI/Feedback';
import { useAuth } from '../../context/AuthContext';
import { MY_PACKAGE_STATE, PACKAGES } from '../../graphql/subscription';
import { money } from '../../utils/money';
import { ENTITLEMENT_LABELS } from '../../utils/packages';
import { registrationUrl } from '../../utils/registrationIntent';
import '../../components/Packages/Packages.css';

const PITCH = {
  READER: 'Okuduklarını biriktirmek ve kendi okuma düzenini görmek isteyenlere.',
  AUTHOR: 'Okurunu tanımak ve kitabını yayınevine hazırlamak isteyen yazarlara.',
  HOST: 'Düzenli yazı ve okuma odaları kuranlara.',
  BUNDLE: 'Hem okuyan, hem yazan, hem ağırlayanlara.',
};
const FREE = [
  'Sınırsız okuma ve sınırsız kitap paylaşma', 'Alıntı paylaşma', 'Arkadaşlarının seninle paylaştığı altı çizili satırları görme',
  'Okuma puanı, rozetler ve sıralama', 'Okuduklarına benzer kitap önerileri', 'Yazarlara toplam okur ve bitiren sayısı',
  '“Basılmasını istiyorum” demek', 'Odalara katılmak ve ayda bir oda açmak', 'Yayınevlerinden gelen teklifleri görmek',
  'Yol haritasında oy vermek',
];
const checkoutPath = (plan, period, student, page = 'odeme') => `/paketler/${page}?paket=${plan}&donem=${period === 'YEARLY' ? 'yillik' : 'aylik'}${student ? '&fiyat=ogrenci' : ''}`;

function PackageCard({ item, period, user, trial, owned, included, preview }) {
  const yearly = period === 'YEARLY';
  const to = student => { if (preview) return checkoutPath(item.code, period, student, 'test'); const path = checkoutPath(item.code, period, student); return user ? path : registrationUrl('login', { returnTo: path }); };
  const rights = item.code === 'BUNDLE' ? ['Okur, Yazar ve Ev Sahibi paketlerindeki her şey', ...['BUNDLE_BADGE', 'EARLY_ACCESS'].map(key => ENTITLEMENT_LABELS[key])] : item.entitlements.map(key => ENTITLEMENT_LABELS[key]).filter(Boolean);
  return <article className={`package-card package-card--${item.code.toLowerCase()}${owned ? ' package-card--owned' : ''}`} aria-label={`${item.name} paketi`}>
    <h2>{item.name}</h2>
    <p className="package-card__pitch">{PITCH[item.code]}</p>
    <p className="package-card__price">{money(yearly ? item.yearlyMinor : item.monthlyMinor)} <small>/ {yearly ? 'yıl' : 'ay'}</small></p>
    <p className="package-card__note">{yearly ? `Ayda ${money(Math.round(item.yearlyMinor / 12))} eder.` : 'KDV dahil, istediğin zaman iptal et.'}</p>
    <ul className="package-checks">{rights.map(label => <li key={label}>{label}</li>)}</ul>
    <div className="package-card__actions">
      {!item.onSale && <p role="note">Yakında</p>}
      {item.onSale && owned && <Link className="btn btn-outline btn-medium" to="/profile?sekme=settings&bolum=abonelik">Paketin açık, yönet</Link>}
      {item.onSale && !owned && included && <p>Betik Yerlisi paketin bunu içeriyor.</p>}
      {item.onSale && !owned && !included && <>
        {/* The student price stands above, so that the buttons of all packages share one line. */}
        {!yearly && item.studentMonthlyMinor && <Link className="ui-text-link package-card__student" to={to(true)}>Öğrenciysen ayda {money(item.studentMonthlyMinor)}</Link>}
        <Link className="btn btn-primary btn-medium" to={to(false)}>{trial ? `${item.trialDays} gün ücretsiz dene` : 'Paketi al'}</Link>
      </>}
    </div>
  </article>;
}

export default function PackagesPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState('MONTHLY');
  const { data, loading, error } = useQuery(PACKAGES);
  const { data: mine } = useQuery(MY_PACKAGE_STATE, { skip: !user, fetchPolicy: 'network-only' });
  // Before the sale the packages may be shown with a test screen in place of the payment.
  const preview = Boolean(data?.appFeatures.packagePreview);
  const plans = (data?.plans || []).map(item => preview ? { ...item, onSale: true } : item), onSale = plans.some(item => item.onSale);
  const open = user ? (mine?.mySubscriptions || []).filter(item => item.open && ['TRIALING', 'ACTIVE'].includes(item.status)).map(item => item.plan) : [];
  return <MainLayout><div className="packages-page"><Container maxWidth="7xl">
    <PageMasthead eyebrow="Paketler" title={<>Betik ücretsiz. <em>Fazlası</em> sana kalmış.</>} description="Okumak ve yayınlamak her zaman ücretsiz. Paketler, daha fazlasını isteyenler için." />
    {loading && <p role="status">Paketler yükleniyor…</p>}
    <Feedback error={error && 'Paketler yüklenemedi. Sayfayı yenileyip yeniden dene.'} />
    {data && !onSale && <p className="ui-notice" role="status">Paketler henüz satışta değil. Bugün kullandığın her şey açık kalıyor.</p>}
    {preview && <p className="ui-notice package-preview-note" role="status"><strong>Test görünümü.</strong> Paketler henüz satışta değil. Birini seçince yalnızca test ekranı açılır; ücret alınmaz, paket açılmaz. Bugün kullandığın her şey açık kalıyor.</p>}
    {onSale && <>
      <fieldset className="package-period"><legend>Ödeme dönemi</legend>
        {[['MONTHLY', 'Aylık'], ['YEARLY', 'Yıllık']].map(([value, label]) => <label key={value}><input type="radio" name="period" value={value} checked={period === value} onChange={() => setPeriod(value)} /><span>{label}</span></label>)}
      </fieldset>
      <div className="package-grid">{plans.map(item => <PackageCard key={item.code} item={item} period={period} user={user} preview={preview} owned={open.includes(item.code)} included={item.code !== 'BUNDLE' && open.includes('BUNDLE')} trial={!mine || mine.availableTrials.includes(item.code)} />)}</div>
    </>}
    <section className="package-free" aria-labelledby="free-title"><h2 id="free-title">Herkese ücretsiz</h2><ul className="package-checks">{FREE.map(item => <li key={item}>{item}</li>)}</ul></section>
  </Container></div></MainLayout>;
}
