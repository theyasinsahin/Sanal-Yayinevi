import { frameIndexFor, frameUrl, loadOrder, nearestLoaded, overlayState, STEP_POINTS, stillUrl } from './storyFrames';

test('scroll progress maps onto the whole sequence and is clamped', () => {
  expect(frameIndexFor(-1, 150)).toBe(0);
  expect(frameIndexFor(0.5, 151)).toBe(75);
  expect(frameIndexFor(2, 150)).toBe(149);
});

test('every frame is requested once, coarse frames and the ending first', () => {
  const order = loadOrder(90);
  expect(new Set(order).size).toBe(90);
  expect(order).toHaveLength(90);
  expect(order[0]).toBe(0);
  expect(order.slice(0, 13)).toContain(89);
});

test('the closest loaded frame stands in for one still downloading', () => {
  expect(nearestLoaded([1, null, null, null, 1], 3)).toBe(4);
  expect(nearestLoaded([null, null], 0)).toBe(-1);
});

test('stamps and the funding meter are complete where the scroll comes to rest', () => {
  expect(overlayState(STEP_POINTS[2])).toMatchObject({ publish: true, funding: false, success: false });
  expect(overlayState(STEP_POINTS[3])).toMatchObject({ publish: false, funding: true, success: true, fill: 1 });
  expect(overlayState(STEP_POINTS[4])).toMatchObject({ publish: false, funding: false, success: false });
});

test('local previews use file names while Cloudinary negotiates the format', () => {
  expect(frameUrl({ kind: 'local', base: '/frames' }, 'desktop', 0)).toBe('/frames/desktop/f_0001.webp');
  expect(frameUrl({ kind: 'cloudinary', base: 'https://cdn/x' }, 'mobile', 89)).toBe('https://cdn/x/mobile/f_0090');
  expect(stillUrl({ kind: 'local', base: '/frames' }, 3)).toBe('/frames/stills/s_04.webp');
});
