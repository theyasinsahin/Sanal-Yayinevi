import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../Button';
import './ConfirmDialog.css';

/**
 * Small confirmation dialog in the site's style, replacing window.confirm for important actions.
 * Focus starts on the safe choice for destructive actions and on the confirm button otherwise.
 */
export default function ConfirmDialog({ title, message, confirmLabel, cancelLabel = 'Vazgeç', tone = 'primary', busy = false, onConfirm, onCancel }) {
  const titleId = useId();
  const messageId = useId();
  const dialogRef = useRef(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const [cancel, confirm] = dialogRef.current.querySelectorAll('.confirm-dialog__actions button');
    (tone === 'danger' ? cancel : confirm)?.focus();
    return () => previousFocus?.focus?.();
  }, [tone]);

  const keyDown = event => {
    if (event.key === 'Escape' && !busy) { event.preventDefault(); event.stopPropagation(); onCancel(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...dialogRef.current.querySelectorAll('button:not([disabled])')];
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  return createPortal(
    <div className="confirm-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <div ref={dialogRef} className={`confirm-dialog confirm-dialog--${tone}`} role="alertdialog" aria-modal="true"
        aria-labelledby={titleId} aria-describedby={messageId} onKeyDown={keyDown}>
        <h2 id={titleId}>{title}</h2>
        <p id={messageId}>{message}</p>
        <div className="confirm-dialog__actions">
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
          <Button type="button" variant={tone === 'danger' ? 'danger' : 'primary'} isLoading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
