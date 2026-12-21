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
const MIN_REVIEW = 34;

const heading = (text, sizes, lines = 3) => ({ text, sizes, lines, weight: 700, color: INK, leading: 1.12 });
const line = (text, size = 32, color = SOFT, lines = 1) => ({ text, sizes: [size], lines, weight: 400, color, leading: 1.3 });
const passage = (text, sizes) => ({ text, sizes, lines: Infinity, weight: 400, color: INK, leading: 1.42 });
const at = name => (name ? `@${name}` : '');

// box: [x, y, width, height]. `valign` keeps a block at the bottom of its box.
// `mark` places the logo by hand; otherwise it stands at the end of the last text.
const SCENES = {
  kitap: {
    story: { cover: [105, 392, 559, 903], radius: 14, text: [272, 1352, 728, 262], foot: [272, 1352, 728, 254] },
    gonderi: { cover: [105, 116, 559, 891], radius: 14, text: [272, 1052, 728, 262], foot: [272, 1052, 728, 254] },
    onizleme: { cover: [127, 70, 279, 431], radius: 7, text: [480, 70, 630, 431], valign: 'middle', lines: 4, mark: [1088, 505, 56] },
    blocks: (card, box) => [{ box: box.text, valign: box.valign, items: [heading(card.heading, [64, 56, 48, 42], box.lines), line(card.byline, 36), line(card.detail, 32, MUTED)] }],
    mark: true, markInset: 80,
  },
  basili: {
    story: { cover: [250, 391, 583, 904], text: [160, 1420, 760, 200] },
    gonderi: { cover: [270, 169, 541, 821], text: [160, 1100, 760, 214] },
    onizleme: { cover: [154, 62, 314, 462], text: [530, 150, 590, 336], align: 'left', valign: 'bottom', lines: 4, mark: [1088, 62, 56] },
    blocks: (card, box) => [{ box: box.text, align: box.align || 'center', valign: box.valign, items: [
      heading(card.heading, [56, 48, 42, 38], box.lines || 2), line(card.byline, 34),
      card.rating ? { rating: card.rating, size: 38, label: at(card.username) } : line(card.detail, 31, MUTED),
    ] }],
    mark: true,
  },
  'basili-yorum': {
    story: { cover: [142, 499, 282, 417], title: [480, 499, 500, 390], review: [100, 1010, 880, 530], foot: [100, 1562, 880, 50] },
    gonderi: { cover: [142, 214, 282, 415], title: [480, 214, 500, 390], review: [100, 722, 880, 500], foot: [100, 1254, 880, 50] },
    blocks: (card, box) => [
      { box: box.title, valign: 'bottom', items: [heading(card.heading, [56, 48, 42, 36], 4), line(card.byline, 30, SOFT, 2)] },
      { box: box.review, items: [card.rating && { rating: card.rating, size: 54 }, passage(card.review, [52, 46, 40, 36, MIN_REVIEW])] },
      { box: box.foot, items: [line(at(card.username), 32)] },
    ],
    mark: true,
  },
  bolum: {
    story: { number: [262, 612, 480, 60], title: [262, 730, 580, 560], foot: [262, 1360, 500, 120] },
    gonderi: { number: [262, 336, 480, 60], title: [262, 450, 580, 560], foot: [262, 1080, 500, 120] },
    onizleme: { number: [430, 130, 450, 50], title: [430, 200, 465, 235], foot: [430, 446, 480, 146], mark: [958, 534, 56] },
    blocks: (card, box) => [
      { box: box.number, valign: 'middle', items: [line(card.detail, 36, MUTED)] },
      { box: box.title, items: [heading(card.heading, [84, 72, 62, 54, 46, 40], 6)] },
      { box: box.foot, valign: 'bottom', items: [{ ...line(card.text, 32, INK, 2), weight: 700 }, line(card.byline, 32)] },
    ],
    mark: true, markInset: 230,
  },
  alinti: {
    story: { quote: [205, 480, 555, 790], foot: [205, 1290, 500, 190], lineX: 160 },
    gonderi: { quote: [205, 215, 555, 750], foot: [205, 982, 500, 188], lineX: 160 },
    onizleme: { quote: [205, 112, 490, 460], foot: [862, 180, 300, 320], lines: 4, lineX: 160, mark: [862, 520, 56] },
    blocks: (card, box) => [
      { box: box.quote, pencil: box.lineX, items: [passage(card.text, [60, 52, 46, 40, 36, 32, 30])] },
      { box: box.foot, valign: 'bottom', items: [
        { ...line(card.heading, 32, INK, box.lines), weight: 700 },
        // The narrow facing page of the preview gives each its own line.
        ...(box.lines ? [line(card.byline, 30, SOFT, 2), line(card.detail, 30, SOFT, 2)] : [line([card.byline, card.detail].filter(Boolean).join(', '), 30, SOFT, 2)]),
        line(at(card.username), 30, MUTED),
      ] },
    ],
    mark: true, markInset: 320,
  },
  spoiler: {
    story: { note: [205, 850, 560, 270], foot: [205, 1330, 490, 150] },
    gonderi: { note: [205, 570, 560, 260], foot: [205, 1020, 490, 150] },
    onizleme: { note: [350, 345, 440, 190], foot: [882, 250, 290, 250], mark: [882, 520, 56] },
    blocks: (card, box) => [
      { box: box.note, valign: 'middle', items: [heading('Bu alıntı spoiler içeriyor', [60, 50])] },
      { box: box.foot, valign: 'bottom', items: [{ ...line(card.heading, 32, INK, 2), weight: 700 }, line(card.byline, 32)] },
    ],
    mark: true, markInset: 320,
  },
  profil: {
    story: { avatar: [231, 514, 307, 312], text: [227, 890, 626, 520] },
    gonderi: { avatar: [231, 238, 307, 311], text: [227, 612, 626, 510] },
    onizleme: { avatar: [259, 190, 249, 251], text: [560, 182, 400, 330], mark: [257, 484, 56] },
    blocks: (card, box) => [{ box: box.text, items: [heading(card.heading, [66, 58, 50, 44, 38]), line(at(card.username), 34, MUTED), { ...line(card.text, 32, SOFT, 6), before: 28, leading: 1.4 }] }],
    mark: true, markInset: 227,
  },
  'gizli-profil': {
    story: { text: [260, 860, 560, 330] },
    gonderi: { text: [260, 590, 560, 330] },
    onizleme: { text: [250, 240, 700, 100] },
    blocks: (card, box) => [{ box: box.text, align: 'center', items: [heading(card.heading, [64])] }],
    centerMark: true,
  },
  oda: {
    story: { text: [262, 740, 570, 640], foot: [262, 1425, 480, 145] },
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

const setFont = (ctx, item, size) => { ctx.font = fontOf(item.weight, size); };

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

function drawBlock(ctx, block, pencil) {
  const [x, y, width, height] = block.box;
  const { rows, total } = layoutBlock(ctx, block);
  let top = y + (block.valign === 'bottom' ? height - total : block.valign === 'middle' ? (height - total) / 2 : 0);
  if (block.pencil && pencil && total) ctx.drawImage(pencil, block.pencil, top + 4, 15, total - 8);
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

// The shapes of public/images/betik.svg; an SVG image without a size cannot be drawn in every browser.
const MARK_INK = 'M4777.53,3198.47l-7.04-1814.39-368.43-410.11H1475.51l312.86,486.61v3878.95l-312.86,493.56h2989.25l312.77-493.56v-1265.26l-312.77-347.5,312.77-528.3ZM3720.94,3198.47l-437.99,528.3,437.99,528.38v382.24l-437.99,472.81-437.99-472.81v-382.24l437.99-528.38-437.99-528.3v-1028.8l431.04-479.67,444.94,486.61v1021.86Z';
const MARK_RIBBON = 'M2794.21,5768.17l-3.1,1031.27c-.1,19.61-24.55,29.42-39.18,15.77l-418.05-392.79c-8.83-8.27-22.98-8.36-31.92-.19l-432.96,394.62c-14.63,13.36-38.88,3.37-38.88-16.06v-1032.61h964.09Z';
export function drawMark(ctx, x, y, height, Path) {
  const scale = height / 5850;
  ctx.save(); ctx.translate(x - 1475 * scale, y - 973 * scale); ctx.scale(scale, scale);
  ctx.fillStyle = '#e63b11'; ctx.fill(new Path(MARK_RIBBON));
  ctx.fillStyle = INK; ctx.fill(new Path(MARK_INK));
  ctx.restore();
}
const markWidth = height => height * 3302 / 5850;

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

/** `images`: { scene, picture, pencil }. `Path` is Path2D, which has no global name on the server. */
export function paintShareCard(ctx, card, format, images, Path) {
  const scene = SCENES[card.scene], box = scene[format.id];
  ctx.drawImage(images.scene, 0, 0, format.width, format.height);
  if (box.cover) drawCover(ctx, images.scene, images.picture, box.cover, box.radius, card);
  if (box.avatar) drawAvatar(ctx, images.picture, box.avatar, card.heading);
  let bottom = 0;
  for (const block of scene.blocks(card, box)) bottom = drawBlock(ctx, block, images.pencil);
  if (scene.centerMark) drawMark(ctx, (format.width - markWidth(96)) / 2, bottom + 36, 96, Path);
  if (box.mark) drawMark(ctx, ...box.mark, Path);
  else if (scene.mark) {
    const foot = box.foot || box.text;
    drawMark(ctx, format.width - (scene.markInset || 100) - markWidth(56), foot[1] + foot[3] - 56, 56, Path);
  }
}
