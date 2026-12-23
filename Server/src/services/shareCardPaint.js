// Draws the cover and the texts of a shared item onto an empty scene photo.
//
// This file exists twice and both copies must stay identical, because the web app
// and the server are deployed from their own folders:
//   Client/src/utils/shareCardPaint.js       images prepared in the browser
//   Server/src/services/shareCardPaint.js    link previews prepared on the server
// Server/tests/sharePreview.test.js fails when they differ.
//
// Every number below was measured on the scene photos; when a photo is replaced,
// its numbers must be measured again.

export const PREVIEW_FORMAT = { id: 'onizleme', width: 1200, height: 630 };
export const SHARE_FORMATS = [
  { id: 'story', label: 'Story / Durum', width: 1080, height: 1920 },
  { id: 'gonderi', label: 'Gönderi', width: 1080, height: 1350 },
];

const INK = '#1f1b16', SOFT = '#3a342c', MUTED = '#5e574d', PAPER = '#fbf8f2';
// The server registers each weight and letter set under its own name; browsers skip those names.
const fontOf = (weight, size) => `${weight} ${size}px "Betik ${weight}", "Betik ${weight} Ext", "Courier Prime", "Courier New", monospace`;
// The chapter page is set in the reader's own serif, like a printed book.
const bookFont = size => `400 ${size}px "Betik Literata", "Betik Literata Ext", Literata, Georgia, serif`;
const MIN_REVIEW = 34;

const heading = (text, sizes, lines = 3) => ({ text, sizes, lines, weight: 700, color: INK, leading: 1.12 });
const line = (text, size = 32, color = SOFT, lines = 1) => ({ text, sizes: [size], lines, weight: 400, color, leading: 1.3 });
const passage = (text, sizes) => ({ text, sizes, lines: Infinity, weight: 400, color: INK, leading: 1.42 });
const at = name => (name ? `@${name}` : '');

