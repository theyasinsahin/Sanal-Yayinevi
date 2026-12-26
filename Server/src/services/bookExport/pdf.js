// A print-ready book block: 13.5 × 21 cm, mirrored margins, embedded fonts, black text. pdfkit draws; the lines are
// broken here, because pdfkit cannot justify a line that changes style. Words are never divided.
import { readFile } from 'node:fs/promises';
import PDFDocument from 'pdfkit';

const CM = 72 / 2.54;
const PAGE = { width: 13.5 * CM, height: 21 * CM, inner: 2 * CM, outer: 1.6 * CM, top: 1.9 * CM, bottom: 2.1 * CM };
const TEXT = { size: 10.5, line: 15.2, indent: 14 };
const WIDTH = PAGE.width - PAGE.inner - PAGE.outer, BOTTOM = PAGE.height - PAGE.bottom;
const LINES = Math.floor((BOTTOM - PAGE.top) / TEXT.line);
const FACES = { regular: 'Regular', bold: 'Bold', italic: 'Italic', boldItalic: 'BoldItalic' };
// The joined f and i would swallow the dot, and in Turkish "fi" and "fı" are different.
const FEATURES = { liga: false, clig: false, dlig: false };
const faces = Promise.all(Object.entries(FACES).map(async ([name, file]) => [name, await readFile(new URL(`../../../assets/book-fonts/Literata-${file}.ttf`, import.meta.url))]));
faces.catch(() => {}); // Reported by the export that needs them.

class Book {
  constructor(document, fonts, createdAt) {
    this.doc = new PDFDocument({ size: [PAGE.width, PAGE.height], margin: 0, autoFirstPage: false, lang: 'tr', displayTitle: true, pdfVersion: '1.7',
      info: { Title: document.title, Author: document.author, Creator: 'Betik', Producer: 'Betik', CreationDate: createdAt, ModDate: createdAt } });
    for (const [name, data] of fonts) this.doc.registerFont(name, data);
    this.widths = new Map(); this.missing = new Set(); this.begin(true);
  }
  /** Measuring breaks lines and counts pages like the real run, and draws nothing. */
  begin(measuring) { this.measuring = measuring; this.pages = 0; this.numbered = false; }
  addPage() {
    this.pages++; this.y = PAGE.top; this.left = this.pages % 2 ? PAGE.inner : PAGE.outer;
    if (this.measuring) return;
    this.doc.addPage();
    if (!this.numbered) return;
    const number = String(this.pages);
    this.draw(number, this.left + (WIDTH - this.width(number, 'regular', 9)) / 2, PAGE.height - PAGE.bottom + 26, { size: 9 });
  }
  /** Text without the characters the font cannot draw; those are remembered for the author. */
  drawable(text, face) {
    const { font } = this.doc.font(face)._font;
    return Array.from(text).filter(character => font.hasGlyphForCodePoint(character.codePointAt(0)) || (this.missing.add(character), false)).join('');
  }
  width(text, face, size) {
    const key = `${face}|${size}|${text}`;
    let width = this.widths.get(key);
    if (width === undefined) this.widths.set(key, width = this.doc.font(face).fontSize(size).widthOfString(text, { features: FEATURES }));
    return width;
  }
  draw(text, x, y, { face = 'regular', size = TEXT.size, underline, strike } = {}) {
    if (this.measuring) return;
    this.doc.font(face).fontSize(size).text(text, x, y, { lineBreak: false, baseline: 'alphabetic', features: FEATURES, underline, strike });
  }

