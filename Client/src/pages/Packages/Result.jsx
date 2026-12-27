import React, { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { PageMasthead } from '../../components/UI/PageMasthead';
import { useAuth } from '../../context/AuthContext';
import { MY_PACKAGE_STATE } from '../../graphql/subscription';
import { PACKAGE_NAMES } from '../../utils/packages';
import '../../components/Packages/Packages.css';

/** Where the payment page returns to. The address only says what to expect; an open package is shown only when the server has one. */
export default function SubscriptionResult() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const result = params.get('durum'), plan = params.get('paket'), name = Object.hasOwn(PACKAGE_NAMES, plan) ? PACKAGE_NAMES[plan] : null;
  const expected = ['basarili', 'bekliyor'].includes(result);
  const { data, startPolling, stopPolling } = useQuery(MY_PACKAGE_STATE, { skip: !user || !expected, fetchPolicy: 'network-only' });
  const opened = expected && name && data?.mySubscriptions.some(item => item.plan === plan && item.open && ['TRIALING', 'ACTIVE'].includes(item.status));
  useEffect(() => {
    if (!user || !expected || opened) return undefined;
    startPolling(5000);
    const stop = setTimeout(stopPolling, 60000);
    return () => { stopPolling(); clearTimeout(stop); };
  }, [user, expected, opened, startPolling, stopPolling]);

  const view = opened ? { title: `${name} paketin açıldı`, text: 'Yenileme tarihini, iptali ve geçmişi Ayarlar › Aboneliğim bölümünde bulursun.' }
    : expected ? { title: 'Ödemen kontrol ediliyor', text: 'Sonuç birazdan burada görünür. Sayfayı kapatabilirsin; ödeme tamamlandıysa paketin kendiliğinden açılır.' }
      : result === 'inceleniyor' ? { title: 'Ödemeni inceliyoruz', text: 'Ödeme bilgisi seçtiğin paketle uyuşmadığı için paketi açmadık ve sonraki tahsilatları durdurduk. Ekibimiz kaydı inceleyecek.' }
        : { title: 'Ödeme tamamlanmadı', text: 'Paket açılmadı. Kartını kontrol edip yeniden deneyebilirsin.' };
  return <MainLayout><div className="packages-page"><Container maxWidth="7xl"><div className="package-checkout" aria-live="polite">
    <PageMasthead eyebrow="Abonelik" title={view.title} description={view.text} />
    {opened || expected ? <Link className="btn btn-primary btn-medium" to="/profile?sekme=settings&bolum=abonelik">Aboneliğimi gör</Link>
      : <Link className="btn btn-primary btn-medium" to={result === 'inceleniyor' ? '/contact' : '/paketler'}>{result === 'inceleniyor' ? 'Bize yaz' : 'Paketlere dön'}</Link>}
  </div></Container></div></MainLayout>;
}
