import { SHARE_FORMATS, clampLines, paintShareCard, shareCardFor, wrapParagraph, wrapText } from './shareCardPaint';

const measure = text => Array.from(text).length;

test('wrapping keeps whole words and cuts only a word wider than the line', () => {
  expect(wrapText(measure, 'bir iki  üç dört', 7)).toEqual({ lines: ['bir iki', 'üç dört'], broken: false });
  const { lines, broken } = wrapText(measure, 'muvaffakiyet son', 5);
  expect(broken).toBe(true);
  expect(lines.join('').replace(/ /g, '')).toBe('muvaffakiyetson');
  expect(lines.every(line => measure(line) <= 5)).toBe(true);
  expect(wrapText(measure, '', 5).lines).toEqual([]);
});

test('text over the line limit ends at a whole word with an ellipsis and stays inside the width', () => {
  const lines = ['bir iki', 'üç dört', 'beş'];
  expect(clampLines(measure, lines, 3, 7)).toEqual(lines);
  expect(clampLines(measure, lines, 2, 7)).toEqual(['bir iki', 'üç…']);
  expect(clampLines(measure, ['bir,', 'iki'], 1, 7)).toEqual(['bir…']);
});

test('only a printed book with an own record can carry a rating or review', () => {
  const printed = { scene: 'basili', heading: 'Kitap' }, reading = { rating: 3.5, review: '  Güzel\n bir kitap. ' };
  expect(shareCardFor(printed, { reading })).toBe(printed);
  expect(shareCardFor(printed, { addRating: true, addReview: true })).toBe(printed);
  expect(shareCardFor({ scene: 'kitap' }, { reading, addRating: true })).toEqual({ scene: 'kitap' });
  expect(shareCardFor(printed, { reading, addReview: true, username: 'okur' })).toMatchObject({ scene: 'basili-yorum', review: 'Güzel bir kitap.', rating: 0 });
  expect(shareCardFor(printed, { reading: { rating: 2, review: '' }, addReview: true, addRating: true })).toMatchObject({ scene: 'basili', rating: 2 });
});

test('a book paragraph indents its first line and leaves only its last line unjustified', () => {
  const lines = wrapParagraph(measure, 'bir iki üç dört beş', 8, 3);
  expect(lines.map(({ words, indent, last }) => [words.join(' '), indent, last])).toEqual([['bir', 3, false], ['iki üç', 0, false], ['dört beş', 0, true]]);
  expect(wrapParagraph(measure, 'muvaffakiyetsizleştirici', 8).every(({ words }) => measure(words.join(' ')) <= 8)).toBe(true);
  expect(wrapParagraph(measure, '  ', 8)).toEqual([]);
});

test('a shared quote is set in quotation marks, highlighted line by line and signed', () => {
  const texts = [], strokes = [];
  const ctx = new Proxy({ measureText: value => ({ width: value.length * 20 }), fillText: value => texts.push(value) }, {
    get: (target, key) => target[key] ?? (() => {}),
    set: (target, key, value) => { if (key === 'fillStyle' && value === '#fffb12') strokes.push(value); target[key] = value; return true; },
  });
  const story = SHARE_FORMATS.find(format => format.id === 'story');
  paintShareCard(ctx, { scene: 'alinti', heading: 'Sefiller', byline: 'Victor Hugo', text: '"En karanlık gece bile sona erer ve güneş doğar."', username: 'okur' }, story, {}, class {});
  const signature = texts.indexOf('— Victor Hugo');
  const quote = texts.filter(value => !['Sefiller', '@okur', '— Victor Hugo'].includes(value));
  expect(signature).toBeGreaterThan(-1);
  expect(quote.join(' ')).toBe('“En karanlık gece bile sona erer ve güneş doğar.”');
  expect(strokes).toHaveLength(quote.length);
});
