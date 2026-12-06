import { SNAP_POINTS, stepAt } from './storyFrames';

test('each snap point shows the finished state of its own step', () => {
  expect(SNAP_POINTS.slice(1).map(stepAt)).toEqual([0, 1, 2, 3]);
});
test('the start of the story is the writing step', () => {
  expect(stepAt(0)).toBe(0);
});
test('snap points follow the clip weights', () => {
  expect(SNAP_POINTS).toEqual([0, 0.24, 0.49, 0.74, 1]);
});
