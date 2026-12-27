import React from 'react';
import { Page } from './index';

// TODO(HUKUK): this checklist is a draft for a lawyer to review. It only names subjects; it is not legal advice.
export const CHECKLIST_VERSION = 'taslak-2026-12-27';
const ITEMS = [
  ['Yazılı sözleşme', 'Mali haklarla ilgili sözleşmeler yazılı olmalı ve devredilen haklar tek tek gösterilmelidir (5846 sayılı Kanun, madde 52). Sözlü anlaşmayla ya da yalnızca mesajlaşmayla yetinme.'],
  ['Telif oranı', 'Oran neyin üzerinden hesaplanıyor: kapak fiyatı mı, net satış mı? Ne zaman ve hangi raporla ödeniyor?'],
  ['Süre', 'Sözleşme kaç yıl geçerli? Kendiliğinden uzuyor mu, uzamaması için ne zaman haber vermelisin?'],
  ['Baskı adedi', 'İlk baskı kaç adet? Yeni baskılar için senden ayrıca onay alınıyor mu? Masrafa katılıyorsan toplam tutar ve teslim tarihi yazılı mı?'],
  ['E-kitap hakkı', 'E-kitap, sesli kitap, çeviri ve uyarlama hakları da isteniyor mu? Her biri ayrı ayrı yazılmış mı? Betik’teki dijital yayının sürebilecek mi?'],
  ['Hakların geri dönüşü', 'Kitap basılmazsa, baskısı tükenirse ya da ödeme yapılmazsa haklar sana nasıl ve ne kadar sürede dönüyor?'],
];

/** What an author should look at before signing with a publisher. */
export default function BeforeSigningPage() {
  return <Page document title="İmzadan önce" description="Bir yayıneviyle sözleşme imzalamadan önce bakman gereken konular.">
    <p className="stamp community-draft-stamp" aria-hidden="true">Taslak · Hukuki inceleme bekliyor</p>
    <p className="ui-notice ui-notice--warning">Bu liste taslaktır ve hukuki tavsiye değildir (sürüm: {CHECKLIST_VERSION}). İmzadan önce sözleşmeyi bir avukata göster.</p>
    <div className="community-checklist">{ITEMS.map(([title, body]) => <section key={title}><h2>{title}</h2><p>{body}</p></section>)}</div>
    <section><h2>Betik’in yeri</h2><p>Betik yazarla yayınevini buluşturur, sözleşmenin tarafı değildir. Betik’te bir teklifi kabul etmek yalnızca görüşme açar, hiçbir hakkını devretmez.</p></section>
  </Page>;
}
