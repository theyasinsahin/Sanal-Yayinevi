import React from 'react';
import { render, screen } from '@testing-library/react';
import StoreLinks from './StoreLinks';

test('nothing is drawn until a store address is set', () => {
  const { container } = render(<StoreLinks appStoreUrl="" playStoreUrl="" />);
  expect(container).toBeEmptyDOMElement();
});

test('only the stores that have an address are linked', () => {
  render(<StoreLinks appStoreUrl="" playStoreUrl="https://play.google.com/store/apps/details?id=tr.betik" />);
  expect(screen.getByRole('link', { name: 'Google Play’den indir' })).toHaveAttribute('href', 'https://play.google.com/store/apps/details?id=tr.betik');
  expect(screen.queryByRole('link', { name: 'App Store’dan indir' })).not.toBeInTheDocument();
});

test('the store addresses from the environment must be https on the store domain', () => {
  jest.isolateModules(() => {
    process.env.REACT_APP_APP_STORE_URL = 'https://evil.example/app';
    process.env.REACT_APP_PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=tr.betik';
    const config = require('../../../config/integrations');
    expect(config.APP_STORE_URL).toBe('');
    expect(config.PLAY_STORE_URL).toBe('https://play.google.com/store/apps/details?id=tr.betik');
  });
  delete process.env.REACT_APP_APP_STORE_URL; delete process.env.REACT_APP_PLAY_STORE_URL;
});
