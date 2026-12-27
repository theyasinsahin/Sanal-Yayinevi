import React from 'react';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import Footer from './index';
import { PACKAGES_ON_SALE } from '../../../graphql/subscription';

const show = subscriptions => render(<MockedProvider mocks={[{ request: { query: PACKAGES_ON_SALE }, result: { data: { appFeatures: { __typename: 'AppFeatures', subscriptions } } } }]}><MemoryRouter><Footer /></MemoryRouter></MockedProvider>);
jest.mock('./SocialLinks', () => () => null);
jest.mock('./StoreLinks', () => () => null);
jest.mock('./Newsletter', () => () => null);

test('packages are linked while they are on sale', async () => {
  show(true);
  expect(await screen.findByRole('link', { name: 'Paketler' })).toHaveAttribute('href', '/paketler');
});
test('nothing points to packages before the sale', async () => {
  show(false);
  await new Promise(done => { setTimeout(done, 50); });
  expect(screen.getByRole('link', { name: 'Yazı Odaları' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Paketler' })).not.toBeInTheDocument();
});
