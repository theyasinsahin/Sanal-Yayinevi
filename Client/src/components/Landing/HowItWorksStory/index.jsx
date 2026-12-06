import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { Button } from '../../UI/Button';
import { Container } from '../../UI/Container';
import SectionHeading from '../SectionHeading';
import StoryFrameSequence from './StoryFrameSequence';
import StoryOverlays from './StoryOverlays';
import StoryScene from './StoryScene';
import StoryStill from './StoryStill';
import { holdPoint } from './sceneStates';
import { frameSource, stepAt } from './storyFrames';
import { storySteps } from './steps';
import './HowItWorksStory.css';

const MOBILE_QUERY = '(max-width: 767px)';
const CAPTIONS = ['İlk satır', 'İlk okur', 'Birlikte mümkün', 'Rafta bir yer'];
const pad = value => String(value).padStart(2, '0');

// Sabitlenen sürüm hareket azaltma, veri tasarrufu, düşük bellek veya çok basık ekranda kullanılmaz.
export function canScrubStory() {
  if (typeof window === 'undefined' || !window.matchMedia || typeof IntersectionObserver === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)')?.matches) return false;
  if (window.matchMedia('(max-height: 539px)')?.matches) return false;
  if (navigator.connection?.saveData) return false;
  return !(navigator.deviceMemory && navigator.deviceMemory < 4);
}

