import React from 'react';
import { act, render, screen } from '@testing-library/react';

jest.mock('graphql-ws', () => ({ createClient: () => ({ terminate: jest.fn() }) }));
jest.mock('@react-oauth/google', () => ({ GoogleOAuthProvider: ({ children }) => children }));
jest.mock('./context/AuthContext', () => ({ AuthProvider: ({ children }) => children, useAuth: () => ({ user: null, loading: false }) }));
jest.mock('./context/ToastContext', () => ({ ToastProvider: ({ children }) => children }));
jest.mock('./components/Score/ScoreUpdates', () => () => null);
jest.mock('./components/InstallPrompt', () => () => null);
jest.mock('./components/Navigation/NavigationBar', () => () => null);
jest.mock('./components/Route/PublicContentRoute', () => ({ children }) => children);
jest.mock('./pages/Landing', () => () => <h1>Betik</h1>);
jest.mock('./pages/BookDetail', () => () => <h1>Kitap: {require('react-router-dom').useParams().id}</h1>);
jest.mock('./pages/BookDashboard', () => { throw new Error('The editor must not load with the home page'); });
jest.mock('./pages/Admin/Dashboard', () => { throw new Error('Admin code must not load with the home page'); });

test('the home route renders without loading editor or admin modules', async () => {
  global.fetch = jest.fn(); window.scrollTo = jest.fn();
  const App = require('./App').default;
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Betik' })).toBeInTheDocument();
});

// The addresses of the removed print funding pages: shared links open the book, the rest is gone.
describe('addresses of the removed print funding', () => {
  const open = path => {
    window.scrollTo = jest.fn();
    render(React.createElement(require('./App').default));
    // The router lives in the App module, so an address is opened the way the browser's back button does it.
    act(() => { window.history.pushState({}, '', path); window.dispatchEvent(new PopStateEvent('popstate')); });
  };
  afterAll(() => window.history.pushState({}, '', '/'));

  test.each(['/donate/book-1', '/print/book-1'])('%s opens the book page', async path => {
    open(path);
    expect(await screen.findByRole('heading', { name: 'Kitap: book-1' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/book-detail/book-1');
  });

  test.each(['/funding-history', '/payment/success', '/payment/failure', '/admin/print-funding', '/admin/transactions'])('%s is not found', async path => {
    open(path);
    expect(await screen.findByText('404')).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
  });
});
