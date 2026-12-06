import React from 'react';
import { FiHeart, FiMessageCircle, FiEye } from 'react-icons/fi';
import { storySteps } from './steps';

// One manuscript persists throughout the desktop sequence. All artwork is decorative.
export default function StoryIllustration({ step = 0, animated = false }) {
  return <div className={`story-illustration story-state-${step}${animated ? ' story-art-animated' : ''}`} aria-hidden="true">
    <span className="story-art-label">BETİK / BİR KİTABIN YOLCULUĞU</span>
    <div className="story-manuscript">
      <span className="story-sheet story-sheet-back" />
      <span className="story-sheet story-sheet-middle" />
      <div className="story-sheet story-sheet-front ruled-paper">
        <span className="story-page-number">01</span>
        <span className="story-typed-text">{storySteps[0].line}</span>
        <span className="story-typed-caret">▌</span>
        <span className="story-page-signature">devamı gelecek…</span>
      </div>
      <div className="story-bound-cover">
        <span className="story-cover-label">BİR İLK KİTAP</span>
        <strong>Her şey<br />bir cümleyle<br />başlar.</strong>
        <span className="story-cover-rule" />
        <span>Betik</span>
      </div>
      <span className="story-publish-stamp stamp">YAYINDA</span>
      <span className="story-success-stamp stamp">HEDEFE ULAŞILDI</span>
    </div>
    <div className="story-typewriter">
      <span className="story-roller" /><span className="story-carriage" />
      <div className="story-typewriter-body"><span>betik</span><div className="story-keys">{Array.from({ length: 30 }, (_, i) => <i key={i} />)}</div><span className="story-spacebar" /></div>
    </div>
    <div className="story-readers"><span><FiEye /> 24</span><span><FiMessageCircle /> 8</span><span><FiHeart /> 12</span></div>
    <div className="story-supporters">{[0, 1, 2, 3].map(i => <span key={i} className={`story-supporter story-supporter-${i}`}><FiHeart /></span>)}</div>
    <div className="story-funding"><span>OKURLARIN DESTEĞİ</span><strong className="story-funding-value">%100</strong><div className="story-funding-track"><i /></div></div>
    <div className="story-press"><span className="story-press-title">BETİK / BASIM</span><i className="story-press-roller" /><i className="story-press-feet" /></div>
    <div className="story-printed-copies">{[0, 1, 2].map(i => <div key={i} className={`story-copy story-copy-${i}`}><strong>Her şey<br />bir cümleyle<br />başlar.</strong><span>Betik</span></div>)}</div>
    <span className="story-desk-line" />
    <span className="story-art-footer">{['İLK SATIR', 'İLK OKUR', 'BİRLİKTE MÜMKÜN', 'RAFTA BİR YER'][step]}</span>
  </div>;
}