import { chapterFolio, runningHead } from './readerFolio';

const chapters = [{ pageCount: 12 }, { pageCount: 30 }, { pageCount: 1 }, { pageCount: null }, { pageCount: 8 }];

test('the folio is the printed page range after the previous chapters', () => {
  expect(chapterFolio(chapters, 0)).toBe('s. 1–12');
  expect(chapterFolio(chapters, 1)).toBe('s. 13–42');
  expect(chapterFolio(chapters, 2)).toBe('s. 43');
});

test('without page counts up to this chapter the folio falls back to the chapter number', () => {
  expect(chapterFolio(chapters, 3)).toBe('Bölüm 4 / 5');
  expect(chapterFolio(chapters, 4)).toBe('Bölüm 5 / 5');
  expect(chapterFolio([{ pageCount: 0 }], 0)).toBe('Bölüm 1 / 1');
});

test('an unknown chapter has no folio', () => {
  expect(chapterFolio(chapters, 9)).toBe('');
  expect(chapterFolio(undefined, 0)).toBe('');
});

test('the running head joins book and chapter titles', () => {
  expect(runningHead('Kırmızı Defter', 'Birinci Bölüm')).toBe('Kırmızı Defter · Birinci Bölüm');
  expect(runningHead('Kırmızı Defter', '')).toBe('Kırmızı Defter');
});