  /** Runs to words. A word is a list of pieces, because its style can change inside it. */
  words(runs, size, base = {}) {
    const words = [];
    let word = null;
    const end = space => { if (word) { word.space = space; words.push(word); } word = null; };
    for (const run of runs) {
      if (run.break) { end(true); words.push({ break: true }); continue; }
      const face = run.bold || base.bold ? (run.italic || base.italic ? 'boldItalic' : 'bold') : run.italic || base.italic ? 'italic' : 'regular';
      const small = run.sup || run.sub, pieceSize = small ? size * 0.62 : size;
      // A line may also break after a dash inside a word, never at a no-break space.
      for (const part of this.drawable(run.text, face).split(/( +|(?<=[^\s–—-][–—-])(?=[^\s–—-]))/u)) {
        if (part === '') { if (word) end(false); continue; }
        if (part === undefined) continue;
        if (/^ +$/u.test(part)) { if (word) end(true); else if (words.length) words.at(-1).space = true; continue; }
        word ||= { pieces: [], width: 0 };
        const width = this.width(part, face, pieceSize);
        word.pieces.push({ text: part, face, size: pieceSize, width, rise: run.sup ? size * 0.33 : run.sub ? -size * 0.14 : 0, underline: run.underline, strike: run.strike });
        word.width += width;
      }
    }
    end(false);
    return words;
  }
  /** A word longer than a line, such as an address, is cut wherever the line ends. */
  cut(word, most) {
    if (word.break || word.width <= most) return [word];
    const parts = [{ pieces: [], width: 0 }];
    for (const piece of word.pieces) for (const character of Array.from(piece.text)) {
      const width = this.width(character, piece.face, piece.size);
      if (parts.at(-1).width + width > most && parts.at(-1).pieces.length) parts.push({ pieces: [], width: 0 });
      const part = parts.at(-1), last = part.pieces.at(-1);
      if (last?.source === piece) { last.text += character; last.width += width; } else part.pieces.push({ ...piece, text: character, width, source: piece });
      part.width += width;
    }
    parts.at(-1).space = word.space;
    return parts;
  }
  lines(runs, { width, indent = 0, size = TEXT.size, base }) {
    const gap = this.width(' ', 'regular', size), lines = [];
    let line = { words: [], width: 0, indent };
    const push = last => { lines.push({ ...line, last }); line = { words: [], width: 0, indent: 0 }; };
    for (const word of this.words(runs, size, base).flatMap(item => this.cut(item, width - indent))) {
      if (word.break) { push(true); continue; }
      const before = line.words.length && line.words.at(-1).space ? gap : 0;
      if (line.words.length && line.width + before + word.width > width - line.indent + 0.01) push(false);
      line.width += (line.words.length && line.words.at(-1).space ? gap : 0) + word.width;
      line.words.push(word);
    }
    if (line.words.length) push(true);
    return lines.map(item => ({ ...item, gap }));
  }
  drawLine(line, left, width, align, y, extraStyle) {
    const spaces = line.words.slice(0, -1).filter(word => word.space).length, room = width - line.indent - line.width;
    // Without divided words a line can be too empty to stretch; it is then left ragged.
    const stretch = align === 'justify' && !line.last && spaces && room / spaces < TEXT.size ? room / spaces : 0;
    let x = left + line.indent + (align === 'center' ? room / 2 : align === 'right' ? room : 0);
    for (const [index, word] of line.words.entries()) {
      for (const piece of word.pieces) { this.draw(piece.text, x, y - piece.rise, { ...piece, ...extraStyle }); x += piece.width; }
      if (word.space && index < line.words.length - 1) x += line.gap + stretch;
    }
  }
  /** Places lines, keeping two of a paragraph together at the foot and at the head of a page. */
  place(lines, { left = 0, width = WIDTH, align = 'justify', line = TEXT.line, size = TEXT.size, keep = 0 }) {
    let rest = lines;
    while (rest.length) {
      const fits = Math.floor((BOTTOM - this.y + 0.01) / line);
      let count = Math.min(rest.length, fits);
      if (count === rest.length && this.y > PAGE.top && fits < rest.length + keep) count = 0;
      else if (count < rest.length) {
        if (rest.length - count === 1) count--;
        if (count < 2) count = this.y > PAGE.top ? 0 : Math.max(1, fits);
      }
      for (const item of rest.slice(0, count)) { this.drawLine(item, this.left + left, width, align, this.y + size * 0.95); this.y += line; }
      rest = rest.slice(count);
      if (rest.length) this.addPage();
    }
  }
  space(height) { if (this.y > PAGE.top) this.y += height; if (this.y + TEXT.line > BOTTOM) this.addPage(); }

