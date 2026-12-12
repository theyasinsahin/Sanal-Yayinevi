import { cropRegion, roundedRegion } from './coverCrop';

const aspect = 2 / 3;

test('zoom 1 shows the largest centred part with the frame ratio', () => {
  const wide = cropRegion({ width: 2400, height: 1600, aspect });
  expect(wide.x).toBeCloseTo(666.67);
  expect(wide.width).toBeCloseTo(1066.67);
  expect(wide.y).toBeCloseTo(0);
  expect(wide.height).toBeCloseTo(1600);
  const tall = cropRegion({ width: 800, height: 2400, aspect });
  expect(tall).toMatchObject({ x: 0, width: 800 });
  expect(tall.height).toBeCloseTo(1200);
  expect(tall.y).toBeCloseTo(600);
});

test('zooming in shrinks the part around the chosen centre', () => {
  const region = cropRegion({ width: 1200, height: 1800, aspect, zoom: 2, cx: 600, cy: 900 });
  expect(region).toEqual({ x: 300, y: 450, width: 600, height: 900 });
});

test('the part never sticks out of the image', () => {
  const corner = cropRegion({ width: 1200, height: 1800, aspect, zoom: 2, cx: 0, cy: 0 });
  expect(corner).toMatchObject({ x: 0, y: 0 });
  const far = cropRegion({ width: 1200, height: 1800, aspect, zoom: 2, cx: 99999, cy: 99999 });
  expect(far.x + far.width).toBe(1200);
  expect(far.y + far.height).toBe(1800);
});

test('zoom is kept between 1 and 4', () => {
  expect(cropRegion({ width: 1200, height: 1800, aspect, zoom: 0.2 }).width).toBe(1200);
  expect(cropRegion({ width: 1200, height: 1800, aspect, zoom: 40 }).width).toBe(300);
});

test('rounded regions are whole pixels inside the image', () => {
  expect(roundedRegion({ x: 10.4, y: 5.6, width: 99.5, height: 1e6 }, 200, 300)).toEqual({ x: 10, y: 6, width: 100, height: 294 });
  expect(roundedRegion({ x: -5, y: -5, width: 0, height: 0 }, 200, 300)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
});
