import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { PageMasthead } from '../../components/UI/PageMasthead';
import Feedback from '../../components/UI/Feedback';
import { PACKAGES } from '../../graphql/subscription';
import { money } from '../../utils/money';
import '../../components/Packages/Packages.css';

/** Stands in for the payment before the sale opens: asks for nothing, sends nothing and opens no package. */
export default function PackagePreview() {
  const [params] = useSearchParams();
  const yearly = params.get('donem') === 'yillik', student = params.get('fiyat') === 'ogrenci' && !yearly;
  const { data, loading, error } = useQuery(PACKAGES);
  const item = data?.appFeatures.packagePreview && data.plans.find(entry => entry.code === params.get('paket'));
  const price = item && (student ? item.studentMonthlyMinor : yearly ? item.yearlyMinor : item.monthlyMinor);

  return <MainLayout><div className="packages-page"><Container maxWidth="7xl"><div className="package-checkout">
    <PageMasthead eyebrow="Paketler" title={<>Test <em>ekranı</em></>} />
    {loading && !data && <p role="status">Paket yükleniyor…</p>}
    <Feedback error={error && !data && 'Paket yüklenemedi. Sayfayı yenileyip yeniden dene.'} />
    {data && !price && <p className="ui-notice package-preview-note" role="status">Bu paket şu anda gösterilmiyor.</p>}
    {price && <>
      <section className="package-summary" aria-label="Seçtiğin paket">
        <p className="package-summary__name">{item.name} · {student ? 'Öğrenci, aylık' : yearly ? 'Yıllık' : 'Aylık'} · {money(price)}</p>
        <p>Paketler satışa açıldığında ödeme adımı burada olacak.</p>
      </section>
      <p className="ui-notice package-preview-note" role="status">Bu bir test ekranı. Ücret alınmadı, kart bilgin istenmedi ve hesabında bir paket açılmadı.</p>
    </>}
    {!loading && <Link className="btn btn-primary btn-medium" to="/paketler">Paketlere dön</Link>}
  </div></Container></div></MainLayout>;
}
