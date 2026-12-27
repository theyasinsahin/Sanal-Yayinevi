import React from 'react';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import Footer from './index';
import { FOOTER_FEATURES } from '../../../graphql/subscription';

const show = (subscriptions, roadmap = false, packagePreview = false) => render(<MockedProvider mocks={[{ request: { query: FOOTER_FEATURES }, result: { data: { appFeatures: { __typename: 'AppFeatures', subscriptions, packagePreview, roadmap } } } }]}><MemoryRouter><Footer /></MemoryRouter></MockedProvider>);
jest.mock('./SocialLinks', () => () => null);
jest.mock('./StoreLinks', () => () => null);
jest.mock('./Newsletter', () => () => null);

test('packages are linked while they are on sale', async () => {
  show(true);
  expect(await screen.findByRole('link', { name: 'Paketler' })).toHaveAttribute('href', '/paketler');
});
test('packages are linked while only their preview is open', async () => {
  show(false, false, true);
  expect(await screen.findByRole('link', { name: 'Paketler' })).toHaveAttribute('href', '/paketler');
});
test('the roadmap is linked when it is open, whether packages are on sale or not', async () => {
  show(false, true);
  expect(await screen.findByRole('link', { name: 'Yol Haritası' })).toHaveAttribute('href', '/yol-haritasi');
  expect(screen.queryByRole('link', { name: 'Paketler' })).not.toBeInTheDocument();
});
test('nothing points to closed pages', async () => {
  show(false);
  await new Promise(done => { setTimeout(done, 50); });
  expect(screen.getByRole('link', { name: 'Yazı Odaları' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Paketler|Yol Haritası/ })).not.toBeInTheDocument();
});
