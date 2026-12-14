import { storySteps } from './steps';

test('writing uses the existing protected create-book flow', () => {
  expect(storySteps[3].actions[0].to).toBe('/create-book');
});
test('discovery uses the existing feed', () => {
  expect(storySteps[3].actions[1].to).toBe('/feed');
});