// box: [x, y, width, height]. `valign` keeps a block at the bottom of its box.
// `logo` is [x, y, height] of the full BETİK logo; stories keep it below the
// strip that apps cover at the top, and a dark scene adds the letter colour. Where it has no room, `mark` places the emblem alone.
// `stats` is { box, columns, size }: the counts stand at the bottom of that box.
const SCENES = {
  kitap: {
    story: { cover: [105, 392, 559, 903], radius: 14, text: [272, 1352, 728, 262], logo: [105, 234, 132], stats: { box: [722, 392, 300, 903], columns: 1, size: 60 } },
    gonderi: { cover: [105, 116, 559, 891], radius: 14, text: [272, 1052, 728, 262], logo: [722, 112, 116], stats: { box: [722, 300, 300, 707], columns: 1, size: 56 } },
    onizleme: { cover: [127, 70, 279, 431], radius: 7, text: [480, 70, 630, 431], valign: 'middle', lines: 4, mark: [1088, 505, 56] },
    blocks: (card, box) => [{ box: box.text, valign: box.valign, items: [heading(card.heading, [64, 56, 48, 42], box.lines), line(card.byline, 36), line(card.detail, 32, MUTED)] }],
  },
  basili: {
    story: { cover: [250, 391, 583, 904], text: [160, 1420, 760, 200], logo: [250, 234, 132] },
    gonderi: { cover: [270, 169, 541, 821], text: [160, 1100, 760, 214], logo: [270, 28, 106] },
    onizleme: { cover: [154, 62, 314, 462], text: [530, 150, 590, 336], align: 'left', valign: 'bottom', lines: 4, mark: [1088, 62, 56] },
    blocks: (card, box) => [{ box: box.text, align: box.align || 'center', valign: box.valign, items: [
      heading(card.heading, [56, 48, 42, 38], box.lines || 2), line(card.byline, 34),
      card.rating ? { rating: card.rating, size: 38, label: at(card.username) } : line(card.detail, 31, MUTED),
    ] }],
  },
  'basili-yorum': {
    story: { cover: [142, 499, 282, 417], title: [480, 499, 500, 390], review: [100, 1010, 880, 530], foot: [100, 1562, 880, 50], logo: [142, 330, 136] },
    gonderi: { cover: [142, 214, 282, 415], title: [480, 214, 500, 390], review: [100, 722, 880, 500], foot: [100, 1254, 880, 50], logo: [142, 66, 112] },
    blocks: (card, box) => [
      { box: box.title, valign: 'bottom', items: [heading(card.heading, [56, 48, 42, 36], 4), line(card.byline, 30, SOFT, 2)] },
      { box: box.review, items: [card.rating && { rating: card.rating, size: 54 }, passage(card.review, [52, 46, 40, 36, MIN_REVIEW])] },
      { box: box.foot, items: [line(at(card.username), 32)] },
    ],
  },
  // `page`: the text column of the open page. `head` is the baseline of the running head,
  // `title` the box of the chapter title, `bottom` the last baseline a line may stand on.
  bolum: {
    story: { page: { left: 266, width: 572, head: 474, title: [286, 716, 532, 190], bottom: 1456, size: 23 }, logo: [203, 234, 132] },
    gonderi: { page: { left: 266, width: 572, head: 198, title: [286, 440, 532, 190], bottom: 1180, size: 23 }, logo: [203, 1262, 74] },
    onizleme: { page: { left: 424, width: 566, head: 142, title: [434, 178, 546, 100], titleSizes: [44, 38, 32], body: 400, bottom: 640, size: 23 }, mark: [1118, 526, 64] },
    blocks: () => [],
  },
  // `highlight`: the quote and its author stand in the middle of `box`, the source at the bottom of `foot`.
  alinti: {
    story: { highlight: { box: [130, 430, 820, 1000], sizes: [76, 68, 60, 54, 48, 42, 37, 33, 30] }, foot: [130, 1450, 820, 130], logo: [380, 234, 132] },
    gonderi: { highlight: { box: [130, 220, 820, 870], sizes: [72, 64, 57, 50, 44, 38, 33, 30] }, foot: [130, 1130, 820, 130], logo: [405, 70, 112] },
    onizleme: { highlight: { box: [110, 56, 980, 410], sizes: [56, 50, 44, 38, 33, 30] }, foot: [200, 486, 800, 92], mark: [1100, 514, 64] },
    blocks: (card, box) => [{ box: box.foot, align: 'center', valign: 'bottom', items: [
      line([card.heading, card.detail].filter(Boolean).join(', '), 30, SOFT, 2), line(at(card.username), 28),
    ].map(item => item.text && { ...item, serif: true }) }],
  },
  spoiler: {
    story: { note: [205, 850, 560, 270], foot: [205, 1330, 490, 150], logo: [118, 234, 132, PAPER] },
    gonderi: { note: [205, 570, 560, 260], foot: [205, 1020, 490, 150] },
    onizleme: { note: [350, 345, 440, 190], foot: [882, 250, 290, 250], mark: [882, 520, 56] },
    blocks: (card, box) => [
      { box: box.note, valign: 'middle', items: [heading('Bu alıntı spoiler içeriyor', [60, 50])] },
      { box: box.foot, valign: 'bottom', items: [{ ...line(card.heading, 32, INK, 2), weight: 700 }, line(card.byline, 32)] },
    ],
    mark: true, markInset: 320,
  },
  profil: {
    story: { avatar: [231, 514, 307, 312], text: [227, 872, 626, 290], logo: [150, 276, 132], stats: { box: [227, 1180, 626, 236], columns: 3, size: 43 } },
    gonderi: { avatar: [231, 238, 307, 311], text: [227, 594, 626, 290], logo: [150, 28, 106], stats: { box: [227, 902, 626, 236], columns: 3, size: 43 } },
    onizleme: { avatar: [259, 190, 249, 251], text: [560, 182, 400, 330], mark: [257, 484, 56] },
    blocks: (card, box) => [{ box: box.text, items: [heading(card.heading, [66, 58, 50, 44, 38]), line(at(card.username), 34, MUTED), { ...line(card.text, 32, SOFT, card.stats?.length ? 3 : 6), before: 24, leading: 1.4 }] }],
  },
  'gizli-profil': {
    story: { text: [260, 860, 560, 330] },
    gonderi: { text: [260, 590, 560, 330] },
    onizleme: { text: [250, 240, 700, 100] },
    blocks: (card, box) => [{ box: box.text, align: 'center', items: [heading(card.heading, [64])] }],
    centerMark: true,
  },
  oda: {
    story: { text: [262, 740, 570, 640], foot: [262, 1425, 480, 145], logo: [150, 234, 132] },
    gonderi: { text: [262, 640, 570, 460], foot: [262, 1145, 480, 145] },
    onizleme: { text: [80, 112, 690, 300], foot: [80, 446, 610, 99], mark: [739, 489, 56] },
    blocks: (card, box) => [
      { box: box.text, items: [heading(card.heading, [76, 66, 56, 48, 42], 5), { ...line(card.text, 34, SOFT, 6), before: 28, leading: 1.4 }] },
      { box: box.foot, valign: 'bottom', items: [{ ...line(card.byline, 32, INK), weight: 700 }, line(card.detail, 30, MUTED, 2)] },
    ],
    mark: true, markInset: 248,
  },
};

