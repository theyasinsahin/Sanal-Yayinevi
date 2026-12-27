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
import { YEAR_IN_REVIEW } from '../../graphql/readerPackage';
import { errorCode, lockedBy } from '../../utils/packages';
import { Recap } from '../WeeklyReport';
import '../../components/ReaderPackage/ReaderPackage.css';

const count = value => value.toLocaleString('tr-TR');
const Facts = ({ rows, lead }) => <dl className={`recap-facts${lead ? ' recap-facts--lead' : ''}`}>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
const Source = ({ line, children }) => <p className="reader-note">{line.bookId ? <Link to={`/book-detail/${line.bookId}`}>{line.bookTitle}</Link> : line.bookTitle}{children}</p>;

function AuthorYear({ author }) {
  return <section className="reader-section"><h2>Yazarlık yılın</h2>
    {author.readers === null ? <p>Bu yıl {count(author.chapters)} bölüm yayımladın. Okur sayısı, okurların kim olduğu anlaşılmasın diye 5 okurdan sonra görünür.</p>
      : <Facts rows={[['Kitaplarını okuyan', `${count(author.readers)} kişi`], ['Bitirilen okuma', count(author.finished)], ['Yayımladığın bölüm', count(author.chapters)]]} />}
  </section>;
}

/** The reader's own year, free for everybody. /yilin opens the newest one. */
export default function YearInReviewPage() {
  const params = useParams(), navigate = useNavigate(), year = /^\d{4}$/u.test(params.year || '') ? Number(params.year) : null;
  const { data, error } = useQuery(YEAR_IN_REVIEW, { variables: { year }, fetchPolicy: 'cache-and-network' });
  const { run, busy, failure } = useAction();
  const review = data?.yearInReview, lock = lockedBy(error), years = data?.yearInReviewYears || [];
  const picture = (url, name) => run(async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Görsel hazırlanamadı. Lütfen tekrar dene.');
    saveBlob(await response.blob(), `betik-${review.year}-${name}.png`);
  });
  return <MainLayout><Container maxWidth="4xl"><div className="reader-page">
    <PageMasthead eyebrow="Yılın özeti" title={review ? `${review.year} okuma yılın` : 'Okuma yılın'} description="Bu sayfayı yalnız sen görürsün. Paylaşım görsellerinde yalnız sayılar ve türler vardır." />
    {lock ? <EntitlementCard entitlement={lock.entitlement} plans={lock.plans}><p>Yılın özeti yakında herkese ücretsiz açılacak.</p></EntitlementCard>
      : <Feedback error={error ? errorCode(error) ? error : 'Özet yüklenemedi. Lütfen sayfayı yenile.' : failure} />}
    {!review && !error && <p role="status">Yılın hazırlanıyor…</p>}
    {review && <>
      {years.length > 1 && <div className="reader-fields"><label htmlFor="review-year">Yıl<select id="review-year" value={review.year} onChange={event => navigate(`/yilin/${event.target.value}`)}>
        {[...new Set([review.year, ...years])].sort().reverse().map(item => <option key={item} value={item}>{item}</option>)}</select></label></div>}
      {!review.final && <p className="reader-note">25 Aralık’a kadar olan günler sayıldı. Yılın son günleri ocak ayında eklenecek.</p>}
      {review.hasActivity ? <Facts lead rows={[['Okuma süresi', `${count(review.minutes)} dk`], ['Kitap', count(review.books)], ['Bitirdiğin kitap', count(review.finishedBooks)], ['Okunan bölüm', count(review.chapters)], ['Okuduğun gün', count(review.activeDays)],
        ['En uzun seri', `${count(review.longestStreak)} gün`], ['Kazandığın puan', count(review.points)]]} /> : <p>Bu yıl için bir kayıt yok. Yeni yılın özeti ilk sayfayla başlar. <Link to="/feed">Kitaplara bak</Link></p>}
      {review.hasActivity && <div className="reader-actions"><Button variant="outline" isLoading={busy} onClick={() => picture(review.imageUrl, 'okuma-yilim')}>Okur kartını indir</Button>
        {review.authorImageUrl && <Button variant="outline" isLoading={busy} onClick={() => picture(review.authorImageUrl, 'yazarlik-yilim')}>Yazar kartını indir</Button>}</div>}
      <Recap report={review} />
      {review.topLine && <section className="reader-section"><h2>Yılın satırı</h2><blockquote className="recap-line">{review.topLine.text}</blockquote>
        <Source line={review.topLine}>{review.topLine.people > 0 && ` · ${review.topLine.people} kişiyle paylaştın`}</Source></section>}
      {review.quotes.length > 0 && <section className="reader-section"><h2>Öne çıkan alıntıların</h2>{review.quotes.map(quote => <div key={quote.text}><blockquote className="recap-line">{quote.text}</blockquote>
        <Source line={quote}>{quote.likes > 0 && ` · ${count(quote.likes)} beğeni`}</Source></div>)}</section>}
      {review.badges.length > 0 && <section className="reader-section"><h2>Bu yıl kazandığın rozetler</h2><ul className="recap-badges">{review.badges.map(badge => <li key={badge.name}><span aria-hidden="true">{badge.icon}</span> {badge.name}</li>)}</ul></section>}
      {review.author && <AuthorYear author={review.author} />}
    </>}
  </div></Container></MainLayout>;
}
