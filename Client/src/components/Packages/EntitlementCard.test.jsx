import React from 'react';
import { render, screen } from '@testing-library/react';
import { ApolloError } from '@apollo/client';
import { MemoryRouter } from 'react-router-dom';
import EntitlementCard from './EntitlementCard';
import { ENTITLEMENT_LABELS, lockedBy } from '../../utils/packages';

const show = props => render(<MemoryRouter><EntitlementCard {...props} /></MemoryRouter>);

test('a locked feature names itself, its packages and where they are', () => {
  show({ entitlement: 'AUTHOR_CHAPTER_ANALYTICS', plans: ['AUTHOR', 'BUNDLE'] });
  expect(screen.getByRole('heading', { name: ENTITLEMENT_LABELS.AUTHOR_CHAPTER_ANALYTICS })).toBeInTheDocument();
  expect(screen.getByText('Bu özellik Yazar ve Betik Yerlisi paketlerinde var.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Paketlere bak' })).toHaveAttribute('href', '/paketler');
});

test('only a missing right counts as locked', () => {
  const refused = new ApolloError({ graphQLErrors: [{ message: 'x', extensions: { code: 'ENTITLEMENT_REQUIRED', entitlement: 'READER_GOALS', plans: ['READER', 'BUNDLE'] } }] });
  expect(lockedBy(refused)).toEqual({ entitlement: 'READER_GOALS', plans: ['READER', 'BUNDLE'] });
  expect(lockedBy(new ApolloError({ graphQLErrors: [{ message: 'x', extensions: { code: 'FORBIDDEN' } }] }))).toBeNull();
  expect(lockedBy(new Error('ağ'))).toBeNull();
  expect(lockedBy(undefined)).toBeNull();
});
