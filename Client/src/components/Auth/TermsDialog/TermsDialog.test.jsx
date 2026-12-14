import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TermsDialog from '.';

const show = (props = {}) => render(<MemoryRouter><TermsDialog onAccept={jest.fn()} onClose={jest.fn()} {...props} /></MemoryRouter>);
// jsdom has no layout: report the metrics of a long text before the dialog opens.
let metrics;
beforeEach(() => {
  metrics = { scrollHeight: 2000, clientHeight: 400, scrollTop: 0 };
  ['scrollHeight', 'clientHeight', 'scrollTop'].forEach(name => jest.spyOn(Element.prototype, name, 'get').mockImplementation(() => metrics[name]));
});
afterEach(() => jest.restoreAllMocks());
const bodyOf = () => screen.getByRole('dialog').querySelector('.terms-dialog__body');

test('acceptance stays locked until the text is scrolled to its end', () => {
  show();
  metrics.scrollTop = 100;
  fireEvent.scroll(bodyOf());
  expect(screen.getByRole('button', { name: 'Okudum, kabul ediyorum' })).toBeDisabled();
  metrics.scrollTop = 1600;
  fireEvent.scroll(bodyOf());
  expect(screen.getByRole('button', { name: 'Okudum, kabul ediyorum' })).toBeEnabled();
});

test('a resize that makes the text fit without scrolling unlocks acceptance', () => {
  show();
  expect(screen.getByRole('button', { name: 'Okudum, kabul ediyorum' })).toBeDisabled();
  metrics.scrollHeight = 400;
  act(() => { window.dispatchEvent(new Event('resize')); });
  expect(screen.getByRole('button', { name: 'Okudum, kabul ediyorum' })).toBeEnabled();
});

test('the dialog can take focus itself, so Escape and Shift+Tab still work after a click on its title', () => {
  const onClose = jest.fn();
  show({ onClose });
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveAttribute('tabindex', '-1');
  dialog.focus();
  fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
  expect(dialog.contains(document.activeElement)).toBe(true);
  expect(document.activeElement).not.toBe(dialog);
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(onClose).toHaveBeenCalled();
});
