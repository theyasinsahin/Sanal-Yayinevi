import React from 'react';
import { ApolloClient, ApolloLink, InMemoryCache, Observable, gql } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReportButton from './ReportButton';
import ReviewBadge from './ReviewBadge';
import PersonalInfoPrompt from './PersonalInfoPrompt';
import { REPORT_CONTENT } from '../../graphql/moderation';
import { createPersonalInfoLink } from '../../utils/personalInfoLink';
import { REGISTRATION_PROMPT } from '../../utils/registrationIntent';

let mockUser;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
beforeEach(() => { mockUser = { id: 'reader' }; sessionStorage.clear(); });

const show = (mocks = [], props = {}) => render(<MockedProvider mocks={mocks}><MemoryRouter><ReportButton type="COMMENT" id="c1" ownerId="writer" {...props} /></MemoryRouter></MockedProvider>);
const reportMock = (alreadyReported, note = 'Rahatsız edici') => ({
  request: { query: REPORT_CONTENT, variables: { targetType: 'COMMENT', targetId: 'c1', reason: 'HATE', note } },
  result: { data: { reportContent: { alreadyReported } } },
});

test('a report needs a reason and is sent with the note', async () => {
  show([reportMock(false)]);
  fireEvent.click(screen.getByRole('button', { name: 'Şikayet et' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Şikayeti gönder' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Lütfen bir neden seç.');
  fireEvent.change(screen.getByLabelText('Neden'), { target: { value: 'HATE' } });
  fireEvent.change(screen.getByLabelText('Açıklama (isteğe bağlı)'), { target: { value: ' Rahatsız edici ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Şikayeti gönder' }));
  expect(await screen.findByText(/bildirimin ekibimize ulaştı/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

test('a second report of the same content says so', async () => {
  show([reportMock(true, '')]);
  fireEvent.click(screen.getByRole('button', { name: 'Şikayet et' }));
  fireEvent.change(await screen.findByLabelText('Neden'), { target: { value: 'HATE' } });
  fireEvent.click(screen.getByRole('button', { name: 'Şikayeti gönder' }));
  expect(await screen.findByText(/daha önce bildirmiştin/)).toBeInTheDocument();
});

test('own content has no report button and a guest is invited to register', () => {
  const { unmount } = show([], { ownerId: 'reader' });
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  unmount();
  mockUser = null;
  const prompted = jest.fn();
  window.addEventListener(REGISTRATION_PROMPT, prompted, { once: true });
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Şikayet et' }));
  expect(prompted.mock.calls[0][0].detail.action).toBe('report');
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

test('the review badge appears only on a held text', () => {
  const { rerender } = render(<ReviewBadge item={{ underReview: false }} />);
  expect(screen.queryByRole('note')).not.toBeInTheDocument();
  rerender(<ReviewBadge item={{ underReview: true }} />);
  expect(screen.getByRole('note')).toHaveTextContent('yalnız sen görüyorsun');
});

describe('personal details', () => {
  const ADD = gql`mutation Add($content: String!, $maskPersonalInfo: Boolean) { add(content: $content, maskPersonalInfo: $maskPersonalInfo) }`;
  const OPEN_ROOM = gql`mutation Open($input: RoomInput!) { open(input: $input) }`;
  const setup = () => {
    const sent = [];
    const server = new ApolloLink(operation => new Observable(observer => {
      sent.push(operation.variables);
      const mask = operation.variables.maskPersonalInfo || operation.variables.input?.maskPersonalInfo;
      observer.next(mask ? { data: { [operation.operationName.toLowerCase()]: 'ok' } }
        : { errors: [{ message: 'Kişisel bilgi paylaşmak üzeresin: telefon numarası.', extensions: { code: 'PERSONAL_INFO_CONFIRM', types: ['PHONE'] } }] });
      observer.complete();
    }));
    return { sent, client: new ApolloClient({ link: createPersonalInfoLink().concat(server), cache: new InMemoryCache() }) };
  };

  test('hiding them sends the same request again, also inside an input object', async () => {
    render(<PersonalInfoPrompt />);
    const { sent, client } = setup();
    const first = client.mutate({ mutation: ADD, variables: { content: 'Ara beni' } });
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('telefon numarası');
    fireEvent.click(screen.getByRole('button', { name: 'Gizleyerek yayımla' }));
    await expect(first).resolves.toMatchObject({ data: { add: 'ok' } });
    const second = client.mutate({ mutation: OPEN_ROOM, variables: { input: { title: 'Oda' } } });
    fireEvent.click(await screen.findByRole('button', { name: 'Gizleyerek yayımla' }));
    await expect(second).resolves.toMatchObject({ data: { open: 'ok' } });
    expect(sent).toEqual([{ content: 'Ara beni' }, { content: 'Ara beni', maskPersonalInfo: true }, { input: { title: 'Oda' } }, { input: { title: 'Oda', maskPersonalInfo: true } }]);
  });

  test('editing instead returns the error to the form and sends nothing more', async () => {
    render(<PersonalInfoPrompt />);
    const { sent, client } = setup();
    const refused = client.mutate({ mutation: ADD, variables: { content: 'Ara beni' } }).catch(error => error);
    fireEvent.click(await screen.findByRole('button', { name: 'Metni düzenle' }));
    expect((await refused).message).toContain('telefon numarası');
    expect(sent).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });
});
