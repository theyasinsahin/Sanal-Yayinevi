import MentionInput from '../../Mentions/MentionInput';
import ClassificationSummary from '../Classification/ClassificationSummary';
import ClassificationEditor from '../Classification/ClassificationEditor';
import { profilePath, readerPath } from '../../../utils/publicPaths';
import React, { useEffect, useState } from 'react';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import { MainLayout } from '../../Layout/MainLayout';
import { Container } from '../../UI/Container';
import { Button } from '../../UI/Button';
import { Input } from '../../UI/Input';
import { Textarea } from '../../UI/Textarea';
import { Badge } from '../../UI/Badge';
import CommentList from '../../Comments/CommentList';
import QuoteCard from '../../Quote/QuoteCard';
import QuoteVisibility from '../../Quote/QuoteVisibility';
import { invalidateQuoteLists } from '../../../utils/quoteCache';
import { useAuth } from '../../../context/AuthContext';
import { GET_QUOTES_BY_BOOK } from '../../../graphql/queries/quote';
import { CREATE_PRINTED_QUOTE, REQUEST_BOOK_CLAIM } from '../../../graphql/printedBooks';
// Paneller (.printed-panel) katalog sayfasının CSS'inde; doğrudan açılan detay sayfasında da yüklensin.
import '../../../pages/PrintedBooks/PrintedBooks.css';
import './PrintedBookDetail.css';
import BookShareButton from '../BookShareButton';
import CatalogBackLink from '../CatalogBackLink';
import PrintedReadingEditor from '../PrintedReadingEditor';
import PrintedBookEditForm from './PrintedBookEditForm';

function ClaimForm({ book, refresh }) {
  const [evidence, setEvidence] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [request, { loading }] = useMutation(REQUEST_BOOK_CLAIM);
  async function submit(event) {
    event.preventDefault(); setError('');
    try { await request({ variables: { bookId: book.id, evidence, evidenceUrl } }); setSubmitted(true); await refresh(); }
    catch (failure) { setError(failure.message); }
  }
  if (book.myClaim?.status === 'PENDING' || (submitted && !book.myClaim)) return <div className="ui-notice"><p role="status">Yazar hak talebiniz inceleniyor. Onaydan sonra bölüm ekleyebilirsiniz.</p><Button variant="outline" size="small" onClick={() => refresh().catch(failure => setError(failure.message))}>Durumu yenile</Button>{error && <p role="alert">{error}</p>}</div>;
  return <details className="printed-panel"><summary>Bu kitabın yazarı mısınız? Hak talebinde bulunun</summary>
    {book.myClaim?.reviewNote && <p className="ui-notice ui-notice--warning">Önceki talebiniz: {book.myClaim.reviewNote}</p>}
    <p>ISBN veya kitabı eklemiş olmak yazarlık yetkisi vermez. Yazarlığınızı ve dijital yayın yetkinizi destekleyen bilgileri Betik yönetimiyle paylaşın.</p>
    <form onSubmit={submit}><Textarea label="Hak talebi açıklaması" name="claim-evidence" value={evidence} onChange={event => setEvidence(event.target.value)} required minLength={20} maxLength={3000} disabled={loading} />
      <Input label="Destekleyici bağlantı (isteğe bağlı)" name="claim-url" type="url" value={evidenceUrl} onChange={event => setEvidenceUrl(event.target.value)} placeholder="https://…" maxLength={1500} disabled={loading} />
      <p className="printed-detail-hint">Bu bilgiler yalnızca siz ve Betik yönetimi tarafından görülebilir.</p>
      {error && <p className="ui-notice ui-notice--error" role="alert">{error}</p>}
      <Button type="submit" isLoading={loading}>Hak talebini gönder</Button>
    </form>
  </details>;
}

