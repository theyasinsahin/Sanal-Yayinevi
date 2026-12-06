import React, { useEffect, useId, useRef } from 'react';
import {
  BOOK, KEY_ROWS, SLOT, TYPE, TYPED_LINES, VIEW, holdPoint, sceneAt,
} from './sceneStates';
import './StoryScene.css';

// Ölçek/dönme merkezleri (viewBox birimi). Yalnızca kayan parçaların merkezi gerekmez.
const ORIGINS = { book: [BOOK.cx, BOOK.cy], publishStamp: [350, 300], successStamp: [122, 322] };

function partAttrs(name, state) {
  const { o = 1, x = 0, y = 0, s = 1 } = state;
  let transform = `translate(${x.toFixed(2)} ${y.toFixed(2)})`;
  if (s !== 1 && ORIGINS[name]) {
    const [cx, cy] = ORIGINS[name];
    transform += ` translate(${cx} ${cy}) scale(${s.toFixed(4)}) translate(${-cx} ${-cy})`;
  }
  return { transform, opacity: o.toFixed(3), visibility: o <= 0.001 ? 'hidden' : 'visible' };
}

const coverAttrs = width => ({ transform: `translate(${width.toFixed(2)} 0)` });
const caretAttrs = (caret, on) => ({
  transform: `translate(${(TYPE.textX + caret.x + 1).toFixed(2)} ${TYPE.sheet.top + TYPE.firstBaseline + TYPE.lineHeight * caret.line - 15})`,
  visibility: on && caret.line < TYPED_LINES.length ? 'visible' : 'hidden',
});
const meterAttrs = meter => ({ transform: `translate(58 0) scale(${meter.toFixed(4)} 1) translate(-58 0)` });

const PARTS = ['typewriter', 'carriage', 'sheet', 'stack', 'book', 'publishStamp', 'receipt', 'successStamp', 'shelf', 'spine'];

// Kaydırma sırasında React'e dokunmadan öznitelikleri günceller.
function applyScene(nodes, state, previous) {
  PARTS.forEach(name => {
    const node = nodes.parts[name];
    if (!node) return;
    const attrs = partAttrs(name, state[name]);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  });
  state.readers.forEach((reader, index) => {
    Object.entries(partAttrs('readers', reader)).forEach(([key, value]) => nodes.readers[index]?.setAttribute(key, value));
  });
  state.reveal.forEach((width, index) => nodes.covers[index]?.setAttribute('transform', coverAttrs(width).transform));
  Object.entries(caretAttrs(state.caret, state.caretOn)).forEach(([key, value]) => nodes.caret?.setAttribute(key, value));
  nodes.meter?.setAttribute('transform', meterAttrs(state.meter).transform);
  if (nodes.percent && previous.percent !== state.percent) nodes.percent.textContent = `%${state.percent}`;
  if (previous.key !== state.key) {
    nodes.keys[previous.key]?.classList.remove('is-pressed');
    nodes.keys[state.key]?.classList.add('is-pressed');
  }
}

const KEY_GAP = 27;
const KEYS = KEY_ROWS.flatMap((count, row) => Array.from({ length: count }, (_, index) => ({
  x: 320 - ((count - 1) / 2) * KEY_GAP + index * KEY_GAP,
  y: 306 + row * 26,
})));

const SHELF_BOOKS = [
  [132, 30, 180, 'a'], [164, 24, 196, 'b'], [190, 36, 168, 'c'], [228, 28, 200, 'a'], [258, 38, 176, 'b'],
  [340, 30, 188, 'c'], [372, 26, 170, 'a'], [400, 38, 198, 'b'], [440, 28, 180, 'c'], [470, 34, 192, 'a'],
];

