import React from 'react';
import { MockedProvider } from '@apollo/client/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ModerationDecisions from '.';
import { APPEAL_MODERATION, MY_MODERATION_CASES } from '../../graphql/moderation';

jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));

const removed = { __typename: 'MyModerationCase', id: 'k1', targetType: 'COMMENT', state: 'RESOLVED', resolution: 'REMOVED', resolutionNote: 'Hakaret içeriyor.', resolvedAt: '2026-12-24T10:00:00.000Z',
  snapshot: 'Kaldırılan yorum', canAppeal: true, appealText: null, appealAccepted: null, appealNote: null, createdAt: '2026-12-24T09:00:00.000Z' };
const list = items => ({ request: { query: MY_MODERATION_CASES, variables: { page: 1 } }, result: { data: { myModerationCases: { __typename: 'MyModerationPage', total: items.length, page: 1, totalPages: 1, items } } } });
const show = (mocks, entry = '/denetim-kararlari') => render(<MockedProvider mocks={mocks}><MemoryRouter initialEntries={[entry]}><ModerationDecisions /></MemoryRouter></MockedProvider>);

test('the notification leads to its decision, and the author can appeal once', async () => {
  const text = 'Bu bir alıntıydı, hakaret değildi.';
  show([list([removed]), { request: { query: APPEAL_MODERATION, variables: { id: 'k1', text } }, result: { data: { appealModeration: { ...removed, state: 'APPEALED', canAppeal: false, appealText: text } } } }], '/denetim-kararlari#karar-k1');
  const card = await screen.findByRole('article');
  await waitFor(() => expect(card).toHaveFocus());
  expect(card).toHaveTextContent('Hakaret içeriyor.');
  fireEvent.click(screen.getByRole('button', { name: 'Karara itiraz et' }));
  fireEvent.click(screen.getByRole('button', { name: 'İtirazı gönder' }));
  expect(screen.getByRole('alert')).toHaveTextContent('en az 10 karakter');
  fireEvent.change(screen.getByLabelText('İtiraz gerekçen'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'İtirazı gönder' }));
  expect(await screen.findByText('İtirazın inceleniyor')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Karara itiraz et' })).not.toBeInTheDocument();
});

test('says when there is no decision', async () => {
  show([list([])]);
  expect(await screen.findByText('İçeriklerinle ilgili bir inceleme yok.')).toBeInTheDocument();
});
