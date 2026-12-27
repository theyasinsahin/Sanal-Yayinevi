import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { BOOK_EXPORTS, REQUEST_BOOK_EXPORT } from '../../graphql/bookExport';
import useEntitlement from '../../hooks/useEntitlement';
import { lockedBy } from '../../utils/packages';
import EntitlementCard from '../Packages/EntitlementCard';
import { Button } from '../UI/Button';
import { downloadExport } from './download';
import './BookExport.css';

const FORMATS = [['PDF', 'Baskıya hazır PDF', '13,5 × 21 cm sayfa, karşılıklı kenar boşlukları, içindekiler ve sayfa numaraları. Matbaaya bu dosyayı verirsin.'],
  ['EPUB', 'E-kitap (EPUB)', 'E-kitap okuyucular ve e-kitap mağazaları için. Yazı boyunu okur ayarlar.']];
const FAILURES = { CHANGED: 'Metin hazırlık sırasında değişti. Yeniden iste.', TOO_LARGE: 'Dosya çok büyük oldu. Bölümlerdeki resimleri azaltıp yeniden dene.', ERROR: 'Dosya hazırlanamadı. Yeniden dene.' };
const date = value => new Date(value).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const size = bytes => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`);
const waiting = item => item.state === 'QUEUED' || item.state === 'RUNNING';

function ExportFile({ item, title, onLocked }) {
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState('');
  const download = async () => {
    setBusy(true); setFailure('');
    try { await downloadExport(item.id, `${title}.${item.format.toLowerCase()}`); }
    catch (error) { const lock = lockedBy(error); if (lock) onLocked(lock); else setFailure(error.message); }
    setBusy(false);
  };
  return <li className="book-export__file">
    <div><strong>{item.format}</strong>{item.includeHidden && ' · gizli bölümler dahil'}
      <p>{waiting(item) ? 'Hazırlanıyor…' : item.state === 'FAILED' ? FAILURES[item.failure] || FAILURES.ERROR
        : `${date(item.createdAt)} · ${item.pages ? `${item.pages} sayfa · ` : ''}${size(item.sizeBytes)} · ${date(item.expiresAt)} tarihine kadar saklanır`}</p>
      {item.omittedPictures > 0 && <p>{item.omittedPictures} resim alınamadı. Başka sitelerden bağlanan resimleri bölüme dosya olarak ekle.</p>}
      {item.missingCharacters.length > 0 && <p>Baskı yazı tipinde olmayan şu karakterler PDF'e alınmadı: {item.missingCharacters.join(' ')}</p>}
      {failure && <p role="alert">{failure}</p>}</div>
    {item.state === 'READY' && <Button type="button" variant="outline" size="small" isLoading={busy} onClick={download}>İndir</Button>}
  </li>;
}

/** Print-ready PDF and EPUB of the author's own book. */
export default function BookExport({ book }) {
  const variables = { bookId: book.id }, entitled = useEntitlement('AUTHOR_PRINT_EXPORT');
  const { data, error, refetch } = useQuery(BOOK_EXPORTS, { variables, fetchPolicy: 'cache-and-network' });
  const files = data?.bookExports || [];
  // Looks for news only while a file is being made.
  useQuery(BOOK_EXPORTS, { variables, skip: !files.some(waiting), pollInterval: 4000, fetchPolicy: 'network-only', skipPollAttempt: () => document.visibilityState === 'hidden' });
  const [request] = useMutation(REQUEST_BOOK_EXPORT);
  const [includeHidden, setIncludeHidden] = useState(false), [busy, setBusy] = useState(''), [failure, setFailure] = useState(''), [locked, setLocked] = useState(null);
  const ask = async format => {
    setBusy(format); setFailure('');
    try { await request({ variables: { ...variables, format, includeHidden } }); await refetch(); }
    catch (problem) { const lock = lockedBy(problem); if (lock) setLocked(lock); else setFailure(problem.message); }
    setBusy('');
  };
  const missing = locked || (entitled ? null : { entitlement: 'AUTHOR_PRINT_EXPORT' });
  return <section className="book-export" aria-label="Dışa Aktar">
    <header><h2>Dışa Aktar</h2><p>Kitabının kayıtlı metninden dosya hazırlar. Dosyayı yalnızca sen indirebilirsin ve yedi gün saklanır. Sözcükler satır sonunda bölünmez; kapak ve künye sayfası dosyada yoktur.</p></header>
    {missing ? <EntitlementCard {...missing} /> : <>
      <div className="book-export__formats">{FORMATS.map(([format, name, about]) => <div key={format}><h3>{name}</h3><p>{about}</p>
        <Button type="button" disabled={Boolean(busy)} isLoading={busy === format} onClick={() => ask(format)}>{format} hazırla</Button></div>)}</div>
      {book.chapters?.some(chapter => chapter.isHidden) && <label className="book-export__hidden"><input type="checkbox" checked={includeHidden} onChange={event => setIncludeHidden(event.target.checked)} /> Gizli bölümleri de ekle</label>}
      {failure && <p className="ui-notice" role="alert">{failure}</p>}
    </>}
    {error && !data && <p role="alert">Dosyalar yüklenemedi. <Button variant="link" onClick={() => refetch().catch(() => {})}>Tekrar dene</Button></p>}
    {files.length > 0 && <><h3>Dosyaların</h3><ul className="book-export__files" aria-live="polite">{files.map(item => <ExportFile key={item.id} item={item} title={book.title} onLocked={setLocked} />)}</ul></>}
  </section>;
}