export default function PrintedBookDetail({ book, comments, commentsLoading, currentUserId, commentText, onCommentChange, onCommentSubmit, commentSending, refresh }) {
  const { user } = useAuth();
  const requestRegistration = useRegistration();
  const restored = useRestoredRegistration('quote', { bookId: book.id });
  const approved = book.publicationStatus === 'APPROVED';
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [page, setPage] = useState('');
  const [spoiler, setSpoiler] = useState(false);
  const [visibility, setVisibility] = useState('PUBLIC');
  useEffect(() => {
    if (!restored?.draft) return;
    const draft = restored.draft;
    setText(draft.text || ''); setNote(draft.note || ''); setPage(draft.page || ''); setSpoiler(Boolean(draft.spoiler)); setVisibility(draft.visibility || 'PUBLIC');
  }, [restored]);
  const [quoteError, setQuoteError] = useState('');
  const [quoteSent, setQuoteSent] = useState(false);
  const [failedUrl, setFailedUrl] = useState(null);
  const { data, loading, error, refetch } = useQuery(GET_QUOTES_BY_BOOK, { variables: { bookId: book.id }, skip: !approved, fetchPolicy: 'network-only' });
  const [quote, { loading: quoting }] = useMutation(CREATE_PRINTED_QUOTE, { update: invalidateQuoteLists });
  async function shareQuote(event) {
    event.preventDefault(); setQuoteError(''); setQuoteSent(false);
    if (!user) return requestRegistration({ action: 'quote', bookId: book.id, draft: { text, page, note, spoiler, visibility } });
    try {
      await quote({ variables: { bookId: book.id, text: text.trim(), pageNumber: Number(page), note: note.trim(), isSpoiler: spoiler, visibility } });
      setText(''); setNote(''); setPage(''); setSpoiler(false); setQuoteSent(true); await refetch();
    } catch (failure) { setQuoteError(failure.message.includes('QUOTE_EXISTS:') ? 'Bu alıntı seçtiğiniz görünürlükle zaten kaydedilmiş.' : failure.message); }
  }
  return <MainLayout><div className="printed-page"><Container maxWidth="5xl">
    <CatalogBackLink to="/printed-books" className="ui-text-link">← Basılı kitaplara dön</CatalogBackLink>
    <article className="printed-detail-layout">
      <aside className="printed-detail-cover">{book.imageUrl && failedUrl !== book.imageUrl ? <img src={book.imageUrl} alt={`${book.title} kapağı`} onError={() => setFailedUrl(book.imageUrl)} /> : <div className="printed-cover-placeholder">{book.title}</div>}</aside>
      <div className="printed-detail-intro"><Badge variant="neutral">Basılı eser</Badge><h1>{book.title}</h1><p className="printed-detail-author">{book.printedAuthor}</p>
        <dl className="printed-metadata"><div><dt>Yayınevi</dt><dd>{book.publisher}</dd></div><div><dt>Basım yılı</dt><dd>{book.publicationYear}</dd></div><div><dt>Sayfa</dt><dd>{book.pageCount}</dd></div><div><dt>ISBN</dt><dd>{book.isbn || 'Belirtilmedi'}</dd></div>{[['originalTitle', 'Orijinal adı'], ['translator', 'Çeviren'], ['preparedBy', 'Yayına hazırlayan'], ['editionNumber', 'Baskı'], ['coverDesigner', 'Kapak tasarımı'], ['pageDesigner', 'Sayfa uygulama'], ['printingPlace', 'Baskı yeri']].map(([key, label]) => book[key] ? <div key={key}><dt>{label}</dt><dd>{key === 'editionNumber' ? `${book[key]}. baskı` : book[key]}</dd></div> : null)}</dl>
        <div className="printed-actions">{approved && book.purchaseUrl && <a className="btn btn-primary btn-medium" href={book.purchaseUrl} target="_blank" rel="noopener noreferrer">Satın alma sayfası ↗</a>}{approved && book.chapters?.length > 0 && <Link className="ui-text-link" to={readerPath(book)}>Yazarın paylaştığı bölümleri oku</Link>}{book.canEditContent && <Link className="ui-text-link" to={`/dashboard/${book.id}`}>Bölüm ekle / düzenle</Link>}</div>
        {book.author && <p className="printed-detail-hint">Betik'te onaylanan yazar: <Link to={profilePath(book.author)} className="ui-text-link">{book.author.fullName || book.author.username}</Link></p>}
      </div>
    </article>
    <ClassificationSummary book={book} />
    {user && ((currentUserId && book.authorId === currentUserId) || user.role === 'ADMIN' || (!approved && book.submittedBy?.id === currentUserId)) && <ClassificationEditor key={book.id} book={book} />}
    {approved && <BookShareButton book={book} />}
    {approved && <PrintedReadingEditor key={`${book.id}:${user?.id || 'guest'}`} bookId={book.id} />}
    {!approved && <p className="ui-notice ui-notice--warning" role="status">{book.publicationStatus === 'PENDING' ? 'Bu istek Betik incelemesinde. Henüz herkese açık katalogda yer almıyor.' : `İsteğiniz için düzenleme gerekiyor. ${book.reviewNote || ''} Bilgileri düzelterek basılı kitaplar sayfasından yeniden istek gönderebilirsiniz.`}</p>}
    <section className="printed-panel"><h2>Kitap hakkında</h2><p className="printed-description">{book.description}</p></section>
    {approved && user && <PrintedBookEditForm key={book.id} book={book} refresh={refresh} />}
    {approved && user && !book.authorId && <ClaimForm book={book} refresh={refresh} />}
    {approved && <>
      <section id="comments" className="printed-panel"><h2>Okur yorumları</h2>{<form onSubmit={event => { event.preventDefault(); onCommentSubmit(); }}><MentionInput as={Textarea} label="Yorumunuz" name="printed-comment" value={commentText} onChange={onCommentChange} required maxLength={5000} disabled={commentSending} /><Button type="submit" isLoading={commentSending}>Yorum gönder</Button></form>}{commentsLoading ? <p role="status">Yorumlar yükleniyor…</p> : <CommentList comments={comments} currentUserId={currentUserId} bookId={book.id} />}</section>
      <section className="printed-panel printed-panel--quotes"><span className="quote-mark-deco" aria-hidden="true">“</span><h2>Kitaptan alıntılar</h2>{<details open={restored ? true : undefined} className="printed-quote-form"><summary>Alıntı paylaş</summary><form onSubmit={shareQuote}>
        <Textarea label="Kısa alıntı" name="printed-quote" value={text} onChange={event => setText(event.target.value)} required minLength={10} maxLength={1000} disabled={quoting} />
        <Input label="Basılı kitaptaki sayfa numarası" name="printed-page-number" type="number" value={page} onChange={event => setPage(event.target.value)} required min={1} max={book.pageCount} disabled={quoting} />
        <MentionInput as={Textarea} label="Notunuz (isteğe bağlı)" name="printed-quote-note" value={note} onChange={event => setNote(event.target.value)} maxLength={1000} disabled={quoting} />
        <label className="printed-check"><input type="checkbox" checked={spoiler} onChange={event => setSpoiler(event.target.checked)} disabled={quoting} /> Spoiler içeriyor</label>
        <QuoteVisibility value={visibility} onChange={setVisibility} disabled={quoting} id="printed-quote-visibility" />
        <Button type="submit" isLoading={quoting}>{visibility === 'PRIVATE' ? 'Özel olarak kaydet' : 'Alıntıyı paylaş'}</Button>
      </form></details>}
      {quoteError && <p className="ui-notice ui-notice--error" role="alert">{quoteError}</p>}{quoteSent && <p className="ui-notice ui-notice--success" role="status">{visibility === 'PRIVATE' ? 'Alıntınız yalnızca sizin görebileceğiniz şekilde kaydedildi.' : 'Alıntınız paylaşıldı.'}</p>}
      {loading && <p role="status">Alıntılar yükleniyor…</p>}{error && <p className="ui-notice ui-notice--error" role="alert">Alıntılar yüklenemedi. {error.message}</p>}
      <div className="printed-quotes">{data?.getQuotesByBook?.map(item => <QuoteCard key={item.id} quote={item} />)}{!loading && !error && data?.getQuotesByBook?.length === 0 && <p className="printed-quotes__empty">Bu kitaptan henüz bir alıntı paylaşılmadı.</p>}</div>
      </section>
    </>}
  </Container></div></MainLayout>;
}
