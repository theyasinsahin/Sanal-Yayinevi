// A book as plain data that both file formats are drawn from: chapters of blocks, blocks of styled runs.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { cleanRichText } from '../../security/richText.js';

const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };
const decode = text => text.replace(/&(?:lt|gt|quot|amp);/gu, entity => ENTITIES[entity]);
const MARKS = { strong: 'bold', b: 'bold', em: 'italic', i: 'italic', u: 'underline', s: 'strike', strike: 'strike', sup: 'sup', sub: 'sub' };
const MOST_PIXELS = 25e6, PRINT_WIDTH = 1600;
// Control characters are not allowed in either format; soft hyphens and zero-width characters only disturb the layout.
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u200B-\u200F\u2028\u2029\u2060\uFE00-\uFE0F\uFEFF\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/gu;
export const cleanText = text => String(text || '').replace(INVISIBLE, '');

/** Pictures are drawn again onto white. That drops broken files, transparency and whatever else a file may carry. */
async function pictureOf(source) {
  const match = /^data:image\/(?:png|jpeg|webp);base64,(.+)$/iu.exec(source || '');
  if (!match) return null;
  try {
    const image = await loadImage(Buffer.from(match[1], 'base64'));
    if (!image.width || !image.height || image.width * image.height > MOST_PIXELS) return null;
    const scale = Math.min(1, PRINT_WIDTH / image.width), width = Math.max(1, Math.round(image.width * scale)), height = Math.max(1, Math.round(image.height * scale));
    const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, width, height); ctx.drawImage(image, 0, 0, width, height);
    return { data: await canvas.encode('jpeg', 90), width, height };
  } catch { return null; }
}

/**
 * The blocks of one chapter: { type: 'text' | 'heading' | 'quote' | 'item' | 'gap' | 'rule' | 'picture', align, runs }.
 * A gap is an empty line the author left between two scenes. Links keep their words and lose their address.
 */
export async function chapterDocument(content) {
  const blocks = [], open = { bold: 0, italic: 0, underline: 0, strike: 0, sup: 0, sub: 0 }, lists = [];
  let quotes = 0, current = null, omitted = 0;
  const finish = () => {
    const block = current;
    current = null;
    if (!block) return;
    // A last line break only holds the editor's cursor.
    while (block.runs.at(-1)?.break) block.runs.pop();
    if (block.runs.some(run => run.text.trim())) blocks.push(block);
    else if (block.type !== 'item' && blocks.length && blocks.at(-1).type !== 'gap') blocks.push({ type: 'gap' });
  };
  const start = (values = {}) => { finish(); current = { type: quotes ? 'quote' : 'text', align: null, runs: [], ...values }; };
  // The cleaned markup is well formed: every tag that is not void is closed.
  for (const [token, closing, tag] of cleanRichText(content).matchAll(/<(\/?)([a-z][a-z\d]*)[^>]*>|[^<]+/giu)) {
    const name = tag?.toLowerCase();
    if (!name) {
      const text = cleanText(decode(token)).replace(/[ \t\r\n]+/gu, ' ');
      if (!text || (!current && !text.trim())) continue;
      if (!current) start();
      current.runs.push({ text, ...Object.fromEntries(Object.entries(open).filter(([, depth]) => depth).map(([mark]) => [mark, true])) });
    } else if (MARKS[name]) open[MARKS[name]] += closing ? -1 : 1;
    else if (name === 'br') { if (!current) start(); current.runs.push({ break: true, text: '' }); }
    else if (name === 'hr') { finish(); blocks.push({ type: 'rule' }); }
    else if (name === 'img') {
      const picture = await pictureOf(decode(/\bsrc="([^"]*)"/iu.exec(token)?.[1] || ''));
      if (!picture) { omitted++; continue; }
      const { type, align } = current || {};
      finish(); blocks.push({ type: 'picture', ...picture });
      if (type) start({ type, align });
    } else if (name === 'ol' || name === 'ul') { if (closing) lists.pop(); else lists.push({ ordered: name === 'ol', counts: [] }); finish(); }
    else if (name === 'blockquote') { finish(); quotes += closing ? -1 : 1; if (!closing) start({ align: alignOf(token) }); }
    else if (closing) { if (/^(?:p|div|li|h[1-4]|pre)$/u.test(name)) finish(); }
    else if (name === 'li') {
      const level = Number(/ql-indent-(\d)/u.exec(token)?.[1] || 0) + Math.max(0, lists.length - 1), { ordered, counts } = lists.at(-1) || { counts: [] };
      counts.length = Math.min(counts.length, level + 1);
      counts[level] = (counts[level] || 0) + 1;
      start({ type: 'item', level, marker: ordered ? `${counts[level]}.` : '•', align: alignOf(token) });
    } else if (/^h[1-4]$/u.test(name)) start({ type: 'heading', level: Number(name[1]), align: alignOf(token) });
    else if (['p', 'div', 'pre'].includes(name) && !(current?.type === 'item' && !current.runs.length)) start({ align: alignOf(token) });
  }
  finish();
  while (blocks.at(-1)?.type === 'gap') blocks.pop();
  return { blocks, omitted };
}
const alignOf = token => /ql-align-(center|right|justify)/u.exec(token)?.[1] || /text-align:\s*(center|right|justify)/u.exec(token)?.[1] || null;

/** Reads the chapters one after another, so that a long book does not keep the server from answering others. */
export async function bookDocument({ title, author, chapters }) {
  const document = { title: cleanText(title).trim(), author: cleanText(author).trim(), chapters: [], omittedPictures: 0 };
  for (const chapter of chapters) {
    const { blocks, omitted } = await chapterDocument(chapter.content);
    document.omittedPictures += omitted;
    if (blocks.length) document.chapters.push({ title: cleanText(chapter.title).trim(), blocks });
    await new Promise(setImmediate);
  }
  return document;
}