export const isShareScene = scene => Object.hasOwn(SCENES, scene);

/** A printed book switches to the review scene only when the reader adds a review. */
export function shareCardFor(card, { reading, addRating, addReview, username } = {}) {
  if (card.scene !== 'basili' || !reading || (!addRating && !addReview)) return card;
  const review = addReview ? (reading.review || '').replace(/\s+/g, ' ').trim() : '';
  return { ...card, scene: review ? 'basili-yorum' : 'basili', username, review, rating: addRating ? reading.rating : 0 };
}

/** Lines of one paragraph; the first may be indented. `last` marks the line that is not justified. */
export function wrapParagraph(measure, text, width, indent = 0) {
  const lines = [];
  let words = [];
  const room = () => width - (lines.length ? 0 : indent);
  const close = last => { if (words.length) lines.push({ words, indent: lines.length ? 0 : indent, last }); words = []; };
  for (const word of String(text).split(/\s+/).filter(Boolean).flatMap(value => (measure(value) > width - indent ? wrapText(measure, value, width - indent).lines : [value]))) {
    if (words.length && measure([...words, word].join(' ')) > room()) close(false);
    words.push(word);
  }
  close(true);
  return lines;
}

const setFont = (ctx, item, size) => { ctx.font = item.serif ? bookFont(size) : fontOf(item.weight, size); };

/** Wraps at spaces; `broken` reports a word that had to be cut because it is wider than the box. */
export function wrapText(measure, text, width) {
  const lines = [];
  let current = '', broken = false;
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    if (current && measure(`${current} ${word}`) <= width) { current += ` ${word}`; continue; }
    if (current) lines.push(current);
    while (measure(word) > width) {
      broken = true;
      const letters = Array.from(word);
      let count = letters.length - 1;
      while (count > 1 && measure(letters.slice(0, count).join('')) > width) count -= 1;
      lines.push(letters.slice(0, count).join(''));
      word = letters.slice(count).join('');
    }
    current = word;
  }
  if (current) lines.push(current);
  return { lines, broken };
}

/** Shortens the last allowed line at a whole word and closes it with an ellipsis. */
export function clampLines(measure, lines, limit, width) {
  if (lines.length <= limit) return lines;
  const kept = lines.slice(0, Math.max(1, limit));
  let last = kept[kept.length - 1];
  while (last.includes(' ') && measure(`${last}…`) > width) last = last.slice(0, last.lastIndexOf(' '));
  while (last.length > 1 && measure(`${last}…`) > width) last = last.slice(0, -1);
  kept[kept.length - 1] = `${last.replace(/[\s,;:.–—-]+$/, '')}…`;
  return kept;
}

function layoutItem(ctx, item, size, width) {
  if (item.rating) return { item, height: item.size * 1.25, lines: [] };
  setFont(ctx, item, size);
  const measure = value => ctx.measureText(value).width;
  const { lines, broken } = wrapText(measure, item.text, width);
  const kept = clampLines(measure, lines, item.lines, width);
  return { item, size, lines: kept, height: kept.length * size * item.leading, tight: broken || kept.length < lines.length };
}

function layoutRows(ctx, items, step, width) {
  return items.map((item, index) => {
    const previous = items[index - 1];
    const gap = previous && (previous.weight === 700 || previous.rating) ? 14 : 4;
    return { ...layoutItem(ctx, item, item.sizes?.[Math.min(step, item.sizes.length - 1)], width), before: previous ? item.before ?? gap : 0 };
  });
}