export default function HowItWorksStory() {
  const root = useRef(null);
  const runway = useRef(null);
  const progress = useRef(0);
  const listeners = useRef(new Set());
  const [active, setActive] = useState(0);
  const [pinned] = useState(canScrubStory);
  const [source] = useState(frameSource);
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(MOBILE_QUERY)?.matches);
  const [framesWanted, setFramesWanted] = useState(false);
  const [framesReady, setFramesReady] = useState(false);
  const [framesFailed, setFramesFailed] = useState(false);
  const subscribe = useCallback(listener => {
    listeners.current.add(listener);
    listener();
    return () => listeners.current.delete(listener);
  }, []);
  const markReady = useCallback(() => setFramesReady(true), []);
  const markFailed = useCallback(() => { setFramesFailed(true); setFramesReady(false); }, []);
  const showFrames = Boolean(source) && framesWanted && !framesFailed;

  useEffect(() => {
    const query = window.matchMedia?.(MOBILE_QUERY);
    if (!query) return undefined;
    const update = () => { setFramesReady(false); setMobile(query.matches); };
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    const element = root.current;
    if (!element || !window.matchMedia || typeof IntersectionObserver === 'undefined') return undefined;
    let cancelled = false;
    let teardown;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      if (pinned) setFramesWanted(true);
      Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([gsapModule, triggerModule]) => {
        if (cancelled) return;
        const gsap = gsapModule.gsap;
        gsap.registerPlugin(triggerModule.ScrollTrigger);
        const media = gsap.matchMedia();
        const context = gsap.context(() => {
          media.add('(prefers-reduced-motion: no-preference)', () => {
            if (pinned) {
              // Snap yok: kaydırma tamamen kullanıcıda. scrub yalnızca titremeyi yumuşatır.
              const proxy = { value: progress.current };
              const tween = gsap.fromTo(proxy, { value: 0 }, {
                value: 1,
                ease: 'none',
                scrollTrigger: { trigger: runway.current, start: 'top top', end: 'bottom bottom', scrub: 0.5, invalidateOnRefresh: true },
                onUpdate: () => {
                  progress.current = proxy.value;
                  setActive(stepAt(proxy.value));
                  listeners.current.forEach(listener => listener());
                },
              });
              return () => tween.kill();
            }
            element.querySelectorAll('.story-cards .story-art').forEach(art => {
              gsap.fromTo(art, { y: 18, opacity: 0.6 }, { y: 0, opacity: 1, scrollTrigger: { trigger: art, start: 'top 90%', end: 'top 55%', scrub: true } });
            });
            return undefined;
          });
        }, element);
        teardown = () => { media.revert(); context.revert(); };
      }).catch(() => { /* Sahne ve adım metinleri her durumda görünür. */ });
    }, { rootMargin: '600px' });
    observer.observe(element);
    return () => { cancelled = true; observer.disconnect(); teardown?.(); };
  }, [pinned]);

  const scrollWithin = fraction => {
    const track = runway.current;
    if (!track) return;
    const top = window.scrollY + track.getBoundingClientRect().top;
    const distance = track.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + distance * fraction, behavior: 'smooth' });
  };
  // Adım düğmesi, o adımın hareketi bitmiş ve beklemede olduğu noktaya götürür.
  const goTo = index => scrollWithin(holdPoint(index));
  const skip = () => {
    const track = runway.current;
    if (!track) return;
    window.scrollTo({ top: window.scrollY + track.getBoundingClientRect().bottom, behavior: 'auto' });
  };

  const actions = <div className="story-actions">{storySteps[3].actions.map((action, index) => <Link key={action.to} to={action.to} className={`btn btn-${index ? 'outline' : 'primary'} btn-medium`}>{action.label}<FiArrowRight aria-hidden="true" /></Link>)}</div>;

  return <section ref={root} id="how-it-works" className={`how-it-works-story${pinned ? ' is-pinned' : ''}`} aria-labelledby="how-it-works-title">
    <Container maxWidth="7xl"><SectionHeading number="02" eyebrow="Nasıl çalışır" titleId="how-it-works-title" title={<>Bir cümleden <em>bir kitaba.</em></>} description="Sen yaz. Hikâyenin geri kalanını birlikte tamamlayalım." /></Container>
    {pinned && <div ref={runway} className="story-runway">
      <div className="story-sticky"><Container maxWidth="7xl"><div className="story-layout">
        <figure className="story-figure">
          <div className={`story-stage${framesReady ? ' is-ready' : ''}`}>
            <StoryScene progressRef={progress} subscribe={subscribe} />
            {showFrames && <div className="story-frame-wrap"><div className="story-frame">
              <StoryFrameSequence key={mobile ? 'mobile' : 'desktop'} source={source} set={mobile ? 'mobile' : 'desktop'} progressRef={progress} subscribe={subscribe} onReady={markReady} onFail={markFailed} />
              {framesReady && <StoryOverlays progressRef={progress} subscribe={subscribe} />}
            </div></div>}
          </div>
          <figcaption className="story-caption" aria-hidden="true">Şekil {pad(active + 1)} · {CAPTIONS[active]}</figcaption>
        </figure>
        <div className="story-text">
          <div className="story-text-top">
            <p className="story-counter" aria-hidden="true">{pad(active + 1)} / 04</p>
            <Button variant="ghost" size="small" className="story-skip" onClick={skip}>Animasyonu geç</Button>
          </div>
          <ol className="story-steps">{storySteps.map((step, index) => <li key={step.id} className={active === index ? 'is-active' : ''}>
            <Button variant="ghost" className="story-step-button" onClick={() => goTo(index)} aria-current={active === index ? 'step' : undefined}><span>{pad(index + 1)}</span>{step.title}</Button>
            <p>{step.copy}</p>
          </li>)}</ol>
          <div className="story-active-copy">{storySteps.map((step, index) => <p key={step.id} className={active === index ? 'is-active' : ''} aria-hidden={active === index ? undefined : 'true'}>{step.copy}</p>)}</div>
          {actions}
        </div>
      </div></Container></div>
    </div>}
    {!pinned && <Container maxWidth="7xl"><ol className="story-cards">{storySteps.map((step, index) => <li key={step.id}>
      <p className="story-counter">{pad(index + 1)} / 04</p>
      <h3>{step.title}</h3>
      <p className="story-card-copy">{step.copy}</p>
      <figure className="story-art"><StoryStill step={index} source={source} /><figcaption className="story-caption" aria-hidden="true">Şekil {pad(index + 1)} · {CAPTIONS[index]}</figcaption></figure>
      {index === 3 && actions}
    </li>)}</ol></Container>}
  </section>;
}
