import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { PageMasthead } from '../../components/UI/PageMasthead';
import { Button } from '../../components/UI/Button';
import { Input } from '../../components/UI/Input';
import { Select } from '../../components/UI/Select';
import { Textarea } from '../../components/UI/Textarea';
import Feedback from '../../components/UI/Feedback';
import BirthDateField from '../../components/Packages/BirthDateField';
import StudentVerification from '../../components/Packages/StudentVerification';
import { CHECKOUT_DETAILS, RESUME_SUBSCRIPTION, START_SUBSCRIPTION } from '../../graphql/subscription';
import { UPDATE_BIRTH_DATE } from '../../graphql/mutations/user';
import { leaveTo } from '../../utils/leaveTo';
import { money } from '../../utils/money';
import { errorCode } from '../../utils/packages';
import '../../components/Packages/Packages.css';

const EMPTY_INVOICE = { type: 'INDIVIDUAL', name: '', address: '', taxId: '' };
const INVOICE_TYPES = [{ value: 'INDIVIDUAL', label: 'Bireysel' }, { value: 'COMPANY', label: 'Şirket' }];

function Consent({ document, checked, onChange }) {
  return <div className="package-consent">
    <label><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} required />{document.title} metnini okudum, onaylıyorum.</label>
    <details><summary>Metni oku</summary><p>{document.body}</p></details>
  </div>;
}

/** Everything Betik has to know before the card, which is entered on the payment provider's page. */
export default function PackageCheckout() {
  const [params] = useSearchParams();
  const plan = params.get('paket'), yearly = params.get('donem') === 'yillik', student = params.get('fiyat') === 'ogrenci' && !yearly, resumed = params.get('yenile');
  const { data, loading, error: loadError, refetch } = useQuery(CHECKOUT_DETAILS, { fetchPolicy: 'network-only' });
  const [invoice, setInvoice] = useState(EMPTY_INVOICE);
  const [accepted, setAccepted] = useState({});
  const [birthDate, setBirthDate] = useState('');
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [start, { loading: starting }] = useMutation(START_SUBSCRIPTION);
  const [resume, { loading: resuming }] = useMutation(RESUME_SUBSCRIPTION);
  const [saveBirthDate, { loading: saving }] = useMutation(UPDATE_BIRTH_DATE);
  const item = data?.plans.find(entry => entry.code === plan);
  const price = item && (student ? item.studentMonthlyMinor : yearly ? item.yearlyMinor : item.monthlyMinor);
  const company = invoice.type === 'COMPANY', trial = data?.availableTrials.includes(plan);
  const unverified = student && data && !data.myStudentStatus.verified;
  const change = event => setInvoice(values => ({ ...values, [event.target.name]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (data.purchaseDocuments.some(document => !accepted[document.type])) { setError('Devam etmek için iki onay kutusunu da işaretle.'); return; }
    try {
      if (data.me.birthDateNeeded) await saveBirthDate({ variables: { birthDate } });
      const common = { consents: data.purchaseDocuments.map(({ type, version }) => ({ type, version })), invoice: { type: invoice.type, name: invoice.name.trim(), address: invoice.address.trim(), taxId: company ? invoice.taxId.trim() : null } };
      const result = resumed ? (await resume({ variables: { id: resumed, ...common } })).data.resumeSubscription
        : (await start({ variables: { plan, period: yearly ? 'YEARLY' : 'MONTHLY', variant: student ? 'STUDENT' : 'STANDARD', ...common } })).data.startSubscription;
      setLeaving(true);
      leaveTo(result.url);
    } catch (failure) {
      setError(failure.message);
      // The texts changed while the page was open: show and ask for the new ones.
      if (errorCode(failure) === 'CONSENT_OUTDATED') { setAccepted({}); refetch().catch(() => {}); }
    }
  }

  return <MainLayout><div className="packages-page"><Container maxWidth="7xl"><div className="package-checkout">
    <PageMasthead eyebrow="Ödeme" title={resumed ? 'Aboneliğini yeniden başlat' : <>Paketini <em>başlat</em></>} />
    {loading && !data && <p role="status">Ödeme bilgileri yükleniyor…</p>}
    <Feedback error={loadError && !data && 'Ödeme bilgileri yüklenemedi. Sayfayı yenileyip yeniden dene.'} />
    {data && !(item?.onSale && price) && <><p className="ui-notice" role="status">Bu paket şu anda satışta değil.</p><Link className="ui-text-link" to="/paketler">Paketlere dön</Link></>}
    {item?.onSale && price && <form onSubmit={submit}>
      <section className="package-summary" aria-label="Seçtiğin paket">
        <p className="package-summary__name">{item.name} · {student ? 'Öğrenci, aylık' : yearly ? 'Yıllık' : 'Aylık'} · {money(price)}</p>
        <p>{trial ? `İlk ${item.trialDays} gün ücretsiz. Deneme bitince ${money(price)} çekilir, ondan önce iptal edersen ücret ödemezsin.` : `${money(price)} bugün çekilir.`} İptal edene kadar her {yearly ? 'yıl' : 'ay'} yenilenir. Fiyata KDV dahil.</p>
        {student && <p>Öğrenci doğrulaması bir yıl geçerlidir. Bitmeden bir ay önce haber veririz; yeniden doğrulamazsan paketin {money(item.monthlyMinor)} normal fiyatla sürer.</p>}
        <Link className="ui-text-link" to="/paketler">Paketi değiştir</Link>
      </section>
      {unverified && <StudentVerification onVerified={refetch} />}
      {data.me.birthDateNeeded && <fieldset className="package-fieldset"><legend>Doğum tarihi</legend><BirthDateField value={birthDate} onChange={event => setBirthDate(event.target.value)} hint="Paket almak için 18 yaşını doldurmuş olmalısın. Tarihi yalnızca sen görürsün." /></fieldset>}
      <fieldset className="package-fieldset"><legend>Fatura bilgileri</legend>
        <Select label="Fatura türü" name="type" value={invoice.type} onChange={change} options={INVOICE_TYPES} />
        <Input label={company ? 'Şirket unvanı' : 'Ad soyad'} name="name" value={invoice.name} onChange={change} autoComplete={company ? 'organization' : 'name'} minLength={2} maxLength={160} required />
        {company && <Input label="Vergi numarası" name="taxId" value={invoice.taxId} onChange={change} inputMode="numeric" pattern="[0-9]{10,11}" maxLength={11} required />}
        <Textarea label="Adres" name="address" value={invoice.address} onChange={change} autoComplete="street-address" minLength={10} maxLength={500} rows={3} required />
      </fieldset>
      <fieldset className="package-fieldset"><legend>Onaylar</legend>
        {data.purchaseDocuments.map(document => <Consent key={document.type} document={document} checked={Boolean(accepted[document.type])} onChange={value => setAccepted(values => ({ ...values, [document.type]: value }))} />)}
      </fieldset>
      <Feedback error={error} />
      <Button type="submit" size="large" disabled={unverified || leaving} isLoading={starting || resuming || saving}>Güvenli ödemeye geç</Button>
      <p className="package-hint">Kart bilgini iyzico’nun sayfasında girersin. Betik kart bilgini görmez ve saklamaz.</p>
    </form>}
  </div></Container></div></MainLayout>;
}