/** Uses the largest size at which the whole block fits; the smallest size is cut with an ellipsis. */
function layoutBlock(ctx, block) {
  const [, , width, height] = block.box;
  const items = block.items.filter(item => item && (item.rating || item.text));
  const steps = Math.max(1, ...items.map(item => item.sizes?.length || 1));
  let rows, total;
  for (let step = 0; step < steps; step += 1) {
    rows = layoutRows(ctx, items, step, width);
    total = rows.reduce((sum, row) => sum + row.before + row.height, 0);
    if (total <= height && !rows.some(row => row.tight && row.item.sizes.length > 1)) return { rows, total };
  }
  if (total > height) {
    // The row with the most lines (the quote, review or title) gives way.
    const row = rows.reduce((longest, candidate) => (candidate.lines.length > longest.lines.length ? candidate : longest));
    const lineHeight = row.size * row.item.leading;
    setFont(ctx, row.item, row.size);
    const limit = Math.max(1, row.lines.length - Math.ceil((total - height) / lineHeight));
    row.lines = clampLines(value => ctx.measureText(value).width, row.lines, limit, width);
    total -= row.height; row.height = row.lines.length * lineHeight; total += row.height;
  }
  return { rows, total };
}

function traceStar(ctx, cx, cy, radius) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + i * Math.PI / 5, reach = i % 2 ? radius * 0.42 : radius;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach);
  }
  ctx.closePath();
}

function drawRating(ctx, item, x, y, width, align) {
  const { size } = item, gap = size * 0.16, starsWidth = size * 5 + gap * 4;
  ctx.font = fontOf(400, Math.round(size * 0.8));
  const labelWidth = item.label ? ctx.measureText(item.label).width + size * 0.5 : 0;
  const left = align === 'center' ? x + (width - starsWidth - labelWidth) / 2 : x;
  const cy = y + item.size * 0.62;
  ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, size * 0.05); ctx.lineJoin = 'round';
  for (let i = 0; i < 5; i += 1) {
    const cx = left + size / 2 + i * (size + gap), share = Math.min(1, Math.max(0, item.rating - i));
    if (share) {
      ctx.save(); ctx.beginPath(); ctx.rect(cx - size / 2, cy - size, size * share, size * 2); ctx.clip(); traceStar(ctx, cx, cy, size / 2); ctx.fill(); ctx.restore();
    }
    traceStar(ctx, cx, cy, size / 2); ctx.stroke();
  }
  if (item.label) { ctx.textAlign = 'left'; ctx.fillText(item.label, left + starsWidth + size * 0.5, cy + size * 0.24); }
}

function drawBlock(ctx, block) {
  const [x, y, width, height] = block.box;
  const { rows, total } = layoutBlock(ctx, block);
  let top = y + (block.valign === 'bottom' ? height - total : block.valign === 'middle' ? (height - total) / 2 : 0);
  for (const row of rows) {
    top += row.before;
    if (row.item.rating) drawRating(ctx, row.item, x, top, width, block.align);
    else {
      setFont(ctx, row.item, row.size);
      ctx.fillStyle = row.item.color; ctx.textAlign = block.align || 'left'; ctx.textBaseline = 'alphabetic';
      const lineHeight = row.size * row.item.leading;
      const left = block.align === 'center' ? x + width / 2 : x;
      let baseline = top + lineHeight / 2 + row.size * 0.3;
      for (const text of row.lines) { ctx.fillText(text, left, baseline); baseline += lineHeight; }
    }
    top += row.height;
  }
  return top;
}

function drawJustified(ctx, { words, indent, last }, x, y, width, size) {
  const text = words.join(' '), left = x + indent, spare = width - indent - ctx.measureText(text).width;
  const extra = words.length > 1 ? spare / (words.length - 1) : 0;
  // A short line would be torn apart; a printed page leaves it ragged as well.
  if (last || extra > size * 1.4) { ctx.fillText(text, left, y); return; }
  let at = left;
  for (const word of words) { ctx.fillText(word, at, y); at += ctx.measureText(`${word} `).width + extra; }
}

