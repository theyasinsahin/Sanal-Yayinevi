import React from 'react';
import { Link } from 'react-router-dom';
import './ManuscriptReview.css';

export const RUBRIC = [['PLOT', 'Kurgu'], ['CHARACTER', 'Karakter'], ['LANGUAGE', 'Dil'], ['ORIGINALITY', 'Özgünlük'], ['MARKET', 'Pazar uygunluğu']];
const ISSUES = { CHARACTER: 'Karakter', TIMELINE: 'Zaman çizelgesi', PLOT: 'Olay örgüsü', STYLE: 'Üslup' };
const number = (value, digits = 0) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: digits }).format(value);
const ease = value => (value >= 90 ? 'çok kolay' : value >= 70 ? 'kolay' : value >= 50 ? 'orta güçlükte' : value >= 30 ? 'güç' : 'çok güç');

/** The two shapes a report arrives in: records for the author and administrators, plain names for publishers. */
const namesOf = report => ({
  genres: report.genres || report.genreSuggestions.map(genre => genre.name), audience: report.genres ? report.audience : report.audienceSuggestion?.name,
  warnings: report.contentWarnings || report.contentWarningSuggestions.map(term => term.name),
});

export function Metrics({ metrics }) {
  return <dl className="manuscript-metrics">{[['Sözcük', number(metrics.words)], ['Bölüm', number(metrics.chapters)], ['Tahmini sayfa', number(metrics.estimatedPages)], ['Ortalama cümle', `${number(metrics.averageSentenceWords, 1)} sözcük`],
    ['Okunabilirlik', `${metrics.readability}/100, ${ease(metrics.readability)}`], ['Diyalog oranı', `%${number(metrics.dialogueRatio * 100)}`], ['Sözcük çeşitliliği', `%${number(metrics.lexicalDiversity * 100)}`]]
    .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

const List = ({ title, items }) => (items.length ? <div><h4>{title}</h4><ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul></div> : null);

export default function ManuscriptReport({ report, metrics }) {
  const { genres, audience, warnings } = namesOf(report);
  return <div className="manuscript-report">
    <p className="ui-notice">Bu bir ön değerlendirmedir, yayın kararı değildir. Yapay zekâ hazırladı ve yanılabilir; kararı editör verir.</p>
    <h4>Özet</h4><p>{report.summary}</p>
    <h4>Puanlar</h4>
    <table className="manuscript-rubric"><thead><tr><th scope="col">Başlık</th><th scope="col">Puan</th><th scope="col">Gerekçe</th></tr></thead>
      <tbody>{RUBRIC.map(([key, label]) => { const item = report.rubric.find(entry => entry.key === key); return item && <tr key={key}><th scope="row">{label}</th><td>{item.score}/5<span className="manuscript-score" aria-hidden="true">{[1, 2, 3, 4, 5].map(step => <i key={step} data-on={step <= item.score || undefined} />)}</span></td><td>{item.reason}</td></tr>; })}</tbody></table>
    <div className="manuscript-columns"><List title="Güçlü yönler" items={report.strengths} /><List title="Geliştirilecek yönler" items={report.risks} /></div>
    <h4>Tutarsızlıklar</h4>
    {report.consistencyIssues.length ? <ul>{report.consistencyIssues.map((issue, index) => <li key={index}><strong>{ISSUES[issue.type]}</strong>{issue.chapterRefs.length > 0 && ` (bölüm ${issue.chapterRefs.join(', ')})`}: {issue.note}</li>)}</ul> : <p>Belirgin bir tutarsızlık bulunmadı.</p>}
    <h4>Sınıflandırma önerileri</h4>
    <p>Tür: {genres.join(', ') || 'öneri yok'}. Okur kitlesi: {audience || 'öneri yok'}. İçerik uyarısı: {warnings.join(', ') || 'öneri yok'}.</p>
    <h4>Metin ölçüleri</h4><Metrics metrics={metrics} />
    {report.comparableTitles.length > 0 && <><h4>Benzer basılı kitaplar</h4><ul>{report.comparableTitles.map(item => <li key={item.bookId}><Link to={`/book-detail/${item.bookId}`}>{item.title}</Link>{item.author && `, ${item.author}`} <small>({item.reason})</small></li>)}</ul></>}
  </div>;
}
