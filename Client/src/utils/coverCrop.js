export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * The part of an image (in its own pixels) that fills a frame of `aspect` (width / height).
 * Zoom 1 shows the largest such part; higher zooms show a smaller part. `cx`/`cy` is the wanted
 * centre in image pixels; the part is moved back inside the image when it would stick out.
 */
export function cropRegion({ width, height, aspect, zoom = 1, cx = width / 2, cy = height / 2 }) {
  const baseWidth = width / height > aspect ? height * aspect : width;
  const baseHeight = baseWidth / aspect;
  const level = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const regionWidth = baseWidth / level;
  const regionHeight = baseHeight / level;
  return {
    x: clamp(cx - regionWidth / 2, 0, width - regionWidth),
    y: clamp(cy - regionHeight / 2, 0, height - regionHeight),
    width: regionWidth,
    height: regionHeight,
  };
}

/** The same region with whole pixel values that stay inside the image. */
export function roundedRegion(region, width, height) {
  const x = clamp(Math.round(region.x), 0, width - 1);
  const y = clamp(Math.round(region.y), 0, height - 1);
  return { x, y, width: clamp(Math.round(region.width), 1, width - x), height: clamp(Math.round(region.height), 1, height - y) };
}