/** One page of a printed book: running head, chapter title and as much of the text as the page holds. */
function drawBookPage(ctx, card, page) {
  const { left, width, head, size } = page, measure = value => ctx.measureText(value).width;
  ctx.textBaseline = 'alphabetic';
  ctx.font = bookFont(22); ctx.fillStyle = MUTED;
  // Author on the left, book on the right; a short author name leaves its room to the title.
  const one = (value, room) => clampLines(measure, wrapText(measure, value || '', room).lines, 1, room)[0] || '';
  const author = one(card.byline, width * 0.45);
  ctx.textAlign = 'left'; ctx.fillText(author, left, head);
  ctx.textAlign = 'right'; ctx.fillText(one(card.detail, width - measure(author) - 28), left + width, head);
  ctx.fillRect(left, head + 15, width, 1);

  const [tx, ty, tw, th] = page.title, sizes = page.titleSizes || [54, 46, 40, 34];
  let lines, titleSize;
  for (titleSize of sizes) {
    ctx.font = bookFont(titleSize);
    const wrapped = wrapText(measure, card.heading, tw);
    lines = wrapped.lines;
    if (!wrapped.broken && lines.length * titleSize * 1.22 <= th) break;
  }
  lines = clampLines(measure, lines, Math.floor(th / (titleSize * 1.22)), tw);
  ctx.textAlign = 'center'; ctx.fillStyle = INK;
  let y = ty + titleSize;
  for (const text of lines) { ctx.fillText(text, tx + tw / 2, y); y += titleSize * 1.22; }

  ctx.font = bookFont(size); ctx.textAlign = 'left'; ctx.fillStyle = SOFT;
  const leading = size * 1.58;
  y = page.body || y + size * 1.6;
  const paragraphs = String(card.text || '').split('\n').filter(Boolean);
  for (const [index, paragraph] of paragraphs.entries()) {
    for (const row of wrapParagraph(measure, paragraph, width, index ? size * 1.3 : 0)) {
      if (y > page.bottom) return;
      drawJustified(ctx, row, left, y, width, size);
      y += leading;
    }
  }
}

