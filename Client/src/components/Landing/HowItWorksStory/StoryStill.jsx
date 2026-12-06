import React, { useState } from 'react';
import StoryIllustration from './StoryIllustration';
import { FRAME_SETS, stillUrl } from './storyFrames';

// Hareketsiz görünüm: adımın bitiş karesi; kare yoksa veya yüklenemezse çizim.
export default function StoryStill({ step, source }) {
  const [failed, setFailed] = useState(false);
  if (!source || failed) return <StoryIllustration step={step} />;
  const { width, height } = FRAME_SETS.desktop;
  return <img className="story-still" src={stillUrl(source, step)} alt="" width={width} height={height} loading="lazy" onError={() => setFailed(true)} />;
}
