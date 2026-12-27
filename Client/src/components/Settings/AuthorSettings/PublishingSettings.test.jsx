import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useMutation, useQuery } from '@apollo/client';
import PublishingSettings from './PublishingSettings';
import * as docs from '../../../graphql/publishing';
import { press, settle } from '../../Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
let calls, data;
beforeEach(() => {
  calls = new Map(); data = { appFeatures: { publisherOffers: true }, me: { id: 'u1', authorSettings: { publishingVisible: true }, notificationSettings: { publishingOffer: true, offerUpdate: true, emailOffers: true } }, blockedPublishers: [{ id: 'p1', name: 'Çınar' }] };
  useQuery.mockImplementation(() => ({ data, refetch: jest.fn().mockResolvedValue({}) }));
  useMutation.mockImplementation(query => { if (!calls.has(query)) calls.set(query, jest.fn().mockResolvedValue({})); return [calls.get(query), { loading: false }]; });
});
const click = async name => { fireEvent.click(screen.getByRole('checkbox', { name })); await settle(); };

test('offers, notices and e-mails are switched one by one, and a block can be taken back', async () => {
  const showToast = jest.fn(); render(<PublishingSettings showToast={showToast} />);
  await click('Yayınevlerinden teklif almak istiyorum'); expect(calls.get(docs.SAVE_PUBLISHING_VISIBLE)).toHaveBeenCalledWith({ variables: { visible: false } });
  await click('Yeni teklifi e-postayla da bildir'); expect(calls.get(docs.SAVE_OFFER_NOTICES)).toHaveBeenLastCalledWith({ variables: { settings: { emailOffers: false } } });
  await press('Çınar engelini kaldır'); expect(calls.get(docs.BLOCK_PUBLISHER)).toHaveBeenCalledWith({ variables: { publisherId: 'p1', blocked: false } });
  expect(showToast).toHaveBeenLastCalledWith('Çınar engeli kaldırıldı.', 'success');
});
test('nothing is shown while offers are switched off', () => {
  data.appFeatures.publisherOffers = false; const { container } = render(<PublishingSettings showToast={jest.fn()} />);
  expect(container).toBeEmptyDOMElement();
});