/** The quote as a reader marked it in the book: one highlighter stroke under each line, then the author. */
function drawHighlightedQuote(ctx, card, { box: [x, y, width, height], sizes }) {
  const measure = value => ctx.measureText(value).width, centre = x + width / 2;
  // The author's own outer quotation marks would double the ones added here.
  const words = String(card.text || '').trim().replace(/^["“”«]([^"“”«»]*)["“”»]$/, '$1');
  let size, lines, leading, byline;
  for (size of sizes) {
    leading = size * 1.5; byline = Math.max(30, Math.round(size * 0.64));
    ctx.font = bookFont(size);
    const wrapped = wrapText(measure, `“${words}”`, width);
    lines = wrapped.lines;
    if (!wrapped.broken && lines.length * leading + (card.byline ? byline * 2.4 : 0) <= height) break;
  }
  const signature = card.byline ? byline * 2.4 : 0, limit = Math.floor((height - signature) / leading);
  if (lines.length > limit) { lines = clampLines(measure, lines, limit, width - size); lines[lines.length - 1] += '”'; }
  else {
    // Narrower lines of even length, so that no single word is left on the last one.
    for (let room = width - 20; room > width * 0.5; room -= 20) {
      const even = wrapText(measure, lines.join(' '), room);
      if (even.broken || even.lines.length > lines.length) break;
      lines = even.lines;
    }
  }
  const top = y + (height - lines.length * leading - signature) / 2;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  lines.forEach((text, index) => {
    const half = measure(text) / 2 + size * 0.16, base = top + index * leading + size * 1.08;
    // A hand never draws the same stroke twice; the offsets are fixed so an image always comes out the same.
    const left = centre - half - [0, 5, 2, 7][index % 4], right = centre + half + [3, 0, 6, 2][index % 4], tilt = [2, -1, 1, -2][index % 4];
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#fffb12';
    ctx.beginPath(); ctx.moveTo(left, base - size * 0.86 + tilt); ctx.lineTo(right, base - size * 0.86 - tilt);
    ctx.lineTo(right - 2, base + size * 0.33 - tilt); ctx.lineTo(left + 2, base + size * 0.33 + tilt); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = INK; ctx.fillText(text, centre, base);
  });
  if (!card.byline) return;
  ctx.font = bookFont(byline); ctx.fillStyle = INK;
  ctx.fillText(clampLines(measure, wrapText(measure, `— ${card.byline}`, width).lines, 1, width)[0], centre, top + lines.length * leading + byline * 1.7);
}

function drawStats(ctx, stats, { box: [x, y, width, height], columns, size }) {
  const rows = Math.ceil(stats.length / columns), small = Math.round(size * 0.4 + 6), row = size * 2.05, cell = width / columns;
  const top = y + height - rows * row + size * 0.45;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  if (columns > 1) { ctx.fillStyle = '#d9cfbb'; ctx.fillRect(x, top - size * 0.75, width, 2); }
  stats.forEach(({ value, label }, index) => {
    const left = x + (index % columns) * cell, base = top + Math.floor(index / columns) * row + size * 0.75;
    ctx.font = fontOf(700, size); ctx.fillStyle = INK; ctx.fillText(value, left, base);
    ctx.font = fontOf(400, small); ctx.fillStyle = MUTED; ctx.fillText(label, left, base + small * 1.35);
  });
}

// The shapes of public/images/logo/betik-yazi.svg; an SVG image without a size cannot be drawn in every browser.
// The first letter with its ribbon is also the emblem (betik-amblem.svg).
const LOGO_RIBBON = 'M324.23,639.39l-.28,92.46c0,1.76-2.2,2.64-3.51,1.41l-37.48-35.22c-.79-.74-2.06-.75-2.86-.02l-38.82,35.38c-1.31,1.2-3.49.3-3.49-1.44v-92.58h86.44Z';
const LOGO_B = 'M502.05,413.99l-.63-160.81-28.02-43.63H206l28.05,43.63v347.77l-28.05,44.25h267.85l28.2-44.25v-108.44l-28.04-36.16,28.04-42.37ZM407.32,408.99l-39.27,47.37,39.27,47.37v34.27l-39.27,42.39-39.27-42.39v-34.27l39.27-47.37-39.27-47.37v-92.24l38.65-43.01,39.89,43.63v91.62Z';
const LOGO_LETTERS = 'M785.62,209.14l28.01,44.2-.38,131.96h-66.61l-25.63-39.82v-29.26l-40.22-42.33-40.23,42.33v92.21h80.45l28.01,38.87-28.01,39.86h-80.45v50.46l40.23,43.4,39.75-43.51v-22.67l26.48-.02h66.61v85.91l-28.01,44.2h-211.67l-28.01-44.2v-113.31l-28.02-31.12,28.02-31.13v-171.82l28.01-44.2h211.67ZM1179.17,209.06l32.37,36.11v140.08h-57.89l-35.49-39.11v-30.37l-42.33-41.96.62,151.28,28.01,31.13-28.63,31.12.62,113.31,27.39,44.2h-147.54l25.52-44.2-.62-113.31-27.39-31.75,28.01-30.51v-151.28l-36.11,42.22v29.37l-36.11,39.84h-57.28v-132.15l28.15-44.03h298.69ZM1385.15,209.14l-28.02,44.2v171.82l28.02,31.13-28.02,31.12v113.31l28.02,44.2h-150.66l28.02-44.2v-113.31l-28.02-31.12,28.02-31.13v-171.82l-28.02-44.2h150.66ZM1365.85,153.11l-24.28,24.28h-62.88l-24.28-24.28,56.03-56.03,55.41,56.03ZM1716.33,600.73L1744.34,644.93L1688.4,644.81L1688.32,644.93L1621.71,644.93L1621.71,514.81L1593.69,487.42L1543.26,487.42L1543.26,644.93L1420.62,644.93L1448.64,600.72L1448.64,487.42L1420.62,456.3L1448.64,425.17L1448.64,253.34L1420.62,209.14L1543.26,209.14L1543.26,425.17L1621.71,345.48L1621.71,209.14L1639.37,209.14L1639.26,209.08L1744.34,208.85L1716.32,253.06L1716.06,252.91L1716.33,253.34L1716.33,357.31L1645.36,431.39L1716.33,503.61L1716.33,600.73Z';
function drawLogoShapes(ctx, x, y, scale, [left, top], letters, Path, color = INK) {
  ctx.save(); ctx.translate(x - left * scale, y - top * scale); ctx.scale(scale, scale);
  ctx.fillStyle = '#ff4f23'; ctx.fill(new Path(LOGO_RIBBON));
  ctx.fillStyle = color; for (const shape of letters) ctx.fill(new Path(shape));
  ctx.restore();
}
const MARK_HEIGHT = 523.4, LOGO_HEIGHT = 636;
const markWidth = height => height * 296 / MARK_HEIGHT;
/** The emblem alone. */
function drawMark(ctx, x, y, height, Path) {
  drawLogoShapes(ctx, x, y, height / MARK_HEIGHT, [206, 209.5], [LOGO_B], Path);
}
/** The full BETİK logo, as in the site's navigation bar; about 2.4 times as wide as it is high. */
function drawLogo(ctx, [x, y, height, color], Path) {
  drawLogoShapes(ctx, x, y, height / LOGO_HEIGHT, [206, 97], [LOGO_B, LOGO_LETTERS], Path, color);
}

function fillBox(ctx, image, [x, y, width, height]) {
  const scale = Math.max(width / image.width, height / image.height);
  ctx.drawImage(image, x + (width - image.width * scale) / 2, y + (height - image.height * scale) / 2, image.width * scale, image.height * scale);
}

function drawCover(ctx, scene, cover, box, radius = 0, card) {
  const [x, y, width, height] = box;
  if (!cover) {
    // No usable cover: the blank cover carries the title, like a plain edition.
    const pad = width * 0.14;
    drawBlock(ctx, { box: [x + pad, y + height * 0.16, width - pad * 1.6, height * 0.6], items: [
      heading(card.heading, [62, 52, 44, 36, 28, 22].map(size => Math.round(size * width / 560)), 6), line(card.byline, Math.round(30 * width / 560), SOFT, 2),
    ] });
    return;
  }
  ctx.save(); ctx.beginPath();
  if (radius && ctx.roundRect) ctx.roundRect(x, y, width, height, [0, radius, radius, 0]); else ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = PAPER; ctx.fillRect(x, y, width, height);
  fillBox(ctx, cover, box);
  // The photo's own light and hinge fall over the cover, so it reads as printed on the book.
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(scene, x, y, width, height, x, y, width, height);
  ctx.restore();
}

function drawAvatar(ctx, avatar, box, name) {
  const [x, y, width, height] = box;
  if (avatar) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, width, height); ctx.clip(); fillBox(ctx, avatar, box); ctx.restore(); return; }
  const initials = String(name).split(/\s+/).filter(Boolean).slice(0, 2).map(word => Array.from(word)[0].toLocaleUpperCase('tr-TR')).join('');
  ctx.font = fontOf(700, Math.round(height * 0.42)); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(initials, x + width / 2, y + height * 0.64);
}

