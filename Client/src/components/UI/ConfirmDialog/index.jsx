import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../Button';
import './ConfirmDialog.css';

/**
 * Small confirmation dialog in the site's style, replacing window.confirm for important actions.
 * Focus starts on the safe choice for destructive actions and on the confirm button otherwise.
 * Children are form fields shown above the buttons; the first one then takes the focus. A null cancelLabel leaves one button.
 */
export default function ConfirmDialog({ title, message, confirmLabel, cancelLabel = 'Vazgeç', tone = 'primary', busy = false, onConfirm, onCancel, children }) {
  const titleId = useId();
  const messageId = useId();
  const dialogRef = useRef(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const buttons = dialogRef.current.querySelectorAll('.confirm-dialog__actions button');
    (dialogRef.current.querySelector('select, textarea, input') || (tone === 'danger' ? buttons[0] : buttons[buttons.length - 1]))?.focus();
    return () => previousFocus?.focus?.();
  }, [tone]);

  const keyDown = event => {
    if (event.key === 'Escape' && !busy) { event.preventDefault(); event.stopPropagation(); onCancel(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...dialogRef.current.querySelectorAll('button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled])')];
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
        {children}
        <div className="confirm-dialog__actions">
          {cancelLabel && <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>{cancelLabel}</Button>}
          <Button type="button" variant={tone === 'danger' ? 'danger' : 'primary'} isLoading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
