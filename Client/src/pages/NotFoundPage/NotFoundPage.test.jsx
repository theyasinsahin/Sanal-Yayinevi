import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotFoundPage from './index';

jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));

test('the missing page is a page torn out of a book, with real links home and to the feed', () => {
  render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Kitaptan yırtılmış bir sayfaya denk geldin.');
  expect(screen.getByText('Eksik sayfa', { selector: '.stamp' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ana Sayfaya Dön' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: 'Kitapları Keşfet' })).toHaveAttribute('href', '/feed');
});

test('the torn-page illustration is decorative only and its 404 is not announced', () => {
  render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
  // eslint-disable-next-line testing-library/no-node-access
  const folio = screen.getByText('404', { selector: '.notfound-folio' });
  // eslint-disable-next-line testing-library/no-node-access
  expect(folio.closest('[aria-hidden="true"]')).toHaveClass('notfound-visual');
});