  block(block, previous) {
    const { runs, align } = block, same = previous?.type === block.type;
    if (block.type === 'gap') return this.space(TEXT.line);
    if (block.type === 'rule') { this.space(TEXT.line); this.place(this.lines([{ text: '* * *' }], { width: WIDTH }), { align: 'center' }); return this.space(TEXT.line); }
    if (block.type === 'picture') {
      const scale = Math.min(WIDTH / block.width, (BOTTOM - PAGE.top) / block.height, 72 / 150), width = block.width * scale, height = block.height * scale;
      if (this.y + height > BOTTOM) this.addPage();
      if (!this.measuring) this.doc.image(block.data, this.left + (WIDTH - width) / 2, this.y, { width, height });
      this.y += height; return this.space(TEXT.line / 2);
    }
    if (block.type === 'heading') {
      const size = { 1: 14, 2: 12.5 }[block.level] || 11.5;
      this.space(TEXT.line);
      this.place(this.lines(runs, { width: WIDTH, size, base: { bold: true } }), { align: align || 'left', size, line: size * 1.4, keep: 2 });
      return this.space(TEXT.line / 2);
    }
    if (block.type === 'quote') {
      if (!same) this.space(TEXT.line / 2);
      return this.place(this.lines(runs, { width: WIDTH - 36 }), { left: 18, width: WIDTH - 36, align: align || 'justify' });
    }
    if (previous?.type === 'quote') this.space(TEXT.line / 2);
    if (block.type === 'item') {
      const left = 16 + block.level * 14, lines = this.lines(runs, { width: WIDTH - left });
      if (this.y + TEXT.line * Math.min(2, lines.length) > BOTTOM) this.addPage();
      this.draw(block.marker, this.left + left - this.width(block.marker, 'regular', TEXT.size) - 5, this.y + TEXT.size * 0.95);
      return this.place(lines, { left, width: WIDTH - left, align: align || 'justify' });
    }
    // The first paragraph after an opening or a break is not indented; centred text never is.
    const indent = same && (!align || align === 'justify') ? TEXT.indent : 0;
    return this.place(this.lines(runs, { width: WIDTH, indent }), { align: align || 'justify' });
  }
  centred(text, face, size, y, most = 4) {
    const lines = this.lines([{ text }], { width: WIDTH, size, base: { bold: face === 'bold' } }).slice(0, most);
    for (const [index, line] of lines.entries()) this.drawLine(line, this.left, WIDTH, 'center', y + index * size * 1.35);
    return y + lines.length * size * 1.35;
  }
}

/** Front matter and chapters. Returns the page each chapter begins on; `starts` holds them once they are known. */
async function compose(book, document, starts) {
  const { chapters } = document, contents = chapters.length > 1 ? Math.ceil((chapters.length + 3) / LINES) : 0, pages = [];
  book.addPage();
  book.centred(document.author, 'regular', 12, PAGE.height * 0.2);
  book.centred(document.title, 'bold', 22, PAGE.height * 0.36, 6);
  book.addPage(); // The back of the title page stays empty for the imprint.
  for (let page = 0; page < contents; page++) {
    book.addPage();
    if (!starts) continue;
    if (!page) book.centred('İçindekiler', 'bold', 14, PAGE.top + 14, 1);
    for (let line = page ? 0 : 3; line < LINES && page * LINES + line - 3 < chapters.length; line++) {
      const entry = page * LINES + line - 3, y = PAGE.top + line * TEXT.line + TEXT.size, number = String(starts[entry]);
      let title = book.drawable(nameOf(chapters[entry]), 'regular');
      if (book.width(title, 'regular', TEXT.size) > WIDTH - 34) { while (book.width(`${title}…`, 'regular', TEXT.size) > WIDTH - 34) title = title.slice(0, -1).trimEnd(); title += '…'; }
      book.draw(title, book.left, y);
      book.draw(number, book.left + WIDTH - book.width(number, 'regular', TEXT.size), y);
    }
  }
  if (book.pages % 2) book.addPage(); // The text begins on a right-hand page.
  book.numbered = true;
  for (const chapter of chapters) {
    book.addPage();
    pages.push(book.pages);
    if (starts) book.doc.outline.addItem(nameOf(chapter));
    book.y = Math.min(book.centred(nameOf(chapter), 'bold', 16, PAGE.top + 4.5 * TEXT.line) + 2 * TEXT.line, BOTTOM - 4 * TEXT.line);
    for (const [index, block] of chapter.blocks.entries()) {
      book.block(block, chapter.blocks[index - 1]);
      if (index % 20 === 19) await new Promise(setImmediate);
    }
    await new Promise(setImmediate);
  }
  return pages;
}
const nameOf = chapter => chapter.title || 'Adsız bölüm';

/**
 * Returns { file, pages, missing }: the PDF, its number of pages and the characters the font does not have.
 * Laid out twice: the contents need the page numbers, and waiting for them would keep every page in memory.
 */
export async function renderPdf(document, { createdAt = new Date() } = {}) {
  const book = new Book(document, await faces, createdAt), { doc } = book, parts = [];
  const finished = new Promise((resolve, reject) => { doc.on('data', part => parts.push(part)); doc.on('end', resolve); doc.on('error', reject); });
  const starts = await compose(book, document, null);
  book.begin(false);
  await compose(book, document, starts);
  doc.end();
  await finished;
  return { file: Buffer.concat(parts), pages: book.pages, missing: [...book.missing] };
}
