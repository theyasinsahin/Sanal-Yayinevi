// Pictures of a weekly report or a year: numbers and genres only, never a name, a picture or a text of the member.
import { loadLibrary } from './sharePreviewService.js';

const INK = '#1f1b16', SOFT = '#3a342c', MUTED = '#5e574d', PAPER = '#fbf8f2', LINE = '#dcd3c2', ACCENT = '#8a5a2b';
const SIZE = 1080, EDGE = 84;
const number = value => new Intl.NumberFormat('tr-TR').format(value);
const font = (weight, size) => `${weight} ${size}px "Betik ${weight}", "Betik ${weight} Ext", "Courier Prime", monospace`;

function fitted(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text;
  let letters = Array.from(text);
  while (letters.length > 1 && ctx.measureText(`${letters.join('').trimEnd()}…`).width > width) letters = letters.slice(0, -1);
  return `${letters.join('').trimEnd()}…`;
}

/** `card`: { eyebrow, title, headline: [value, label], stats: [[value, label]…], bars: [{ name, minutes }…], barsTitle, footer } */
export async function renderRecapImage({ eyebrow, title, headline, stats, bars = [], barsTitle = '', footer = 'betik.digital' }) {
  const { createCanvas } = await loadLibrary(), canvas = createCanvas(SIZE, SIZE), ctx = canvas.getContext('2d'), width = SIZE - 2 * EDGE;
  const write = (text, x, y, weight, size, color = INK, align = 'left', most = width) => { ctx.font = font(weight, size); ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(fitted(ctx, text, most), x, y); };
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.strokeRect(34, 34, SIZE - 68, SIZE - 68);
  write(eyebrow, EDGE, 132, 400, 28, MUTED); write(title, EDGE, 196, 700, 50);
  write(number(headline[0]), EDGE, 368, 700, 150, ACCENT); write(headline[1], EDGE, 420, 400, 34, SOFT);
  const column = width / stats.length;
  ctx.fillStyle = LINE; ctx.fillRect(EDGE, 466, width, 3);
  for (const [index, [value, label]] of stats.entries()) { write(number(value), EDGE + index * column, 546, 700, 56, INK, 'left', column - 16); write(label, EDGE + index * column, 590, 400, 26, MUTED, 'left', column - 16); }
  ctx.fillStyle = LINE; ctx.fillRect(EDGE, 632, width, 3);
  const shown = bars.slice(0, 4), most = Math.max(1, ...shown.map(bar => bar.minutes));
  if (shown.length) write(barsTitle, EDGE, 688, 700, 30);
  for (const [index, bar] of shown.entries()) {
    const y = 738 + index * 66;
    write(bar.name, EDGE, y, 400, 27, SOFT, 'left', 330); write(`${number(bar.minutes)} dk`, SIZE - EDGE, y, 400, 27, SOFT, 'right', 150);
    ctx.fillStyle = LINE; ctx.fillRect(EDGE + 350, y - 21, width - 510, 22);
    ctx.fillStyle = INK; ctx.fillRect(EDGE + 350, y - 21, Math.max(6, (width - 510) * bar.minutes / most), 22);
  }
  write(footer, SIZE / 2, 1012, 400, 26, MUTED, 'center');
  return canvas.encode('png');
}

const dayMonth = date => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' }).format(date);
export const weekLabel = weekStart => `${dayMonth(weekStart)} – ${dayMonth(new Date(weekStart.getTime() + 6.5 * 86400000))}`;
export const weeklyReportImage = ({ data, weekStart }) => renderRecapImage({
  eyebrow: 'HAFTALIK OKUMA KARNESİ', title: weekLabel(weekStart), headline: [data.minutes, 'dakika okuma'],
  stats: [[data.books, 'kitap'], [data.chapters, 'bölüm'], [data.activeDays, 'aktif gün'], [data.points, 'puan']], bars: data.genres, barsTitle: 'Türlere göre',
});

/** The two cards of a year. Neither carries a name, a line or a book title. */
export const yearCards = {
  okur: ({ data, year }) => ({ eyebrow: 'YILIN ÖZETİ', title: `${year} okuma yılım`, headline: [data.minutes, 'dakika okuma'],
    stats: [[data.books, 'kitap'], [data.activeDays, 'aktif gün'], [data.longestStreak, 'gün seri'], [data.badges.length, 'rozet']], bars: data.genres, barsTitle: 'En çok okuduğum türler' }),
  yazar: ({ data, year }) => data.author?.readers ? { eyebrow: 'YILIN ÖZETİ', title: `${year} yazarlık yılım`, headline: [data.author.readers, 'okur'],
    stats: [[data.author.finished, 'kez bitirildi'], [data.author.chapters, 'yeni bölüm']] } : null,
};
