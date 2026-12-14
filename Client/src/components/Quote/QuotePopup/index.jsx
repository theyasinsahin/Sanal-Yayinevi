import { useLocation } from 'react-router-dom';
import MentionInput from '../../Mentions/MentionInput';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import UserProfileLink from '../../UI/UserProfileLink';
import { useLazyQuery, useMutation } from '@apollo/client';
import { Check, Close, DragIndicator, Repeat } from '@mui/icons-material';
import { CREATE_QUOTE_MUTATION, REPOST_QUOTE_MUTATION } from '../../../graphql/mutations/quote';
import { CHECK_QUOTE_EXISTS } from '../../../graphql/queries/quote';
import { useAuth } from '../../../context/AuthContext';
import { invalidateQuoteLists } from '../../../utils/quoteCache';
import QuoteVisibility from '../QuoteVisibility';
import FriendLineForm from '../../SharedHighlight/FriendLineForm';
import { MAX_LINE_LENGTH, buildAnchor, rangeOffsets } from '../../../utils/highlightAnchor';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';
import '../../SharedHighlight/SharedHighlight.css';
import './QuotePopup.css';

export const MAX_QUOTE_LENGTH = 1000;

export default function QuotePopup({ bookId, chapterId, chapterTitle, chapterIndex }) {
  const { user } = useAuth();
  const requestRegistration = useRegistration();
  const { pathname } = useLocation();
  const restored = useRestoredRegistration('quote', { bookId, chapterId });
  const [popup, setPopup] = useState({ visible: false });
  const [visibility, setVisibility] = useState('PUBLIC');
  const [note, setNote] = useState('');
  const [spoiler, setSpoiler] = useState(false);
  const [existing, setExisting] = useState(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  // 'quote' saves the selection as a quote; 'line' underlines it for chosen followed people.
  const [mode, setMode] = useState('quote');
  const [picked, setPicked] = useState([]);
  const popupRef = useRef(null), generation = useRef(0), closeTimer = useRef(null);
  const lastSelection = useRef(null);
  // Window position the reader dragged to, relative to where it opens; reset for each new selection.
  const dragOffset = useRef({ x: 0, y: 0 });
  const reposition = useRef(() => {});
  const [tooLong, setTooLong] = useState(0);
  const tooLongTimer = useRef(null);
  const [checkQuote] = useLazyQuery(CHECK_QUOTE_EXISTS, { fetchPolicy: 'network-only' });
  const [createQuote, { loading: creating }] = useMutation(CREATE_QUOTE_MUTATION, { update: invalidateQuoteLists });
  const [repostQuote, { loading: reposting }] = useMutation(REPOST_QUOTE_MUTATION, { update: invalidateQuoteLists });
  useEffect(() => {
    if (!restored?.selection) return;
    const selection = restored.selection;
    setPopup({ ...selection, visible: true, x: window.innerWidth / 2, y: window.innerHeight / 2, bottom: window.innerHeight / 2 });
    setNote(restored.draft?.note || ''); setVisibility(restored.draft?.visibility || 'PUBLIC'); setSpoiler(Boolean(restored.draft?.spoiler));
    check(selection.text, restored.draft?.visibility || 'PUBLIC');
    // The consumed intent only restores a form; saving still needs confirmation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored]);

  async function check(text, selectedVisibility) {
    if (!user) return;
    const request = ++generation.current;
    setChecking(true); setCheckFailed(false); setExisting(null); setError('');
    try {
      const { data } = await checkQuote({ variables: { text, bookId, visibility: selectedVisibility } });
      if (request === generation.current) setExisting(data?.checkQuoteExists?.quote || null);
    } catch (failure) {
      if (request === generation.current) { setCheckFailed(true); setError('Alıntı kontrol edilemedi. Yeniden deneyin.'); }
    } finally { if (request === generation.current) setChecking(false); }
  }

  // The selection as a friend-underline anchor: it has to sit inside one paragraph and be short enough.
  const lineFor = (range, elementFor) => {
    const startBlock = elementFor(range.startContainer)?.closest('[data-paragraph-index]');
    const endBlock = elementFor(range.endContainer)?.closest('[data-paragraph-index]');
    if (!startBlock || startBlock !== endBlock) return { problem: 'Çizgi tek bir paragrafın içinde olmalı. Seçimi kısaltıp yeniden dene.' };
    const full = startBlock.textContent;
    let { start, end } = rangeOffsets(startBlock, range);
    while (start < end && /\s/.test(full[start])) start++;
    while (end > start && /\s/.test(full[end - 1])) end--;
    if (end - start > MAX_LINE_LENGTH) return { problem: `En fazla ${MAX_LINE_LENGTH} karakterlik bir satırı çizebilirsin. Seçimi kısalt.` };
    if (end - start < 3) return { problem: 'Çizmek için en az 3 karakter seç.' };
    return { anchor: buildAnchor(full, Number(startBlock.dataset.paragraphIndex), start, end) };
  };

  useEffect(() => {
    let selectionTimer;
    const selectText = event => {
      if (popupRef.current?.contains(event?.target) || popupRef.current?.contains(document.activeElement)) return;
      const selection = window.getSelection(), text = selection?.toString().trim();
      if (!text || text.length < 10 || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      const elementFor = node => node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
      const source = elementFor(range.startContainer)?.closest('[data-quote-source]');
      const end = elementFor(range.endContainer);
      const excluded = 'button, input, textarea, [role="dialog"], .paragraph-action-row, .pcpanel';
      if (!source || !end || !source.contains(end) || elementFor(range.startContainer)?.closest(excluded) || end.closest(excluded)) return;
      const previous = lastSelection.current;
      if (previous?.text === text && previous.start === range.startContainer && previous.end === range.endContainer && previous.startOffset === range.startOffset && previous.endOffset === range.endOffset) return;
      lastSelection.current = { text, start: range.startContainer, end: range.endContainer, startOffset: range.startOffset, endOffset: range.endOffset };
      const rect = range.getBoundingClientRect();
      clearTimeout(closeTimer.current);
      // Over the limit: warn and keep the window closed instead of opening a form that cannot be saved.
      if (text.length > MAX_QUOTE_LENGTH) {
        generation.current++; setPopup({ visible: false }); setTooLong(text.length);
        clearTimeout(tooLongTimer.current); tooLongTimer.current = setTimeout(() => setTooLong(0), 8000);
        return;
      }
      setTooLong(0); dragOffset.current = { x: 0, y: 0 };
      setSaved(false); setNote(''); setSpoiler(false); setMode('quote');
      setPopup({ visible: true, text, line: lineFor(range, elementFor), x: rect.left + rect.width / 2, y: rect.top, bottom: rect.bottom ?? rect.top + 20,
        source: source.dataset.chapterId ? { chapterId: source.dataset.chapterId, chapterTitle: source.dataset.chapterTitle, chapterIndex: Number(source.dataset.chapterIndex) } : { chapterId, chapterTitle, chapterIndex },
        location: { startOffset: range.startOffset, endOffset: range.endOffset } });
      check(text, visibility);
    };
    const scheduleSelection = event => {
      if (popupRef.current?.contains(event.target) || popupRef.current?.contains(document.activeElement)) return;
      clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => selectText(event), 350);
    };
    const escape = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('mouseup', selectText);
    document.addEventListener('touchend', scheduleSelection, { passive: true });
    document.addEventListener('selectionchange', scheduleSelection);
    document.addEventListener('keydown', escape);
    return () => {
      clearTimeout(selectionTimer);
      document.removeEventListener('mouseup', selectText);
      document.removeEventListener('touchend', scheduleSelection);
      document.removeEventListener('selectionchange', scheduleSelection);
      document.removeEventListener('keydown', escape);
    };
    // Selection checks are scoped by the current book and visibility.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, chapterId, chapterTitle, chapterIndex, visibility, checkQuote]);
  useEffect(() => () => { generation.current++; clearTimeout(closeTimer.current); clearTimeout(tooLongTimer.current); }, []);
  useLayoutEffect(() => {
    const element = popupRef.current;
    if (!element || !popup.visible) return;
    const navbar = document.querySelector('.navigation-bar');
    const position = () => {
      const topBoundary = Math.max(8, (navbar?.getBoundingClientRect().bottom || 0) + 8);
      const viewportBottom = window.visualViewport
        ? Math.min(window.innerHeight, window.visualViewport.offsetTop + window.visualViewport.height)
        : window.innerHeight;
      element.style.maxHeight = `${Math.max(0, viewportBottom - topBoundary - 8)}px`;
      const { width, height } = element.getBoundingClientRect();
      const viewportLeft = window.visualViewport?.offsetLeft || 0;
      const viewportWidth = window.visualViewport?.width || window.innerWidth;
      const clampLeft = value => Math.max(viewportLeft + 8, Math.min(value, viewportLeft + viewportWidth - width - 8));
      const clampTop = value => Math.max(topBoundary, Math.min(value, viewportBottom - height - 8));
      const baseLeft = clampLeft(popup.x - width / 2);
      const above = popup.y - height - 10;
      const baseTop = window.innerWidth <= 768 ? Math.max(topBoundary, viewportBottom - height - 8) : above >= topBoundary ? above : Math.max(topBoundary, Math.min(popup.bottom + 10, viewportBottom - height - 8));
      const left = clampLeft(baseLeft + dragOffset.current.x), top = clampTop(baseTop + dragOffset.current.y);
      // Keep the stored offset inside the viewport so dragging back responds at once.
      dragOffset.current = { x: left - baseLeft, y: top - baseTop };
      element.style.left = `${left}px`; element.style.top = `${top}px`;
      // The pointer at the selection is wrong once the window was moved away.
      element.classList.toggle('is-moved', dragOffset.current.x !== 0 || dragOffset.current.y !== 0);
    };
    reposition.current = position;
    position();
    window.addEventListener('resize', position);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(position) : null;
    if (navbar) observer?.observe(navbar);
    return () => {
      window.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
      observer?.disconnect();
    };
  });

  function startDrag(event) {
    if (event.button > 0 || event.target.closest('button:not(.quote-popup-drag)')) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY, offset: { ...dragOffset.current } };
    const move = moveEvent => {
      dragOffset.current = { x: start.offset.x + moveEvent.clientX - start.x, y: start.offset.y + moveEvent.clientY - start.y };
      reposition.current();
    };
    const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  function moveWithKeys(event) {
    const step = event.shiftKey ? 64 : 24;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    dragOffset.current = { x: dragOffset.current.x + delta[0], y: dragOffset.current.y + delta[1] };
    reposition.current();
  }

  function close() {
    generation.current++; lastSelection.current = null; dragOffset.current = { x: 0, y: 0 }; clearTimeout(closeTimer.current); setPopup({ visible: false }); window.getSelection()?.removeAllRanges();
  }
  async function save() {
    if (!user) {
      requestRegistration({ action: 'quote', bookId, chapterId: popup.source?.chapterId || chapterId,
        returnTo: `${pathname}?chapter=${popup.source?.chapterId || chapterId}`,
        selection: { text: popup.text, source: popup.source, location: popup.location }, draft: { note, visibility, spoiler } });
      return;
    }
    setError('');
    try {
      if (existing && visibility === 'PUBLIC') await repostQuote({ variables: { originalQuoteId: existing.id, repostComment: note.trim() || null, isSpoiler: spoiler } });
      else await createQuote({ variables: { text: popup.text, note: note.trim() || null, bookId, ...popup.source,
        location: popup.location, isSpoiler: spoiler, visibility } });
      setSaved(true); closeTimer.current = setTimeout(close, 1200);
    } catch (failure) { setError(failure.message.includes('QUOTE_EXISTS:') ? 'Bu alıntı seçtiğiniz görünürlükle zaten kaydedilmiş.' : failure.message); }
  }

  const warning = tooLong > 0 && !popup.visible && <div className="quote-length-warning" role="alert">
    <p><strong>Seçim çok uzun.</strong> {tooLong.toLocaleString('tr-TR')} karakter seçtin; bir alıntı en fazla {MAX_QUOTE_LENGTH.toLocaleString('tr-TR')} karakter olabilir. Seçimi kısaltıp tekrar dene.</p>
    <button type="button" className="quote-popup-btn ghost" onClick={() => setTooLong(0)} aria-label="Uyarıyı kapat"><Close fontSize="small" /></button>
  </div>;
  if (!popup.visible) return warning || null;
  const duplicateOwned = existing && (visibility === 'PRIVATE' || existing.user?.id === user?.id);
  const reposted = existing?.repostedBy?.includes(user?.id);
  const busy = creating || reposting;
  return <div ref={popupRef} className="quote-popup" style={{ left: `${popup.x}px`, top: `${popup.y}px` }} role="dialog" aria-label="Alıntı kaydet" aria-describedby="reader-quote-selection">
    <div className="quote-popup-actions quote-popup-handle" onPointerDown={startDrag}>
      <button type="button" className="quote-popup-drag" aria-label="Alıntı penceresini taşı" title="Sürükleyerek veya ok tuşlarıyla taşı" onKeyDown={moveWithKeys}><DragIndicator fontSize="small" /></button>
      <strong>{mode === 'line' ? 'Arkadaşa çiz' : 'Alıntı kaydet'}</strong><button type="button" className="quote-popup-btn ghost" onClick={close} aria-label="Alıntı penceresini kapat"><Close fontSize="small" /></button></div>
    {user && !saved && <div className="quote-popup-modes" role="group" aria-label="Seçimle ne yapmak istersin?">
      <button type="button" aria-pressed={mode === 'quote'} onClick={() => setMode('quote')}>Alıntı kaydet</button>
      <button type="button" aria-pressed={mode === 'line'} onClick={() => setMode('line')}>Arkadaşa çiz</button>
    </div>}
    {mode === 'line' && user ? <FriendLineForm chapterId={popup.source?.chapterId || chapterId} line={popup.line} picked={picked} onPick={setPicked} onDone={() => { closeTimer.current = setTimeout(close, 1400); }} /> : saved ? <div className="quote-popup-saved" role="status"><Check fontSize="small" />{visibility === 'PRIVATE' ? 'Özel alıntı kaydedildi!' : 'Alıntı kaydedildi!'}</div> : <>
      <blockquote id="reader-quote-selection" className="quote-selection-preview">{popup.text}</blockquote>
      <QuoteVisibility value={visibility} disabled={busy} id="reader-quote-visibility" onChange={value => { setVisibility(value); check(popup.text, value); }} />
      {checking && <p role="status">Alıntı kontrol ediliyor…</p>}
      {error && <p role="alert">{error}</p>}
      {checkFailed && <button type="button" className="quote-popup-btn" onClick={() => check(popup.text, visibility)}>Yeniden kontrol et</button>}
      {duplicateOwned || reposted ? <p>Bu alıntı zaten kayıtlı. <Link to="/profile">Profilimdeki alıntılar</Link></p> : <>
        {existing && <p className="quote-popup-existing-info"><Repeat fontSize="small" /> Bu alıntı <UserProfileLink user={existing.user}>@{existing.user?.username}</UserProfileLink> tarafından paylaşılmış. Yeniden paylaşabilir veya “Sadece ben” seçerek özel kaydedebilirsin.</p>}
        <MentionInput className="quote-note-input" aria-label={existing ? 'Yeniden paylaşım notu' : 'Alıntı notu'} placeholder="Not ekle... (isteğe bağlı)" value={note} onChange={event => setNote(event.target.value)} rows={2} disabled={busy} />
        <label className="quote-spoiler-checkbox"><input type="checkbox" checked={spoiler} onChange={event => setSpoiler(event.target.checked)} disabled={busy} />Sürprizbozan içeriyor</label>
        <button type="button" className="quote-popup-btn primary full" disabled={busy || checking || checkFailed} onClick={save}>
          {busy ? 'Kaydediliyor…' : visibility === 'PRIVATE' ? 'Özel olarak kaydet' : existing ? 'Yeniden paylaş' : 'Kaydet'}
        </button>
      </>}
    </>}
  </div>;
}
