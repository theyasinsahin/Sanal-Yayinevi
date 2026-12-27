import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { BOOK_READER_INSIGHTS } from '../../graphql/readerInsights';
import EntitlementCard from '../Packages/EntitlementCard';
import { lockedBy } from '../../utils/packages';
import { Button } from '../UI/Button';
import './ReaderInsights.css';

const number = value => new Intl.NumberFormat('tr-TR').format(value);
const percent = value => `%${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(value * 100)}`;
const duration = seconds => (seconds < 60 ? `${seconds} sn` : seconds < 3600 ? `${Math.round(seconds / 60)} dk` : `${Math.floor(seconds / 3600)} sa ${Math.round(seconds % 3600 / 60)} dk`);
const date = value => new Date(value).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const titleOf = chapter => chapter.title || `Adsız bölüm ${chapter.order}`;

/** Readers per chapter as bars. The table holds the same numbers in words, so nothing depends on seeing the bars. */
function Funnel({ chapters, minReaders }) {
  const most = Math.max(1, ...chapters.map(chapter => chapter.readers || 0));
  return <div className="insights-table-scroll" role="region" aria-label="Bölüm hunisi tablosu" tabIndex={0}><table className="insights-table">
    <thead><tr><th scope="col">Bölüm</th><th scope="col">Okuyan</th><th scope="col">Kayıp</th><th scope="col">İşaretlenen</th><th scope="col">Ortanca süre</th><th scope="col">Ortalama süre</th></tr></thead>
    <tbody>{chapters.map(chapter => <tr key={chapter.chapterId}>
      <th scope="row"><span className="insights-order">{chapter.order}</span> {titleOf(chapter)}</th>
      {chapter.enoughData ? <>
        <td className="insights-bar-cell" title={`${titleOf(chapter)}: ${number(chapter.readers)} okur`}>
          <span className="insights-value">{number(chapter.readers)}</span>
          <span className="insights-track" aria-hidden="true"><span className="insights-bar" style={{ width: `${chapter.readers / most * 100}%` }} /></span>
          {chapter.estimatedReaders && <small>+{number(chapter.estimatedReaders)} tahmini</small>}
        </td>
        <td>{chapter.lossRate == null ? '–' : percent(chapter.lossRate)}</td>
        <td>{chapter.completedReaders == null ? '–' : number(chapter.completedReaders)}</td>
        <td>{duration(chapter.medianSeconds)}{chapter.skimmed && <small className="insights-skimmed">Hızlı geçilmiş</small>}</td>
        <td>{duration(chapter.averageSeconds)}</td>
      </> : <td colSpan={5} className="insights-missing">Yeterli veri yok ({minReaders} okurdan az){chapter.estimatedReaders && `; eski kayıtlardan tahmini ${number(chapter.estimatedReaders)} okur`}</td>}
    </tr>)}</tbody>
  </table></div>;
}

function Heat({ activity }) {
  const most = Math.max(1, ...activity.paragraphs.map(item => item.comments + item.quotes));
  const busiest = [...activity.paragraphs].sort((a, b) => b.comments + b.quotes - a.comments - a.quotes || a.paragraphIndex - b.paragraphIndex).slice(0, 5);
  const byIndex = new Map(activity.paragraphs.map(item => [item.paragraphIndex, item]));
  const label = item => `${item.paragraphIndex + 1}. paragraf: ${item.comments} yorum, ${item.quotes} alıntı`;
  if (!activity.commentCount && !activity.quoteCount) return <p className="insights-missing">Bu bölümde herkese açık yorum veya alıntı yok.</p>;
  return <>
    <p>{number(activity.commentCount)} yorum, {number(activity.quoteCount)} alıntı.{activity.unplacedCount > 0 && ` ${number(activity.unplacedCount)} tanesinin yeri bulunamadı; metin sonradan değişmiş olabilir.`}</p>
    {activity.paragraphs.length > 0 && <>
      <div className="insights-heat" aria-hidden="true">{Array.from({ length: activity.paragraphCount }, (_, index) => {
        const item = byIndex.get(index);
        return <span key={index} className="insights-heat__cell" title={item ? label(item) : `${index + 1}. paragraf: yorum ve alıntı yok`}
          style={item && { '--heat': `${Math.round(25 + (item.comments + item.quotes) / most * 75)}%` }} data-active={item ? '' : undefined} />;
      })}</div>
      <p className="insights-heat-legend" aria-hidden="true"><span>Bölümün başı</span><span>Koyu renk, daha çok yorum ve alıntı demek</span><span>Sonu</span></p>
      <h5>En çok ilgi gören paragraflar</h5>
      <ol className="insights-busiest">{busiest.map(item => <li key={item.paragraphIndex}><strong>{label(item)}</strong>{item.excerpt && <span>“{item.excerpt}{item.excerpt.length >= 90 && '…'}”</span>}</li>)}</ol>
    </>}
  </>;
}