/** `images`: { scene, picture }. `Path` is Path2D, which has no global name on the server. */
export function paintShareCard(ctx, card, format, images, Path) {
  const scene = SCENES[card.scene], box = scene[format.id];
  ctx.drawImage(images.scene, 0, 0, format.width, format.height);
  if (box.cover) drawCover(ctx, images.scene, images.picture, box.cover, box.radius, card);
  if (box.avatar) drawAvatar(ctx, images.picture, box.avatar, card.heading);
  let bottom = 0;
  for (const block of scene.blocks(card, box)) bottom = drawBlock(ctx, block);
  if (box.highlight) drawHighlightedQuote(ctx, card, box.highlight);
  if (box.page) drawBookPage(ctx, card, box.page);
  if (box.stats && card.stats?.length) drawStats(ctx, card.stats, box.stats);
  if (scene.centerMark) drawMark(ctx, (format.width - markWidth(96)) / 2, bottom + 36, 96, Path);
  if (box.logo) drawLogo(ctx, box.logo, Path);
  else if (box.mark) drawMark(ctx, ...box.mark, Path);
  else if (scene.mark) {
    const foot = box.foot || box.text;
    drawMark(ctx, format.width - (scene.markInset || 100) - markWidth(56), foot[1] + foot[3] - 56, 56, Path);
  }
}
