import fs from 'node:fs';
import path from 'node:path';
import { buildAnchor, rangeOffsets, resolveAnchor, wrapTextRanges } from './highlightAnchor';

const file = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../docs/test-vectors/highlight-anchors.json'), 'utf8'));

test.each(file.vectors.map(vector => [vector.name, vector]))('shared vector: %s', (_, vector) => {
  expect(resolveAnchor(vector.paragraphs, vector.anchor)).toEqual(vector.expected);
});

test('every vector is consistent: lengths match and results point at the recorded text', () => {
  for (const { anchor } of file.vectors) expect(anchor.end - anchor.start).toBe(anchor.text.length);
  const found = file.vectors.filter(vector => vector.expected.status !== 'changed');
  expect(found.length).toBeGreaterThan(0);
  expect(found.map(({ paragraphs, expected }) => paragraphs[expected.paragraphIndex].slice(expected.start, expected.end)))
    .toEqual(found.map(vector => vector.anchor.text));
});

test('an anchor records the text with up to 32 characters of surroundings', () => {
  const text = `${'a'.repeat(40)}Merhaba dünya${'b'.repeat(40)}`;
  const anchor = buildAnchor(text, 3, 40, 53);
  expect(anchor).toEqual({ paragraphIndex: 3, start: 40, end: 53, text: 'Merhaba dünya', prefix: 'a'.repeat(32), suffix: 'b'.repeat(32) });
  expect(buildAnchor('kısa metin', 0, 0, 4)).toMatchObject({ prefix: '', suffix: ' metin' });
  expect(resolveAnchor([text], anchor)).toEqual({ status: 'moved', paragraphIndex: 0, start: 40, end: 53 });
  expect(resolveAnchor(['x', 'x', 'x', text], anchor)).toEqual({ status: 'ok', paragraphIndex: 3, start: 40, end: 53 });
});

describe('with a real document', () => {
  const build = html => { const root = document.createElement('div'); root.innerHTML = html; document.body.append(root); return root; };
  afterEach(() => { document.body.replaceChildren(); });

  test('the offsets of a selection count text only, across inline formatting', () => {
    const root = build('<p>Gece <em>uzundu</em> ve kimse uyumuyordu.</p>');
    const em = root.querySelector('em');
    const range = document.createRange();
    range.setStart(root.firstChild.firstChild, 2); // "ce "
    range.setEnd(em.firstChild, 3); // "uzu"
    expect(rangeOffsets(root.firstChild, range)).toEqual({ start: 2, end: 8 });
    expect(root.firstChild.textContent.slice(2, 8)).toBe('ce uzu');
  });

  test('marks wrap text across elements and carry every id that covers a piece', () => {
    const html = wrapTextRanges('<p>Gece <em>uzundu</em> ve kimse.</p>', [{ start: 2, end: 9, ids: ['a'] }, { start: 6, end: 14, ids: ['b'] }]);
    const root = build(html);
    const marks = [...root.querySelectorAll('mark')];
    expect(marks.map(mark => [mark.textContent, mark.getAttribute('data-friend-line')])).toEqual([['ce ', 'a'], ['u', 'a'], ['zun', 'a b'], ['du', 'b'], [' ve', 'b']]);
    expect(root.textContent).toBe('Gece uzundu ve kimse.');
    expect(marks[0]).toHaveAttribute('tabindex', '0');
  });

  test('without ranges the html is returned untouched', () => {
    expect(wrapTextRanges('<p>Merhaba</p>', [])).toBe('<p>Merhaba</p>');
  });
});
