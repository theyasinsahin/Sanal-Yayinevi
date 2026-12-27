import { bookStatusStamp, estimatedReadMinutes, isPopularBook } from './bookStatus';

test('status stamps describe the writing state, including records left by the removed print funding', () => {
  expect(bookStatusStamp('DRAFT')).toBe('Taslak');
  expect(bookStatusStamp('WRITING')).toBe('Yazılıyor');
  ['COMPLETED', 'FUNDING', 'FUNDED'].forEach(status => expect(bookStatusStamp(status)).toBe('Tamamlandı'));
  expect(bookStatusStamp('PUBLISHED')).toBe('Yayımlandı');
  expect(bookStatusStamp('UNKNOWN')).toBeNull();
});
test('popularity and reading time keep the previous card thresholds', () => {
  expect(isPopularBook({ stats: { views: 1001 } })).toBe(true);
  expect(isPopularBook({ stats: { views: 1000 } })).toBe(false);
  expect(isPopularBook({})).toBe(false);
  expect(estimatedReadMinutes(30)).toBe(10);
  expect(estimatedReadMinutes(0)).toBe(0);
});
