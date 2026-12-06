import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HowItWorksStory, { canScrubStory } from './index';

const originalMatchMedia = window.matchMedia;
afterEach(() => { window.matchMedia = originalMatchMedia; });

const preferReducedMotion = () => {
  window.matchMedia = query => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} });
};

test('reduced motion shows every step stacked, without pinning or frames', () => {
  preferReducedMotion();
  expect(canScrubStory()).toBe(false);
  const { container } = render(<MemoryRouter><HowItWorksStory /></MemoryRouter>);
  ['Yaz', 'Yayınla', 'Destek Al', 'Basılsın'].forEach(title => expect(screen.getByRole('heading', { name: title })).toBeInTheDocument());
  // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
  expect(container.querySelector('.story-runway, canvas')).toBeNull();
  expect(screen.getByRole('link', { name: /Yazmaya başla/ })).toHaveAttribute('href', '/create-book');
});

test('very short viewports are not pinned because the steps cannot fit', () => {
  const originalObserver = window.IntersectionObserver;
  window.IntersectionObserver = function Observer() {};
  window.matchMedia = query => ({ matches: query.includes('max-height') });
  expect(canScrubStory()).toBe(false);
  window.matchMedia = () => ({ matches: false });
  expect(canScrubStory()).toBe(true);
  window.IntersectionObserver = originalObserver;
});
