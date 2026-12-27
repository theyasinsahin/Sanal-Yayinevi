import React from 'react';
import { money } from '../../utils/money';
import { DEAL_NAMES, NOT_BINDING, day, percent } from '../../utils/publishing';

const GOOD = ['REPLIED', 'CONTACT_SHARED', 'ACCEPTED_FOR_TALKS', 'PAID'];
export const Status = ({ names, value }) => <span className={`publishing-status${GOOD.includes(value) ? ' publishing-status--good' : ''}`}>{names[value] || value}</span>;

/** A price from the publisher's own table. Always says that it binds nobody and how old the table is. */
export function Estimate({ estimate }) {
  return <div className="publishing-estimate" role="status">
    <p className="publishing-estimate__total">{money(estimate.totalMinor)}</p>
    <p><strong>{NOT_BINDING}.</strong> Adet başı {money(estimate.unitMinor)}, KDV dahil. Fiyat tablosu {day(estimate.priceTableDate)} tarihli, {day(estimate.validUntil)} gününe kadar geçerli.</p>
    {estimate.deals.length > 0 && <div className="publishing-scroll" role="region" aria-label="Anlaşma türüne göre senin payın" tabIndex={0}><table className="publishing-table">
      <thead><tr><th scope="col">Anlaşma</th><th scope="col">Telif oranı</th><th scope="col" className="is-number">Yazarın payı</th></tr></thead>
      <tbody>{estimate.deals.map(({ template, authorCostMinor }) => <tr key={template.id}><td>{template.title}<br /><small>{template.typeLabel}</small></td><td>{percent(template.royaltyPercent)}</td>
        <td className="is-number">{authorCostMinor ? money(authorCostMinor) : 'Masraf ödenmez'}</td></tr>)}</tbody>
    </table></div>}
  </div>;
}

/** What the publisher gets about a book. Only totals: nothing about a single reader. */
export function Dossier({ dossier }) {
  return <section aria-label="Yazar dosyası">
    <h4>{dossier.title}</h4>
    <p>{dossier.authorName}{dossier.genres.length > 0 && ` · ${dossier.genres.join(', ')}`}</p>
    <p className="publishing-sample">{dossier.summary}</p>
    <dl className="publishing-facts">
      <div><dt>Kelime</dt><dd>{dossier.wordCount.toLocaleString('tr-TR')}</dd></div><div><dt>Bölüm</dt><dd>{dossier.chapterCount}</dd></div>
      <div><dt>Okur</dt><dd>{dossier.readerCount.toLocaleString('tr-TR')}</dd></div>
      <div><dt>Bitirme oranı</dt><dd>{dossier.completionRate == null ? 'Yeterli okur yok' : percent(dossier.completionRate)}</dd></div>
      <div><dt>Basılmasını istiyorum diyen</dt><dd>{dossier.interestCount.toLocaleString('tr-TR')}</dd></div>
    </dl>
    <p className="publishing-note">Sayılar {day(dossier.takenAt)} gününe aittir. “Basılmasını istiyorum” ilgi göstergesidir, satış değildir.</p>
    {dossier.sampleChapters.map((chapter, index) => <details key={index}><summary>{chapter.title}</summary><div className="publishing-sample">{chapter.text}</div></details>)}
  </section>;
}

export function Terms({ offer }) {
  const { terms } = offer;
  return <>
    <dl className="publishing-facts">
      <div><dt>Anlaşma türü</dt><dd>{DEAL_NAMES[offer.dealType]}</dd></div><div><dt>Telif oranı</dt><dd>{percent(terms.royaltyPercent)}</dd></div>
      <div><dt>Avans</dt><dd>{terms.advance ? 'Var' : 'Yok'}</dd></div><div><dt>Tahmini baskı adedi</dt><dd>{terms.printRun.toLocaleString('tr-TR')}</dd></div>
      <div><dt>Hak süresi</dt><dd>{terms.rightsYears} yıl</dd></div><div><dt>E-kitap hakkı</dt><dd>{terms.ebookRights ? 'İsteniyor' : 'İstenmiyor'}</dd></div>
      <div><dt>Geçerlilik</dt><dd>{day(offer.validUntil)}</dd></div>
    </dl>
    {terms.notes && <p className="publishing-sample">{terms.notes}</p>}
  </>;
}
