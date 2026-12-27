import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import PublisherOffers from './index';
import { PORTAL_FEATURES } from '../../../graphql/publishing';

const show = publisherOffers => {
  const result = jest.fn(() => ({ data: { appFeatures: { __typename: 'AppFeatures', publisherOffers } } }));
  render(<MockedProvider mocks={[{ request: { query: PORTAL_FEATURES }, result }]}><MemoryRouter><PublisherOffers /></MemoryRouter></MockedProvider>);
  return result;
};

test('tells writers about offers without naming a publisher', async () => {
  show(true);
  const section = await screen.findByRole('region', { name: 'Kitabın okurunu bulsun, yayınevleri seni bulsun.' });
  expect(section).toHaveTextContent('Teklif iste ya da gelen teklifleri değerlendir.');
  expect(section).not.toHaveTextContent(/Yayıncılık|Hedefe ulaşan/);
  expect(screen.getByRole('link', { name: 'Kitap Oluştur' })).toHaveAttribute('href', '/create-book');
});

test('is not shown while publisher offers are switched off', async () => {
  const result = show(false);
  await waitFor(() => expect(result).toHaveBeenCalled());
  expect(screen.queryByRole('region')).not.toBeInTheDocument();
});
