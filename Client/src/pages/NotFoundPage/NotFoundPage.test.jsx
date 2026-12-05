import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotFoundPage from './index';

jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/UI/Book3D', () => ({ Book3D: () => <div /> }));

test('the missing page reads as a catalog slip with real links home and to the feed', () => {
  render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bu sayfa kitapta yok.');
  expect(screen.getByText('Katalogda kayıtlı değil')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ana Sayfaya Dön' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: 'Kitapları Keşfet' })).toHaveAttribute('href', '/feed');
});
