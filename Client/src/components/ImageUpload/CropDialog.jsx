import React, { useEffect, useId, useRef, useState } from 'react';
import { MAX_ZOOM, MIN_ZOOM, cropRegion } from '../../utils/coverCrop';
import './CropDialog.css';

const ARROW_STEP = 0.05;

/**
 * Lets the person choose which part of a picked image becomes the cover: drag the picture under the
 * frame (or use the arrow keys) and zoom with the slider. `onConfirm` gets the region in image pixels.
 */
export default function CropDialog({ file, aspectRatio, title = 'Kapakta görünecek alanı seç', confirmLabel = 'Kırp ve yükle', onConfirm, onCancel }) {
  const titleId = useId();
  const hintId = useId();
  const zoomId = useId();
  const dialog = useRef(null);
  const frame = useRef(null);
  const drag = useRef(null);
  const [url, setUrl] = useState('');
  const [size, setSize] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    // A new picture starts from its own centre: the old crop position and size describe another image.
    setSize(null); setZoom(1); setCenter(null);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    frame.current?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus?.(); };
  }, []);

  const region = size && cropRegion({ ...size, aspect: aspectRatio, zoom, ...(center || {}) });
  const moveTo = (cx, cy) => { if (size) setCenter({ cx, cy }); };
  const current = () => ({ cx: region.x + region.width / 2, cy: region.y + region.height / 2 });

  const keydown = event => {
    if (event.key === 'Escape') { event.stopPropagation(); onCancel(); return; }
    if (event.key === 'Tab') {
      const controls = [...dialog.current.querySelectorAll('button:not(:disabled), input, [tabindex="0"]')];
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  };
  const frameKeydown = event => {
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!region || !arrows[event.key]) return;
    event.preventDefault();
    const [dx, dy] = arrows[event.key], { cx, cy } = current();
    moveTo(cx + dx * region.width * ARROW_STEP, cy + dy * region.height * ARROW_STEP);
  };
  const pointerDown = event => {
    const box = frame.current.getBoundingClientRect();
    if (!region || !box.width) return;
    frame.current.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, ...current(), perPixel: region.width / box.width };
  };
  const pointerMove = event => {
    const start = drag.current;
    if (!start) return;
    moveTo(start.cx - (event.clientX - start.x) * start.perPixel, start.cy - (event.clientY - start.y) * start.perPixel);
  };
  const pointerUp = () => { drag.current = null; };

  return <div className="crop-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onCancel(); }}>
    <div ref={dialog} className="crop-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={keydown}>
      <h2 id={titleId} className="crop-dialog__title">{title}</h2>
      <p id={hintId} className="crop-dialog__hint">Resmi sürükleyerek ya da ok tuşlarıyla kaydır, kaydırıcıyla yakınlaştır.</p>
      <div ref={frame} className="crop-frame" style={{ aspectRatio: String(aspectRatio), '--crop-aspect': aspectRatio }} tabIndex={0} role="group"
        aria-label="Kırpma alanı" aria-describedby={hintId}
        onKeyDown={frameKeydown} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}>
        {url && <img src={url} alt="" data-testid="crop-image" draggable={false} className="crop-frame__image" onLoad={event => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
          style={region ? { width: `${(size.width / region.width) * 100}%`, left: `${-(region.x / region.width) * 100}%`, top: `${-(region.y / region.height) * 100}%` } : { visibility: 'hidden' }} />}
        {!size && <p className="crop-frame__loading" role="status">Görsel hazırlanıyor…</p>}
      </div>
      <div className="crop-dialog__zoom">
        <label htmlFor={zoomId}>Yakınlaştır</label>
        <input id={zoomId} type="range" min={MIN_ZOOM} max={MAX_ZOOM} step="0.05" value={zoom} disabled={!size}
          onChange={event => { const next = Number(event.target.value); if (region) { const { cx, cy } = current(); setCenter({ cx, cy }); } setZoom(next); }} />
      </div>
      <div className="crop-dialog__actions">
        <button type="button" className="crop-dialog__button" onClick={onCancel}>Vazgeç</button>
        <button type="button" className="crop-dialog__button crop-dialog__button--primary" disabled={!region} onClick={() => onConfirm(region)}>{confirmLabel}</button>
      </div>
    </div>
  </div>;
}
