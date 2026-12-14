import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Button } from '../../UI/Button';
import { legalDocuments } from '../../../pages/Community/legalDocuments';
import './TermsDialog.css';

// Pixels of slack when deciding the reader reached the end (sub-pixel rounding, zoom).
const END_TOLERANCE = 8;

/**
 * Terms of use shown in a modal during registration. Acceptance is only possible after the
 * text was scrolled to the end, so the checkbox can no longer be ticked without opening it.
 */
export default function TermsDialog({ onAccept, onClose }) {
  const document = legalDocuments.terms;
  const headingId = useId();
  const hintId = useId();
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const [read, setRead] = useState(false);

  const checkEnd = useCallback(() => {
    const body = bodyRef.current;
    if (body && body.scrollTop + body.clientHeight >= body.scrollHeight - END_TOLERANCE) setRead(true);
  }, []);

  useEffect(() => {
    const previousFocus = window.document.activeElement;
    const previousOverflow = window.document.body.style.overflow;
    window.document.body.style.overflow = 'hidden';
    bodyRef.current?.focus();
    // Text that fits without scrolling counts as read, now and whenever the layout changes (resize, zoom-out,
    // rotation): no scroll event fires then, so the end would otherwise never be noticed again.
    checkEnd();
    window.addEventListener('resize', checkEnd);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(checkEnd);
    if (observer && bodyRef.current) observer.observe(bodyRef.current);
    return () => {
      window.removeEventListener('resize', checkEnd);
      observer?.disconnect();
      window.document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [checkEnd]);

  const keyDown = event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...dialogRef.current.querySelectorAll('button:not([disabled]), a[href], [tabindex="0"]')];
    const first = focusable[0], last = focusable[focusable.length - 1];
    // Focus rests on the dialog itself after a click on its title or footer text.
    if (event.shiftKey && (window.document.activeElement === first || window.document.activeElement === dialogRef.current)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && window.document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  return createPortal(
    <div className="terms-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} className="terms-dialog" role="dialog" aria-modal="true" aria-labelledby={headingId} tabIndex={-1} onKeyDown={keyDown}>
        <header className="terms-dialog__head">
          <h2 id={headingId}>{document.title}</h2>
          <button type="button" className="terms-dialog__close" onClick={onClose}>
            <span aria-hidden="true">×</span><span className="sr-only">Kapat</span>
          </button>
        </header>
        <div ref={bodyRef} className="terms-dialog__body" tabIndex={0} role="region" aria-label="Kullanım koşulları metni" onScroll={checkEnd} aria-describedby={hintId}>
          <p className="ui-notice ui-notice--warning">Bu metin taslaktır ve hukuki inceleme bekliyor.</p>
          {document.sections.map(([title, body]) => <section key={title}><h3>{title}</h3><p>{body}</p></section>)}
          <p><Link to="/kullanim-kosullari" target="_blank" rel="noopener" className="ui-text-link">Metni ayrı sayfada aç</Link></p>
        </div>
        <footer className="terms-dialog__foot">
          <p id={hintId} className="terms-dialog__hint" role="status">
            {read ? 'Metnin sonuna ulaştın.' : 'Kabul etmek için metni sonuna kadar kaydır.'}
          </p>
          <div className="terms-dialog__actions">
            <Button type="button" variant="outline" onClick={onClose}>Vazgeç</Button>
            <Button type="button" variant="primary" disabled={!read} onClick={onAccept}>Okudum, kabul ediyorum</Button>
          </div>
        </footer>
      </div>
    </div>,
    window.document.body,
  );
}
