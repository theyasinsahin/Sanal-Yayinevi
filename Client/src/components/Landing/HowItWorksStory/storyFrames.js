// Scroll ile oynatılan kare dizisinin saf yardımcıları. Sayılar storyFrames.json'dadır;
// scripts/story-media altındaki betikler de aynı dosyayı okur.
import { CLOUDINARY } from '../../../config/integrations';
import manifest from './storyFrames.json';

export const FRAME_SETS = manifest.sets;
export const CLIPS = manifest.clips;
export const OVERLAYS = manifest.overlays;

const totalWeight = CLIPS.reduce((sum, clip) => sum + clip.weight, 0);

// Adım sınırları (kare dizisinin klip ağırlıklarından); SVG sahne de aynı sınırları kullanır.
export const STEP_POINTS = [0, ...[0, 1, 2, 3].map(step =>
  CLIPS.filter(clip => clip.step <= step).reduce((sum, clip) => sum + clip.weight, 0) / totalWeight)];

export const stepAt = progress => STEP_POINTS.slice(1, 4).filter(point => progress > point + 0.005).length;

const clamp = value => Math.min(1, Math.max(0, value));

export const frameIndexFor = (progress, count) => Math.round(clamp(progress) * (count - 1));

// Önce seyrek kareler (her 8'de bir), sonra aralar: scroll indirme bitmeden de çalışır.
export function loadOrder(count) {
  const order = new Set([0]);
  [8, 4, 2, 1].forEach(stride => {
    for (let index = 0; index < count; index += stride) order.add(index);
    order.add(count - 1);
  });
  return [...order];
}

export function nearestLoaded(images, target) {
  for (let distance = 0; distance < images.length; distance += 1) {
    if (images[target - distance]) return target - distance;
    if (images[target + distance]) return target + distance;
  }
  return -1;
}

export function overlayState(progress) {
  const within = ({ from, to }) => progress >= from && progress < to;
  const { publish, funding, success } = OVERLAYS;
  return {
    publish: within(publish),
    funding: within(funding),
    success: within(success),
    fill: clamp((progress - funding.from) / (funding.fullAt - funding.from)),
  };
}

// Kareler henüz yayımlanmadıysa null döner; bölüm çizim yedeğiyle çalışmaya devam eder.
export function frameSource() {
  const local = process.env.REACT_APP_STORY_FRAMES_URL;
  if (local) return { kind: 'local', base: local.replace(/\/$/, '') };
  if (!manifest.published || !CLOUDINARY.cloudName) return null;
  return {
    kind: 'cloudinary',
    base: `https://res.cloudinary.com/${CLOUDINARY.cloudName}/image/upload/f_webp,q_auto:good/betik/story/${manifest.version}`,
  };
}

const fileUrl = (source, path) => `${source.base}/${path}${source.kind === 'local' ? '.webp' : ''}`;

export const frameUrl = (source, set, index) => fileUrl(source, `${set}/f_${String(index + 1).padStart(4, '0')}`);
export const stillUrl = (source, step) => fileUrl(source, `stills/s_${String(step + 1).padStart(2, '0')}`);
