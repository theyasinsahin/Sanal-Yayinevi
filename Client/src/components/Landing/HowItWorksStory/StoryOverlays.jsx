import React, { useEffect, useRef, useState } from 'react';
import { OVERLAYS, overlayState } from './storyFrames';

const at = ({ x, y }) => ({ left: `${x}%`, top: `${y}%` });

// Mühürler ve destek sayacı videoya gömülmez: metin keskin kalır ve --accent-base'i izler.
export default function StoryOverlays({ progressRef, subscribe }) {
  const fill = useRef(null);
  const percent = useRef(null);
  const [visible, setVisible] = useState('');

  useEffect(() => {
    const update = () => {
      const state = overlayState(progressRef.current);
      if (fill.current) fill.current.style.transform = `scaleX(${state.fill})`;
      if (percent.current) percent.current.textContent = `%${Math.round(state.fill * 100)}`;
      setVisible(['publish', 'funding', 'success'].filter(key => state[key]).join(' '));
    };
    const unsubscribe = subscribe(update);
    update();
    return unsubscribe;
  }, [progressRef, subscribe]);

  const on = key => (visible.split(' ').includes(key) ? ' is-on' : '');

  return <div className="story-overlays" aria-hidden="true">
    <span className={`story-overlay story-overlay-stamp stamp${on('publish')}`} style={at(OVERLAYS.publish)}>YAYINDA</span>
    <div className={`story-overlay story-overlay-meter${on('funding')}`} style={at(OVERLAYS.funding)}>
      <span>OKURLARIN DESTEĞİ</span><strong ref={percent}>%0</strong>
      <div className="story-funding-track"><i ref={fill} /></div>
    </div>
    <span className={`story-overlay story-overlay-stamp stamp${on('success')}`} style={at(OVERLAYS.success)}>HEDEFE ULAŞILDI</span>
  </div>;
}
