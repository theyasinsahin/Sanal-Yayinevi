import { cleanRichText } from '../security/richText.js';

const VOID = new Set(['br', 'img', 'hr']);
const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };
const decode = text => text.replace(/&(?:lt|gt|quot|amp);/gu, entity => ENTITIES[entity]);

/**
 * The top-level blocks of a chapter as plain text, numbered like the readers of the website and the app number them:
 * only top-level <p> elements count (`ParagraphRenderer`, `paragraphs.dart`). Paragraph comments store that number.
 * Other blocks, such as headings and lists, have `paragraphIndex: null`.
 */
export function chapterBlocks(content) {
  const blocks = [];
  let depth = 0, next = 0, current = null;
  const add = text => {
    if (!current) blocks.push(current = { paragraphIndex: null, text: '' });
    current.text += text;
  };
  // The cleaned markup is well formed: every tag that is not void is closed.
  for (const [token, closing, name] of cleanRichText(content).matchAll(/<(\/?)([a-z][a-z\d]*)[^>]*>|[^<]+/giu)) {
    if (!name) add(decode(token));
    else if (VOID.has(name)) add(' ');
    else if (closing) { depth--; if (!depth) current = null; else if (['p', 'li', 'div'].includes(name)) add(' '); }
    else if (!depth++) blocks.push(current = { paragraphIndex: name === 'p' ? next++ : null, text: '' });
  }
  return blocks.map(block => ({ ...block, text: block.text.replace(/\s+/gu, ' ').trim() })).filter(block => block.text || block.paragraphIndex !== null);
}