const READER_Y = [120, 190, 260];
const READER_ICONS = [
  <g key="eye"><path className="scene-line" d="M-11 0 Q0 -9 11 0 Q0 9 -11 0 Z" /><circle className="scene-ink" r="3.2" /></g>,
  <g key="note"><path className="scene-line" d="M-10 -8 H10 V5 H-2 L-7 10 V5 H-10 Z" /></g>,
  <path key="heart" className="scene-accent" d="M0 8 C-13 -1 -8 -11 0 -5 C8 -11 13 -1 0 8 Z" />,
];

const RECEIPT_EDGE = `M40 140 H204 V358 ${Array.from({ length: 10 }, (_, i) => `L${(204 - 8.2 * (2 * i + 1)).toFixed(1)} 370 L${(204 - 8.2 * (2 * i + 2)).toFixed(1)} 358`).join(' ')} Z`;

/**
 * "Nasıl çalışır" sahnesi: tek SVG, her boyutta aynı orantı. Süs olduğundan ekran okuyuculardan gizlidir.
 * `step` verilirse o adımın bitmiş hâli çizilir (hareketsiz); `progressRef` + `subscribe` verilirse kaydırmayı izler.
 */
export default function StoryScene({ step = 0, progressRef, subscribe, className = '' }) {
  const svg = useRef(null);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const live = Boolean(progressRef && subscribe);
  const initial = sceneAt(live ? progressRef.current : holdPoint(step));

  useEffect(() => {
    if (!live || !svg.current) return undefined;
    const root = svg.current;
    const nodes = {
      parts: Object.fromEntries(PARTS.map(name => [name, root.querySelector(`[data-part="${name}"]`)])),
      readers: [...root.querySelectorAll('[data-part="readers"]')],
      covers: [...root.querySelectorAll('[data-cover]')],
      keys: [...root.querySelectorAll('[data-key]')],
      caret: root.querySelector('[data-caret]'),
      meter: root.querySelector('[data-meter]'),
      percent: root.querySelector('[data-percent]'),
    };
    let previous = { key: -1, percent: -1 };
    let frame = 0;
    const draw = () => {
      frame = 0;
      const state = sceneAt(progressRef.current);
      applyScene(nodes, state, previous);
      previous = state;
    };
    const unsubscribe = subscribe(() => { if (!frame) frame = window.requestAnimationFrame(draw); });
    return () => { unsubscribe(); if (frame) window.cancelAnimationFrame(frame); };
  }, [live, progressRef, subscribe]);

  const { sheet } = TYPE;
  const keyId = `${id}-key`;
  const sheetClip = `${id}-sheet`;

  return <svg ref={svg} className={`story-scene ${className}`.trim()} viewBox={`0 ${VIEW.top} ${VIEW.width} ${VIEW.height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
    <defs>
      {/* Daktilo tuşu: metal halka, krem kapak, alt gölge. */}
      <symbol id={keyId} viewBox="-12 -12 24 24" width="24" height="24" overflow="visible">
        <circle r="10.5" style={{ fill: 'var(--key-rim)' }} />
        <circle r="8" style={{ fill: 'var(--key-face)' }} />
        <path d="M-7 2.5 A8 8 0 0 0 7 2.5" style={{ fill: 'none', stroke: 'var(--key-lip)', strokeWidth: 1.5 }} />
      </symbol>
      <clipPath id={sheetClip}><rect x={sheet.x} y={sheet.top} width={sheet.width} height={sheet.height} /></clipPath>
    </defs>

    <line className="scene-desk" x1="32" y1="414" x2="608" y2="414" />

    {/* 01 — Daktilo */}
    <g data-part="typewriter" {...partAttrs('typewriter', initial.typewriter)}>
      <g data-part="carriage" {...partAttrs('carriage', initial.carriage)}>
        <g data-part="sheet" {...partAttrs('sheet', initial.sheet)}>
          <g clipPath={`url(#${sheetClip})`}>
            <rect className="scene-sheet" x={sheet.x} y={sheet.top} width={sheet.width} height={sheet.height} />
            {TYPED_LINES.map((line, index) => {
              const baseline = sheet.top + TYPE.firstBaseline + TYPE.lineHeight * index;
              return <g key={line}>
                <text className="scene-typed" x={TYPE.textX} y={baseline} fontSize={TYPE.fontSize}>{line}</text>
                <rect data-cover={index} className="scene-sheet-fill" x={TYPE.textX} y={baseline - 16} width={sheet.width} height={TYPE.lineHeight} {...coverAttrs(initial.reveal[index])} />
              </g>;
            })}
            <rect data-caret className="scene-caret" width="2.5" height="18" {...caretAttrs(initial.caret, initial.caretOn)} />
          </g>
        </g>
        <path className="scene-ink-line" d="M168 222 L150 198 H136" />
        <rect className="scene-ink" x="190" y="222" width="260" height="24" rx="12" />
        <rect className="scene-paper-edge" x="232" y="230" width="176" height="4" rx="2" />
        <circle className="scene-ink" cx="182" cy="234" r="14" />
        <circle className="scene-ink" cx="458" cy="234" r="14" />
        <circle className="scene-paper-edge" cx="182" cy="234" r="4.5" />
        <circle className="scene-paper-edge" cx="458" cy="234" r="4.5" />
      </g>
      <path className="scene-ink" d="M170 246 H470 L494 394 Q496 404 486 404 H154 Q144 404 146 394 Z" />
      <path className="scene-deck" d="M186 288 H454 L470 392 H170 Z" />
      <rect className="scene-paper-edge" x="232" y="254" width="176" height="22" rx="4" />
      <circle className="scene-muted" cx="262" cy="265" r="6.5" />
      <circle className="scene-muted" cx="378" cy="265" r="6.5" />
      <rect className="scene-accent" x="326" y="246" width="8" height="10" rx="1.5" />
      {KEYS.map((key, index) => <use key={index} data-key={index} className="scene-key" href={`#${keyId}`} x={key.x - 12} y={key.y - 12} width="24" height="24" />)}
      <rect className="scene-paper-edge" x="250" y="374" width="140" height="10" rx="5" />
      <rect className="scene-ink" x="160" y="404" width="32" height="9" rx="2" />
      <rect className="scene-ink" x="448" y="404" width="32" height="9" rx="2" />
    </g>

    {/* 02 — Sayfa yığını ve ciltli kitap */}
    <g data-part="stack" {...partAttrs('stack', initial.stack)}>
      {[-2.4, 1.6, -0.8, 0].map(angle => <rect key={angle} className="scene-sheet" x="232" y="98" width="176" height="256" transform={`rotate(${angle} 320 226)`} />)}
      {[0, 1, 2, 3, 4, 5].map(index => <rect key={index} className="scene-bar" x="252" y={130 + index * 22} width={[136, 120, 140, 96, 132, 70][index]} height="5" rx="2.5" />)}
    </g>

    <g data-part="book" {...partAttrs('book', initial.book)}>
      <rect className="scene-paper-edge scene-outline" x={BOOK.x + 6} y={BOOK.y + 6} width={BOOK.width} height={BOOK.height} rx="3" />
      <rect className="scene-cover scene-outline" x={BOOK.x} y={BOOK.y} width={BOOK.width} height={BOOK.height} rx="3" />
      <rect className="scene-ink" x={BOOK.x} y={BOOK.y} width="16" height={BOOK.height} />
      <text className="scene-label" x="258" y="134" fontSize="18">İLK KİTAP</text>
      {['Her şey', 'bir cümleyle', 'başlar.'].map((line, index) => <text key={line} className="scene-title" x="258" y={176 + index * 28} fontSize="20">{line}</text>)}
      <rect className="scene-accent" x="258" y="250" width="56" height="4" />
      <text className="scene-label" x="258" y="340" fontSize="18">Betik</text>
      <path className="scene-accent" d="M384 356 V384 L388 379 L392 384 V356 Z" />
      <g data-part="publishStamp" {...partAttrs('publishStamp', initial.publishStamp)}>
        <g transform="rotate(-6 350 300)">
          <rect className="scene-stamp" x="302" y="283" width="96" height="34" rx="3" />
          <text className="scene-stamp-text" x="350" y="306" fontSize="18" textAnchor="middle">YAYINDA</text>
        </g>
      </g>
    </g>

    {READER_Y.map((top, index) => <g key={top} data-part="readers" {...partAttrs('readers', initial.readers[index])}>
      <rect className="scene-slip" x="444" y={top} width="150" height="52" rx="3" />
      <g transform={`translate(468 ${top + 26})`}>{READER_ICONS[index]}</g>
      <rect className="scene-bar" x="492" y={top + 17} width={[78, 66, 84][index]} height="6" rx="3" />
      <rect className="scene-bar" x="492" y={top + 30} width={[52, 60, 44][index]} height="6" rx="3" />
    </g>)}

    {/* 03 — Destek makbuzu */}
    <g data-part="receipt" {...partAttrs('receipt', initial.receipt)}>
      <path className="scene-slip" d={RECEIPT_EDGE} />
      <text className="scene-label" x="58" y="176" fontSize="18">OKURLARIN</text>
      <text className="scene-label" x="58" y="198" fontSize="18">DESTEĞİ</text>
      <line className="scene-dash" x1="58" y1="212" x2="186" y2="212" />
      <rect className="scene-paper-edge" x="58" y="226" width="128" height="10" rx="2" />
      <rect data-meter className="scene-accent" x="58" y="226" width="128" height="10" rx="2" {...meterAttrs(initial.meter)} />
      <text data-percent className="scene-percent" x="186" y="274" fontSize="30" textAnchor="end">{`%${initial.percent}`}</text>
      <line className="scene-dash" x1="58" y1="288" x2="186" y2="288" />
      <g data-part="successStamp" {...partAttrs('successStamp', initial.successStamp)}>
        <g transform="rotate(-6 122 322)">
          <rect className="scene-stamp" x="56" y="298" width="132" height="48" rx="3" />
          <text className="scene-stamp-text" x="122" y="318" fontSize="18" textAnchor="middle">HEDEFE</text>
          <text className="scene-stamp-text" x="122" y="338" fontSize="18" textAnchor="middle">ULAŞILDI</text>
        </g>
      </g>
    </g>
    {/* 04 — Raf */}
    <g data-part="shelf" {...partAttrs('shelf', initial.shelf)}>
      <rect className="scene-wood scene-outline" x="112" y="120" width="416" height="12" />
      <rect className="scene-wood scene-outline" x="112" y="120" width="12" height="294" />
      <rect className="scene-wood scene-outline" x="516" y="120" width="12" height="294" />
      {SHELF_BOOKS.map(([x, width, height, tone]) => <g key={x}>
        <rect className={`scene-spine scene-spine-${tone} scene-outline`} x={x} y={360 - height} width={width} height={height} />
        <rect className="scene-band" x={x + 4} y={360 - height + 14} width={width - 8} height="3" />
        <rect className="scene-band" x={x + 4} y={342} width={width - 8} height="3" />
      </g>)}
      <rect className="scene-wood scene-outline" x="124" y="360" width="392" height="12" />
      <rect className="scene-wood scene-outline" x="112" y="402" width="416" height="12" />
    </g>
    <g data-part="spine" {...partAttrs('spine', initial.spine)}>
      <rect className="scene-ink" x={SLOT.x} y={SLOT.y} width={SLOT.width} height={SLOT.height} />
      <rect className="scene-paper-raised" x={SLOT.x + 7} y={SLOT.y + 22} width={SLOT.width - 14} height="46" />
      <rect className="scene-accent" x={SLOT.x + 7} y={SLOT.y + 78} width={SLOT.width - 14} height="3" />
      <path className="scene-accent" d={`M${SLOT.x + 22} 360 V392 L${SLOT.x + 25} 388 L${SLOT.x + 28} 392 V360 Z`} />
    </g>
  </svg>;
}
