import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import PublisherOffers, { PARTNERS } from './index';
import { PORTAL_FEATURES } from '../../../graphql/publishing';

const show = (publisherOffers, props) => {
  const result = jest.fn(() => ({ data: { appFeatures: { __typename: 'AppFeatures', publisherOffers } } }));
  render(<MockedProvider mocks={[{ request: { query: PORTAL_FEATURES }, result }]}><MemoryRouter><PublisherOffers {...props} /></MemoryRouter></MockedProvider>);
  return result;
};

test('names the one partner publisher with its logo and speaks of one publisher', async () => {
  show(true);
  const section = await screen.findByRole('region', { name: 'Kitabın okurunu bulsun, yayınevi seni bulsun.' });
  expect(section).toHaveTextContent('Teklif iste ya da gelen teklifi değerlendir.');
  expect(screen.getByRole('heading', { name: 'Anlaşmalı yayınevimiz' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Melekler Yayıncılık' })).toHaveAttribute('href', 'https://www.melekleryayincilik.com/');
  expect(screen.getByAltText('')).toHaveAttribute('src', '/images/publishers/melekler-yayincilik-logo.avif');
  expect(section).not.toHaveTextContent(/yayınevleri|teklifleri/);
  expect(screen.getByRole('link', { name: 'Kitap Oluştur' })).toHaveAttribute('href', '/create-book');
});

test('speaks of several publishers once there is a second one', async () => {
  show(true, { partners: [...PARTNERS, { name: 'Deneme Yayınevi', logo: '/deneme.png', website: 'https://example.test/' }] });
  const section = await screen.findByRole('region', { name: 'Kitabın okurunu bulsun, yayınevleri seni bulsun.' });
  expect(section).toHaveTextContent('gelen teklifleri değerlendir');
  expect(screen.getByRole('heading', { name: 'Anlaşmalı yayınevlerimiz' })).toBeInTheDocument();
});

test('is not shown while publisher offers are switched off', async () => {
  const result = show(false);
  await waitFor(() => expect(result).toHaveBeenCalled());
  expect(screen.queryByRole('region')).not.toBeInTheDocument();
});