const List = ({ title, items }) => (items.length ? <div><h5>{title}</h5><ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul></div> : null);

function Summary({ summary }) {
  const { positive, mixed, negative } = summary.sentiment;
  return <div className="insights-summary">
    <p className="insights-note">Yapay zekâ özeti, yanılabilir. {number(summary.commentCount)} yorumdan {summary.readCount < summary.commentCount ? `${number(summary.readCount)} tanesi okunarak` : 'tamamı okunarak'} {date(summary.generatedAt)} tarihinde hazırlandı.</p>
    <p>Olumlu {percent(positive)}, karışık {percent(mixed)}, olumsuz {percent(negative)}</p>
    <div className="insights-summary__lists">
      <List title="Konuşulan konular" items={summary.themes} />
      <List title="Beğenilenler" items={summary.praise} />
      <List title="Eleştiriler" items={summary.criticism} />
      <List title="Anlaşılmayan yerler" items={summary.confusionPoints.map(({ paragraphIndex, note }) => (paragraphIndex == null ? note : `${paragraphIndex + 1}. paragraf: ${note}`))} />
    </div>
    {summary.representativeQuotes.length > 0 && <div><h5>Yorumlardan</h5>{summary.representativeQuotes.map((quote, index) => <blockquote key={index}>{quote}</blockquote>)}</div>}
  </div>;
}

/** What the author learns about their readers: totals only, never one reader. */
export default function ReaderInsights({ bookId }) {
  const { data, loading, error, refetch } = useQuery(BOOK_READER_INSIGHTS, { variables: { bookId }, fetchPolicy: 'cache-and-network' });
  const [chosen, setChosen] = useState('');
  const insights = data?.bookReaderInsights;
  const locked = lockedBy(error);
  if (locked) return <section className="insights" aria-label="Okur Analizi"><EntitlementCard {...locked} title="Okur Analizi"><p>Hangi bölümde kaç okurun kaldığını, okuma sürelerini ve ilgi gören paragrafları gösterir. Toplam okur ve bitiren sayısı kitap sayfanda her zaman ücretsiz.</p></EntitlementCard></section>;
  if (!insights) return <section className="insights" aria-label="Okur Analizi">{error ? <div className="ui-notice" role="alert"><p>{error.message}</p><Button type="button" variant="outline" size="small" onClick={() => refetch().catch(() => {})}>Yeniden dene</Button></div> : loading && <p role="status">Okur analizi yükleniyor…</p>}</section>;

  const { chapters, minReaders, readers, summary, summariesEnabled } = insights;
  const open = chapters.filter(chapter => chapter.enoughData), chapter = open.find(item => item.chapterId === chosen) || open[0];
  return <section className="insights" aria-label="Okur Analizi">
    <header>
      <h2>Okur Analizi</h2>
      <p>{readers == null ? `Kitabın ölçülen okuru henüz ${minReaders} kişiden az.` : `Kitabını okuma süresi ölçülen ${number(readers)} okur açtı.`} Son güncelleme: {date(insights.generatedAt)}</p>
      <p className="insights-note">Yalnızca toplamlar gösterilir; kimin okuduğu görünmez. {minReaders} okurdan az olan bölümlerin sayıları gizlidir. Kendi okumaların sayılmaz.</p>
    </header>
    <section aria-labelledby="insights-funnel"><h3 id="insights-funnel">Bölüm hunisi</h3>
      {chapters.length ? <Funnel chapters={chapters} minReaders={minReaders} /> : <p className="insights-missing">Okurlara açık bölüm yok.</p>}
      <p className="insights-note">Okuyan: o bölümde okuma süresi ölçülen kişi. Kayıp: bir önceki bölümü okuyup buna gelmeyenlerin payı. İşaretlenen: bölümü bitirdi diye işaretlenen kişi; sonraki bölümü açmak da işaretler.</p>
    </section>
    {chapter && <section aria-labelledby="insights-chapter"><h3 id="insights-chapter">Bölüm ayrıntısı</h3>
      <label className="insights-picker">Bölüm <select value={chapter.chapterId} onChange={event => setChosen(event.target.value)}>{open.map(item => <option key={item.chapterId} value={item.chapterId}>{item.order}. {titleOf(item)}</option>)}</select></label>
      <h4>Paragraflara ilgi</h4><Heat activity={chapter.activity} />
      {(chapter.summary || summariesEnabled) && <><h4>Yorumların özeti</h4>{chapter.summary ? <Summary summary={chapter.summary} /> : <p className="insights-missing">Özet için bölümde en az birkaç yeni yorum birikmesi gerekiyor.</p>}</>}
    </section>}
    {summary && <section aria-labelledby="insights-book"><h3 id="insights-book">Kitap sayfasındaki yorumların özeti</h3><Summary summary={summary} /></section>}
  </section>;
}
