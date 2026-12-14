// Anchors for "arkadaşa özel altı çizili satırlar". A line is stored with its position AND the text around it, so it
// can be found again after the author edits the chapter. The algorithm is specified by docs/test-vectors/highlight-anchors.json,
// which the mobile app implements and tests against as well; keep the two in step.

export const CONTEXT_LENGTH = 32;
export const MAX_LINE_LENGTH = 500;

/** Builds the anchor for characters [start, end) of one paragraph's text. */
export function buildAnchor(paragraphText, paragraphIndex, start, end) {
  return {
    paragraphIndex, start, end,
    text: paragraphText.slice(start, end),
    prefix: paragraphText.slice(Math.max(0, start - CONTEXT_LENGTH), start),
    suffix: paragraphText.slice(end, end + CONTEXT_LENGTH),
  };
}

const commonSuffix = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; };
const commonPrefix = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };

function occurrences(paragraph, text) {
  const found = [];
  if (!text) return found;
  for (let at = paragraph.indexOf(text); at !== -1; at = paragraph.indexOf(text, at + 1)) found.push(at);
  return found;
}
const contextScore = (paragraph, start, anchor) =>
  commonSuffix(paragraph.slice(0, start), anchor.prefix || '') + commonPrefix(paragraph.slice(start + anchor.text.length), anchor.suffix || '');

/**
 * Finds a stored line in the current paragraphs (an array of plain texts).
 *  1. Same paragraph: the exact text, preferring the spot whose surroundings match best ('ok' when it is where it was).
 *  2. Otherwise any paragraph: best matching surroundings, then the nearest paragraph.
 *  3. Not found anywhere: 'changed'. The line is kept and shown with a note.
 */
export function resolveAnchor(paragraphs, anchor) {
  const { text, paragraphIndex, start } = anchor;
  const length = text.length;
  const own = paragraphs[paragraphIndex];
  if (own !== undefined) {
    if (own.slice(start, start + length) === text) return { status: 'ok', paragraphIndex, start, end: start + length };
    const spots = occurrences(own, text);
    if (spots.length) {
      const best = spots.reduce((top, at) => {
        const score = contextScore(own, at, anchor);
        const topScore = contextScore(own, top, anchor);
        return score > topScore || (score === topScore && Math.abs(at - start) < Math.abs(top - start)) ? at : top;
      });
      return { status: 'shifted', paragraphIndex, start: best, end: best + length };
    }
  }
  let best = null;
  paragraphs.forEach((paragraph, index) => {
    if (index === paragraphIndex) return;
    for (const at of occurrences(paragraph, text)) {
      const score = contextScore(paragraph, at, anchor);
      const distance = Math.abs(index - paragraphIndex);
      if (!best || score > best.score || (score === best.score && distance < best.distance)) best = { score, distance, index, at };
    }
  });
  if (best) return { status: 'moved', paragraphIndex: best.index, start: best.at, end: best.at + length };
  return { status: 'changed', paragraphIndex: Math.min(Math.max(paragraphIndex, 0), Math.max(paragraphs.length - 1, 0)), start: null, end: null };
}

/** Character offsets of a DOM range inside one element, counted over its text. */
export function rangeOffsets(element, range) {
  const before = document.createRange();
  before.selectNodeContents(element);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return { start, end: start + range.toString().length };
}

/**
 * Wraps the given character ranges ({ start, end, ids }) of an HTML string in <mark data-friend-line="id id"> elements.
 * Overlapping ranges are split into pieces, each carrying every id that covers it.
 */
export function wrapTextRanges(html, ranges) {
  if (!ranges.length) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const cuts = [...new Set(ranges.flatMap(range => [range.start, range.end]))].sort((a, b) => a - b);
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
  let offset = 0;
  for (const node of nodes) {
    const from = offset, to = offset + node.data.length;
    offset = to;
    const covering = ranges.filter(range => range.start < to && range.end > from);
    if (!covering.length) continue;
    const points = [from, ...cuts.filter(cut => cut > from && cut < to), to];
    const fragment = doc.createDocumentFragment();
    for (let index = 0; index < points.length - 1; index++) {
      const [a, b] = [points[index], points[index + 1]];
      const text = node.data.slice(a - from, b - from);
      const ids = covering.filter(range => range.start <= a && range.end >= b).flatMap(range => range.ids);
      if (!ids.length) { fragment.append(text); continue; }
      const mark = doc.createElement('mark');
      mark.setAttribute('data-friend-line', [...new Set(ids)].join(' '));
      mark.setAttribute('tabindex', '0');
      mark.setAttribute('role', 'button');
      // No aria-label: it would replace the line's own words for screen readers.
      mark.setAttribute('aria-haspopup', 'dialog');
      mark.setAttribute('title', 'Çizgiyi kim çizdi? Ayrıntı için etkinleştir.');
      mark.textContent = text;
      fragment.append(mark);
    }
    node.replaceWith(fragment);
  }
  return doc.body.innerHTML;
}
