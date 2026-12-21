import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@apollo/client';
import { Button } from '../UI/Button';
import { GET_SOCIAL_SHARE } from '../../graphql/socialShare';
import { MY_PRINTED_READING } from '../../graphql/printedReadings';
import { useAuth } from '../../context/AuthContext';
import { SHARE_FORMATS, renderShareCard, shareCardFor } from '../../utils/shareCard';
import { shareLinks, loadShareFile, copyShareText, canShareImage } from '../../utils/socialSharing';
import './SocialShare.css';

export default function SocialShareDialog({ target, onClose, onSendInBetik }) {
  const headingId = useId();
  const formatName = useId();
  const user = useAuth()?.user;
  const dialogRef = useRef(null);
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [plainImage, setPlainImage] = useState(false);
  const [formatId, setFormatId] = useState(SHARE_FORMATS[0].id);
  const [addRating, setAddRating] = useState(false);
  const [addReview, setAddReview] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [sharing, setSharing] = useState(false);
  const { data, loading, error, refetch } = useQuery(GET_SOCIAL_SHARE, { variables: { type: target.type, id: target.id }, fetchPolicy: 'network-only' });
  const item = data?.getSocialShare;
  const links = useMemo(() => item ? shareLinks(item) : null, [item]);
  const { data: readingData } = useQuery(MY_PRINTED_READING, {
    variables: { bookId: item?.id }, skip: !user || item?.card?.scene !== 'basili', fetchPolicy: 'network-only', context: { queryDeduplication: false },
  });
  // Only the reader's own record; both parts stay off until the reader adds them.
  const reading = user && readingData?.myPrintedBookReading?.userId === user.id ? readingData.myPrintedBookReading : null;
  const format = SHARE_FORMATS.find(option => option.id === formatId);
  const card = useMemo(() => item?.card ? shareCardFor(item.card, { reading, addRating, addReview, username: user?.username }) : null, [item, reading, addRating, addReview, user?.username]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector('button')?.focus();
    return () => { document.body.style.overflow = previousOverflow; previousFocus?.focus?.(); };
  }, []);
  useEffect(() => {
    if (!item || !links) return undefined;
    const controller = new AbortController();
    let active = true, objectUrl;
    setFile(null); setFileUrl(''); setImageError(''); setPlainImage(false);
    const prepare = async () => {
      try {
        if (!card) throw new Error('Görsel bilgisi yok.');
        const blob = await renderShareCard(card, format, controller.signal);
        return new File([blob], `betik-${item.type.toLowerCase()}-${item.id}-${format.id}.jpg`, { type: blob.type });
      } catch (failure) {
        if (failure.name === 'AbortError') throw failure;
        const image = await loadShareFile(item, links, controller.signal);
        if (active) setPlainImage(true);
        return image;
      }
    };
    prepare().then(image => {
      if (!active) return;
      objectUrl = URL.createObjectURL(image); setFile(image); setFileUrl(objectUrl);
    }).catch(failure => { if (active) setImageError(failure.message); });
    return () => { active = false; controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [item, links, card, format, attempt]);

  const keyDown = event => {
    if (event.key === 'Escape' && !sharing) { event.preventDefault(); event.stopPropagation(); onClose(); }
    if (event.key !== 'Tab') return;
    const focusable = [...dialogRef.current.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), textarea')];
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  async function copy(value, success) {
    setActionError(''); setMessage('');
    try { await copyShareText(value); setMessage(success); }
    catch (failure) { setActionError(failure.message); }
  }
  async function nativeShare(withImage) {
    setActionError(''); setMessage(''); setSharing(true);
    try {
      // The file is prepared before the click, preserving user activation.
      await navigator.share(withImage ? { files: [file], title: item.title, text: links.text } : { title: item.title, text: links.caption, url: links.url });
      setMessage('Cihazın paylaşım menüsüne aktarıldı.');
    } catch (failure) {
      if (failure.name !== 'AbortError') setActionError('Paylaşım menüsü açılamadı. WhatsApp, indirme veya kopyalama seçeneklerini kullanabilirsiniz.');
    } finally { setSharing(false); }
  }
  return createPortal(<div className="social-share-overlay" onClick={event => { if (event.target === event.currentTarget && !sharing) onClose(); }}>
    <section className="social-share-dialog" role="dialog" aria-modal="true" aria-labelledby={headingId} onKeyDown={keyDown} ref={dialogRef}>
      <header className="social-share-header"><h2 id={headingId}>Paylaş</h2><Button variant="ghost" size="small" onClick={onClose} disabled={sharing} aria-label="Paylaşım penceresini kapat">Kapat</Button></header>
      {loading && <p role="status">Paylaşım hazırlanıyor…</p>}
      {error && <div className="ui-notice ui-notice--error" role="alert"><p>{error.message}</p><Button variant="outline" onClick={() => refetch().catch(() => {})}>Yeniden dene</Button></div>}
      {item && links && <>
        <div className="social-share-preview"><div className="social-share-image" style={{ aspectRatio: `${format.width} / ${format.height}` }}>{fileUrl && <img src={fileUrl} alt={`Paylaşım görseli: ${item.title}`} />}</div><div><h3>{item.title}</h3><p>{item.description}</p></div></div>
        <div className="social-share-actions">
          <a className="btn btn-primary btn-medium" href={links.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a className="btn btn-outline btn-medium" href={links.telegram} target="_blank" rel="noopener noreferrer">Telegram</a>
          <a className="btn btn-outline btn-medium" href={links.x} target="_blank" rel="noopener noreferrer">X’te paylaş</a>
          {typeof navigator.share === 'function' && <Button variant="outline" onClick={() => nativeShare(false)} disabled={sharing}>Diğer uygulamalar</Button>}
          <Button variant="outline" onClick={() => copy(links.url, 'Bağlantı kopyalandı.')}>Bağlantıyı kopyala</Button>
        </div>
        <section className="social-share-story"><h3>Paylaşım görseli</h3><p>Görseli indirip story, durum veya gönderi olarak kullanabilirsiniz. Instagram’da bağlantıyı “Bağlantı” etiketine ekleyin.</p>
          <fieldset className="social-share-options"><legend>Boyut</legend>
            {SHARE_FORMATS.map(option => <label key={option.id}><input type="radio" name={formatName} value={option.id} checked={formatId === option.id} onChange={() => setFormatId(option.id)} disabled={sharing} />{option.label}</label>)}
          </fieldset>
          {reading && <fieldset className="social-share-options"><legend>Değerlendirmeniz</legend>
            <label><input type="checkbox" checked={addRating} onChange={event => setAddRating(event.target.checked)} disabled={sharing} />Puanımı ekle</label>
            {reading.review?.trim() && <label><input type="checkbox" checked={addReview} onChange={event => setAddReview(event.target.checked)} disabled={sharing} />Yorumumu ekle</label>}
            {(addRating || addReview) && <p>Eklediğiniz bilgi ve kullanıcı adınız, profiliniz veya kitaplığınız gizli olsa bile görseli gören herkese açık olur.</p>}
          </fieldset>}
          {plainImage && <p>Bu paylaşıma özel görsel hazırlanamadı; genel Betik görseli kullanılıyor.</p>}
          <div className="social-share-actions">
            {fileUrl ? <a className="btn btn-outline btn-medium" href={fileUrl} download={file.name}>Görseli indir</a> : !imageError && <span role="status">Görsel hazırlanıyor…</span>}
            {canShareImage(file, links.text) && <Button variant="outline" onClick={() => nativeShare(true)} disabled={sharing}>Görsel ve bağlantıyı paylaş</Button>}
            <Button variant="ghost" onClick={() => copy(links.text, 'Paylaşım metni ve bağlantı kopyalandı.')}>Metin ve bağlantıyı kopyala</Button>
          </div>
          {imageError && <div className="ui-notice" role="alert"><p>{imageError}</p><Button variant="outline" size="small" onClick={() => setAttempt(value => value + 1)}>Görseli tekrar yükle</Button></div>}
        </section>
        <label className="social-share-link-label">Paylaşım bağlantısı<input readOnly value={links.url} onFocus={event => event.target.select()} /></label>
      </>}
      {onSendInBetik && <div className="social-share-actions"><Button variant="outline" onClick={() => { onClose(); onSendInBetik(); }}>Betik’te mesajla gönder</Button></div>}
      {message && <p className="ui-notice ui-notice--success" role="status">{message}</p>}
      {actionError && <p className="ui-notice ui-notice--error" role="alert">{actionError}</p>}
    </section>
  </div>, document.body);
}
