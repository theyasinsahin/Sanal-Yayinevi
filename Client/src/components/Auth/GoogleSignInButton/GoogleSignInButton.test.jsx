import React from 'react';
import { act, render, screen } from '@testing-library/react';
import GoogleSignInButton from './index';

jest.mock('@react-oauth/google', () => ({ GoogleLogin: props => <button data-testid="google" data-width={props.width} data-nonce={props.nonce} data-text={props.text} data-mode={props.ux_mode} /> }));

afterEach(() => { jest.restoreAllMocks(); delete global.ResizeObserver; });

test('Google gets an explicit pixel width so the personalized button is not clipped', () => {
  render(<GoogleSignInButton nonce={'a'.repeat(64)} text="signin_with" />);
  const button = screen.getByTestId('google');
  expect(button).toHaveAttribute('data-width', '400');
  expect(button).toHaveAttribute('data-mode', 'redirect');
  expect(button).toHaveAttribute('data-text', 'signin_with');
  expect(button).toHaveAttribute('data-nonce', 'a'.repeat(64));
});

test('the width follows the form column on narrow screens and stays inside Google\'s 200-400 range', async () => {
  let notify;
  global.ResizeObserver = class { constructor(callback) { notify = callback; } observe() {} disconnect() {} };
  jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(271);
  render(<GoogleSignInButton nonce="n" />);
  expect(screen.getByTestId('google')).toHaveAttribute('data-width', '271');
  jest.useFakeTimers();
  jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(120);
  act(() => { notify(); jest.advanceTimersByTime(200); });
  expect(screen.getByTestId('google')).toHaveAttribute('data-width', '200');
  jest.useRealTimers();
});

test('without browser storage the page explains that e-mail sign-in still works', () => {
  render(<GoogleSignInButton nonce={null} />);
  expect(screen.getByRole('status')).toHaveTextContent('E-posta ile devam edebilirsiniz');
  expect(screen.queryByTestId('google')).not.toBeInTheDocument();
});

test('an in-app browser gets a hint about opening the page in a normal browser', () => {
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0');
  render(<GoogleSignInButton nonce="n" />);
  expect(screen.getByRole('note')).toHaveTextContent('Chrome veya Safari');
});

test('a regular browser shows no hint', () => {
  render(<GoogleSignInButton nonce="n" />);
  expect(screen.queryByRole('note')).not.toBeInTheDocument();
});

test('a dead stored session is removed before Google\'s button is drawn, a valid one is kept', () => {
  const jwt = exp => `h.${btoa(JSON.stringify({ exp }))}.s`;
  localStorage.setItem('token', jwt(1)); localStorage.setItem('userId', 'u'); localStorage.setItem('user', JSON.stringify({ id: 'u' }));
  const { unmount } = render(<GoogleSignInButton nonce="n" />);
  expect(localStorage.getItem('token')).toBeNull();
  unmount();
  localStorage.setItem('token', jwt(Math.floor(Date.now() / 1000) + 3600)); localStorage.setItem('userId', 'u'); localStorage.setItem('user', JSON.stringify({ id: 'u' }));
  render(<GoogleSignInButton nonce="n" />);
  expect(localStorage.getItem('token')).not.toBeNull();
  localStorage.clear();
});
