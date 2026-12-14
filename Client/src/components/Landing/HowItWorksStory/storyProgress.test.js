import { STEP_POINTS, stepAt } from './stepPoints';

test('each step boundary closes its own step', () => {
  expect(STEP_POINTS.slice(1).map(stepAt)).toEqual([0, 1, 2, 3]);
});
test('the start of the story is the writing step', () => {
  expect(stepAt(0)).toBe(0);
});
test('step boundaries stay where the scene timing expects them', () => {
  expect(STEP_POINTS).toEqual([0, 0.24, 0.49, 0.74, 1]);
});
