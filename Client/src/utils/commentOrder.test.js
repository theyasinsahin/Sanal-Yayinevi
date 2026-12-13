import { orderComments, FRESH_COMMENT_MS } from './commentOrder';

const now = Date.UTC(2026, 11, 13, 12, 0, 0);
const at = minutes => new Date(now - minutes * 60000).toISOString();
const comment = (id, minutes, likes = 0) => ({ id, date: at(minutes), likedBy: new Array(likes).fill('u') });
const ids = list => list.map(item => item.id);

test('comments under ten minutes old lead, newest first, whatever their likes (exactly ten minutes counts as older)', () => {
  const list = [comment('popular', 600, 40), comment('fresh-liked', 9, 5), comment('fresh-new', 1, 0), comment('boundary', FRESH_COMMENT_MS / 60000, 99)];
  expect(ids(orderComments(list, now))).toEqual(['fresh-new', 'fresh-liked', 'boundary', 'popular']);
});

test('older comments go from most to least liked, and a tie puts the newer one first', () => {
  const list = [comment('few', 100, 1), comment('many', 500, 3), comment('tie-old', 300, 2), comment('tie-new', 200, 2), comment('none', 20, 0)];
  expect(ids(orderComments(list, now))).toEqual(['many', 'tie-new', 'tie-old', 'few', 'none']);
});

test('the input list is not reordered in place and missing likes count as zero', () => {
  const list = [{ id: 'a', date: at(50) }, comment('b', 60, 1)];
  const copy = [...list];
  expect(ids(orderComments(list, now))).toEqual(['b', 'a']);
  expect(list).toEqual(copy);
});
