// Kitap raflarında aynı anda görünen satır sayısı. Değiştirmek bilinçli bir ürün kararıdır;
// catalogRows.test.js ve Landing/PrintedBooks testleri bu sayıyı korur.
export const FEATURED_BOOK_ROWS = 2;
export const PRINTED_BOOK_ROWS = 2;

// [en küçük genişlik (px), sütun sayısı]; büyükten küçüğe. Hiçbiri tutmazsa `base` sütun kullanılır.
export const FEATURED_COLUMNS = { steps: [[1101, 3], [651, 2]], base: 1 };
export const PRINTED_COLUMNS = { steps: [[1100, 6], [900, 5], [768, 4], [641, 3]], base: 2 };

// Vitrin en çok 3 sütun olabilir: popüler kitaplar için hep bu kadarı çekilir, ekrana sığan kadarı gösterilir.
export const FEATURED_FETCH_LIMIT = FEATURED_COLUMNS.steps[0][1] * FEATURED_BOOK_ROWS;

export const columnsForWidth = ({ steps, base }, matches) => {
  const hit = steps.find(([min]) => matches(`(min-width: ${min}px)`));
  return hit ? hit[1] : base;
};
export const maxColumns = ({ steps }) => steps[0][1];
