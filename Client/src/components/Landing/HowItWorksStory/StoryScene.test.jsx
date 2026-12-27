/* eslint-disable testing-library/no-container, testing-library/no-node-access */
import React from 'react';
import { act, render } from '@testing-library/react';
import StoryScene from './StoryScene';
import { KEY_COUNT, holdPoint } from './sceneStates';

const shown = (container, part) => container.querySelector(`[data-part="${part}"]`).getAttribute('visibility') === 'visible';

test('the scene is decorative and drawn in one 4:3 frame', () => {
  const { container } = render(<StoryScene step={0} />);
  const svg = container.querySelector('svg');
  expect(svg).toHaveAttribute('aria-hidden', 'true');
  expect(svg).toHaveAttribute('focusable', 'false');
  const [, , width, height] = svg.getAttribute('viewBox').split(' ').map(Number);
  expect(width / height).toBeCloseTo(4 / 3);
});

test('the typewriter has real, filled keycaps in staggered rows', () => {
  const { container } = render(<StoryScene step={0} />);
  const keys = container.querySelectorAll('use[data-key]');
  expect(keys).toHaveLength(KEY_COUNT);
  const symbol = container.querySelector('symbol');
  const face = symbol.querySelectorAll('circle')[1];
  expect(face.style.fill).toBe('var(--key-face)');
  expect(keys[0].getAttribute('href')).toBe(`#${symbol.id}`);
  // Sıralar kademeli: ikinci sıranın ilk tuşu birinci sıranınkinin sağında.
  expect(Number(keys[10].getAttribute('x'))).toBeGreaterThan(Number(keys[0].getAttribute('x')));
});

test('each still shows only the parts of its own step', () => {
  const write = render(<StoryScene step={0} />).container;
  expect(shown(write, 'typewriter')).toBe(true);
  expect(shown(write, 'book')).toBe(false);

  const publish = render(<StoryScene step={1} />).container;
  expect(shown(publish, 'book')).toBe(true);
  expect(shown(publish, 'publishStamp')).toBe(true);
  expect(shown(publish, 'receipt')).toBe(false);

  const interest = render(<StoryScene step={2} />).container;
  expect(shown(interest, 'receipt')).toBe(true);
  expect(interest.querySelector('[data-meter]').getAttribute('transform')).toContain('scale(1.0000 1)');

  const print = render(<StoryScene step={3} />).container;
  expect(shown(print, 'shelf')).toBe(true);
  expect(shown(print, 'book')).toBe(false);
});

test('no invented figures: no step draws a number', () => {
  const { container } = render(<>{[0, 1, 2, 3].map(step => <StoryScene key={step} step={step} />)}</>);
  const texts = [...container.querySelectorAll('text')].map(node => node.textContent);
  expect(texts).toContain('ALIRIM');
  texts.forEach(text => expect(text).not.toMatch(/\d/));
});

test('two scenes on one page do not share ids', () => {
  const { container } = render(<><StoryScene step={0} /><StoryScene step={1} /></>);
  const ids = [...container.querySelectorAll('[id]')].map(node => node.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('a live scene follows the scroll without re-rendering', () => {
  const progress = { current: 0 };
  const listeners = new Set();
  const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
  const frames = [];
  const raf = jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.push(callback); return frames.length; });
  const { container } = render(<StoryScene progressRef={progress} subscribe={subscribe} />);
  expect(shown(container, 'typewriter')).toBe(true);

  progress.current = holdPoint(2);
  act(() => { listeners.forEach(listener => listener()); frames.splice(0).forEach(callback => callback()); });
  expect(shown(container, 'receipt')).toBe(true);
  expect(container.querySelector('[data-meter]').getAttribute('transform')).toContain('scale(1.0000 1)');
  raf.mockRestore();
});
