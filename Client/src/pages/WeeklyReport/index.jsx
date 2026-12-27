import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { MainLayout } from '../../components/Layout/MainLayout';
import EntitlementCard from '../../components/Packages/EntitlementCard';
import { saveBlob } from '../../components/BookExport/download';
import useAction from '../../components/Sessions/Host/useAction';
import { Button } from '../../components/UI/Button';
import { Container } from '../../components/UI/Container';
import Feedback from '../../components/UI/Feedback';
import { PageMasthead } from '../../components/UI/PageMasthead';
import { WEEKLY_REPORT } from '../../graphql/readerPackage';
import { errorCode, lockedBy } from '../../utils/packages';
import '../../components/ReaderPackage/ReaderPackage.css';

const count = value => value.toLocaleString('tr-TR');
/** "21-27 Aralık 2026" for the Monday that starts the week. The dates are read as plain calendar days. */
export function weekName(week) {
  const start = new Date(`${week}T12:00:00Z`), end = new Date(start.getTime() + 6 * 86400000);
  const part = (date, options) => date.toLocaleDateString('tr-TR', { timeZone: 'UTC', ...options });
  const first = part(start, start.getUTCFullYear() !== end.getUTCFullYear() ? { day: 'numeric', month: 'long', year: 'numeric' } : start.getUTCMonth() !== end.getUTCMonth() ? { day: 'numeric', month: 'long' } : { day: 'numeric' });
  return `${first} - ${part(end, { day: 'numeric', month: 'long', year: 'numeric' })}`;
}
const compared = (now, before) => before === undefined || before === null ? null : now === before ? 'önceki haftayla aynı' : `önceki haftadan ${count(Math.abs(now - before))} ${now > before ? 'fazla' : 'az'}`;

function Numbers({ report }) {
  const previous = report.previous || {};
  const facts = [['Okuma süresi', `${count(report.minutes)} dk`, compared(report.minutes, previous.minutes)], ['Okunan bölüm', count(report.chapters), compared(report.chapters, previous.chapters)],
    ['Okuduğun gün', count(report.activeDays), compared(report.activeDays, previous.activeDays)], ['Kesintisiz seri', `${count(report.streak)} gün`], ['Kitap', count(report.books)], ['Kazandığın puan', count(report.points), compared(report.points, previous.points)]];
  return <dl className="recap-facts recap-facts--lead">{facts.map(([label, value, note]) => <div key={label}><dt>{label}</dt><dd>{value}{note && <small>{note}</small>}</dd></div>)}</dl>;
}

export function Recap({ report }) {
  const most = Math.max(1, ...report.genres.map(genre => genre.minutes));
  return <>
    {report.genres.length > 0 && <section className="reader-section"><h2>Türlere göre süre</h2><ul className="recap-genres">{report.genres.map(genre => <li key={genre.name}><span>{genre.name}</span>
      <span className="recap-genres__bar" aria-hidden="true"><i style={{ width: `${Math.round(genre.minutes / most * 100)}%` }} /></span><span>{count(genre.minutes)} dk</span></li>)}</ul></section>}
    {report.topBooks.length > 0 && <section className="reader-section"><h2>En çok okuduğun kitaplar</h2><ol className="recap-list">{report.topBooks.map(book => <li key={book.bookId || book.title}>
      {book.bookId ? <Link to={`/book-detail/${book.bookId}`}>{book.title}</Link> : book.title}<span>{count(book.minutes)} dk</span></li>)}</ol></section>}
  </>;
}

/** One week of the reader's own reading. /karne opens the latest finished week. */
export default function WeeklyReportPage() {
  const { week } = useParams(), navigate = useNavigate();
  const { data, error } = useQuery(WEEKLY_REPORT, { variables: { week: week || null }, fetchPolicy: 'cache-and-network' });
  const { run, busy, failure } = useAction();
  const report = data?.weeklyReport, lock = lockedBy(error), weeks = data?.weeklyReportWeeks || [];
  const picture = () => run(async () => {
    const response = await fetch(report.imageUrl);
    if (!response.ok) throw new Error('Görsel hazırlanamadı. Lütfen tekrar dene.');
    saveBlob(await response.blob(), `betik-karne-${report.week}.png`);
  });
  return <MainLayout><Container maxWidth="4xl"><div className="reader-page">
    <PageMasthead eyebrow="Haftalık okuma karnesi" title={report ? weekName(report.week) : 'Karnen'} description="Bu sayfayı yalnız sen görürsün. Paylaşım görselinde yalnız sayılar ve türler vardır." />
    {lock ? <EntitlementCard entitlement={lock.entitlement} plans={lock.plans} /> : <Feedback error={error ? errorCode(error) ? error : 'Karne yüklenemedi. Lütfen sayfayı yenile.' : failure} />}
    {!report && !error && <p role="status">Karnen hazırlanıyor…</p>}
    {report && <>
      {weeks.length > 1 && <div className="reader-fields"><label htmlFor="report-week">Hafta<select id="report-week" value={report.week} onChange={event => navigate(`/karne/${event.target.value}`)}>
        {[...new Set([report.week, ...weeks])].sort().reverse().map(item => <option key={item} value={item}>{weekName(item)}</option>)}</select></label></div>}
      {report.hasActivity ? <Numbers report={report} /> : <p>Bu hafta okuma kaydın yok. Birkaç sayfa bile yeni haftanın karnesini başlatır. <Link to="/feed">Kitaplara bak</Link></p>}
      {report.hasActivity && <div className="reader-actions"><Button variant="outline" isLoading={busy} onClick={picture}>Görseli indir</Button></div>}
      <Recap report={report} />
      {report.topLine && <section className="reader-section"><h2>Haftanın satırı</h2><blockquote className="recap-line">{report.topLine.text}</blockquote>
        <p className="reader-note">{report.topLine.bookTitle}{report.topLine.people > 0 && ` · ${report.topLine.people} kişiyle paylaştın`}</p></section>}
      {report.badges.length > 0 && <section className="reader-section"><h2>Bu hafta kazandığın rozetler</h2><ul className="recap-badges">{report.badges.map(badge => <li key={badge.name}><span aria-hidden="true">{badge.icon}</span> {badge.name}</li>)}</ul></section>}
      {report.near.length > 0 && <section className="reader-section"><h2>Yaklaştığın rozetler</h2><ul className="recap-badges">{report.near.map(badge => <li key={badge.name}><span aria-hidden="true">{badge.icon}</span> {badge.name}: {count(badge.remaining)} {badge.unit} kaldı</li>)}</ul></section>}
      <p className="reader-note">Karneyi e-postayla almak istemiyorsan <Link to="/profile?sekme=settings&bolum=bildirimler">bildirim ayarlarından</Link> kapatabilirsin.</p>
    </>}
  </div></Container></MainLayout>;
}
