import { columnsForWidth, FEATURED_BOOK_ROWS, FEATURED_COLUMNS, FEATURED_FETCH_LIMIT, maxColumns, PRINTED_BOOK_ROWS, PRINTED_COLUMNS } from './catalogRows';

const at = width => query => width >= Number(/min-width:\s*(\d+)px/.exec(query)[1]);

// Bu değerler ürün kararıdır: ana sayfadaki popüler kitaplar ve basılı kitap kataloğu hep iki satır gösterir.
test('both shelves are two rows', () => {
  expect(FEATURED_BOOK_ROWS).toBe(2);
  expect(PRINTED_BOOK_ROWS).toBe(2);
});

test('the featured fetch limit equals the widest layout times the row count', () => {
  expect(maxColumns(FEATURED_COLUMNS) * FEATURED_BOOK_ROWS).toBe(FEATURED_FETCH_LIMIT);
  expect(FEATURED_FETCH_LIMIT).toBe(6);
});

test.each([[1440, 3], [1101, 3], [1100, 2], [651, 2], [650, 1], [320, 1]])('featured books use the same columns as the stylesheet at %ipx', (width, columns) => {
  expect(columnsForWidth(FEATURED_COLUMNS, at(width))).toBe(columns);
});

test.each([[1920, 6], [1100, 6], [1099, 5], [900, 5], [899, 4], [768, 4], [767, 3], [641, 3], [640, 2], [320, 2]])('printed books at %ipx use %i columns', (width, columns) => {
  expect(columnsForWidth(PRINTED_COLUMNS, at(width))).toBe(columns);
});

test('the printed page size never exceeds the server maximum of 48', () => {
  expect(maxColumns(PRINTED_COLUMNS) * PRINTED_BOOK_ROWS).toBeLessThanOrEqual(48);
});
