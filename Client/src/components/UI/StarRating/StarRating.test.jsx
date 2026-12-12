import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import StarRating, { StarDisplay, formatRating } from './index';

function Harness({ start = 0, onChange = () => {} }) {
  const [value, setValue] = useState(start);
  return <StarRating value={value} onChange={next => { setValue(next); onChange(next); }} />;
}
beforeEach(() => { jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { callback(); return 0; }); });
afterEach(() => jest.restoreAllMocks());

test('ratings are written with a decimal comma', () => {
  expect(formatRating(4.5)).toBe('4,5');
  expect(formatRating(3)).toBe('3');
});

test('every half star is a radio and only the chosen one is checked', () => {
  const change = jest.fn();
  render(<Harness onChange={change} />);
  expect(screen.getAllByRole('radio')).toHaveLength(10);
  fireEvent.click(screen.getByRole('radio', { name: '2,5 yıldız' }));
  expect(change).toHaveBeenCalledWith(2.5);
  expect(screen.getByRole('radio', { name: '2,5 yıldız' })).toBeChecked();
  expect(screen.getByRole('radio', { name: '2 yıldız' })).not.toBeChecked();
});

test('arrow keys move by half a star and stop at the ends', () => {
  const change = jest.fn();
  render(<Harness start={4.5} onChange={change} />);
  const group = screen.getByRole('radiogroup', { name: 'Puanınız' });
  fireEvent.keyDown(group, { key: 'ArrowRight' });
  fireEvent.keyDown(group, { key: 'ArrowRight' });
  expect(change.mock.calls.map(([value]) => value)).toEqual([5, 5]);
  fireEvent.keyDown(group, { key: 'ArrowLeft' });
  expect(screen.getByRole('radio', { name: '4,5 yıldız' })).toBeChecked();
  expect(screen.getByRole('radio', { name: '4,5 yıldız' })).toHaveFocus();
});

test('the first half star is the keyboard entry point before anything is chosen', () => {
  render(<Harness />);
  expect(screen.getByRole('radio', { name: '0,5 yıldız' })).toHaveAttribute('tabindex', '0');
  expect(screen.getByRole('radio', { name: '1 yıldız' })).toHaveAttribute('tabindex', '-1');
});

test('a disabled control cannot be changed', () => {
  const change = jest.fn();
  render(<StarRating value={2} onChange={change} disabled />);
  fireEvent.click(screen.getByRole('radio', { name: '3 yıldız' }));
  fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' });
  expect(change).not.toHaveBeenCalled();
});

test('the display announces the exact rating', () => {
  render(<StarDisplay value={3.5} />);
  expect(screen.getByRole('img', { name: '3,5 / 5 puan' })).toBeInTheDocument();
});
