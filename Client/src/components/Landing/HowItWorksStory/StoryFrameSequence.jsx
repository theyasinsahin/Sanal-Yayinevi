import React, { useEffect, useRef } from 'react';
import { FRAME_SETS, frameIndexFor, frameUrl, loadOrder, nearestLoaded } from './storyFrames';

const PARALLEL_DOWNLOADS = 6;

// Arka planı silinmiş kareleri scroll ilerlemesine göre tek bir canvas'a çizer.
export default function StoryFrameSequence({ source, set, progressRef, subscribe, onReady, onFail }) {
  const canvas = useRef(null);
  const { count, width, height } = FRAME_SETS[set];

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) { onFail(); return undefined; }
    const images = new Array(count).fill(null);
    const queue = loadOrder(count);
    const pending = new Set();
    let cancelled = false;
    let drawn = -1;
    let scheduled = 0;

    const draw = () => {
      scheduled = 0;
      const index = nearestLoaded(images, frameIndexFor(progressRef.current, count));
      if (index < 0 || index === drawn) return;
      context.clearRect(0, 0, width, height);
      context.drawImage(images[index], 0, 0, width, height);
      drawn = index;
    };
    const invalidate = () => { if (!scheduled) scheduled = window.requestAnimationFrame(draw); };

    const loadNext = () => {
      if (cancelled || !queue.length) return;
      const index = queue.shift();
      const image = new Image();
      pending.add(image);
      const settle = () => { pending.delete(image); loadNext(); };
      image.onload = () => { images[index] = image; invalidate(); settle(); };
      image.onerror = settle;
      image.src = frameUrl(source, set, index);
    };

    const unsubscribe = subscribe(invalidate);
    // İlk kare gelmeden diğerleri istenmez. O da yoksa dizi yayımlanmamıştır: çizim yedeğine dönülür.
    const first = queue.shift();
    const probe = new Image();
    pending.add(probe);
    probe.onload = () => {
      pending.delete(probe);
      images[first] = probe;
      onReady();
      invalidate();
      for (let slot = 0; slot < PARALLEL_DOWNLOADS; slot += 1) loadNext();
    };
    probe.onerror = () => { cancelled = true; onFail(); };
    probe.src = frameUrl(source, set, first);

    return () => {
      cancelled = true;
      unsubscribe();
      if (scheduled) window.cancelAnimationFrame(scheduled);
      pending.forEach(image => { image.onload = null; image.onerror = null; image.src = ''; });
      images.fill(null);
    };
  }, [source, set, count, width, height, progressRef, subscribe, onReady, onFail]);

  return <canvas ref={canvas} className="story-canvas" width={width} height={height} aria-hidden="true" />;
}
