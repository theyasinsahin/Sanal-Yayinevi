import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import RoadmapPage from './index';
import AdminRoadmap from '../Admin/Roadmap';
import { BundleBadgeSwitch } from '../../components/ReaderPackage/ReaderSwitches';
import * as docs from '../../graphql/bundle';
import { press, refusal, settle } from '../../components/Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/Admin/AdminLayout', () => ({ __esModule: true, default: ({ title, children }) => <main><h1>{title}</h1>{children}</main> }));

const item = (id, title, extra = {}) => ({ id, title, description: '', status: 'PLANNED', votes: 3, voted: false, ...extra });
let answer, calls, refetch;
beforeEach(() => {
  calls = new Map(); refetch = jest.fn().mockResolvedValue({});
  answer = { data: { roadmap: { canVote: true, items: [item('a', 'Sesli kitap', { voted: true }), item('b', 'Okuma grupları'), item('c', 'Yeni editör', { status: 'BUILDING' })] }, earlyAccess: [] } };
  useQuery.mockImplementation(() => ({ loading: false, refetch, ...answer }));
  useMutation.mockImplementation(query => { if (!calls.has(query)) calls.set(query, jest.fn().mockResolvedValue({})); return [calls.get(query), { loading: false }]; });
});
const show = element => render(<MemoryRouter>{element}</MemoryRouter>);

test('a Yerli member votes and takes the vote back; an item in progress has no button', async () => {
  show(<RoadmapPage />);
  expect(screen.getByRole('heading', { name: 'Üzerinde çalışıyoruz' })).toBeInTheDocument();
  await press('Okuma grupları: oy ver'); expect(calls.get(docs.VOTE_ROADMAP_ITEM)).toHaveBeenCalledWith({ variables: { id: 'b', voted: true } });
  await press('Sesli kitap: oyumu geri al'); expect(calls.get(docs.VOTE_ROADMAP_ITEM)).toHaveBeenLastCalledWith({ variables: { id: 'a', voted: false } });
  expect(screen.queryByRole('button', { name: /Yeni editör/ })).toBeNull();
  expect(screen.queryByRole('complementary', { name: 'Paket gerekiyor' })).toBeNull();
});

test('everybody else reads the list beside the package card, and can still take back an old vote', () => {
  answer.data.roadmap.canVote = false; answer.data.earlyAccess = [{ feature: 'yearInReview', name: 'Yılın özeti', description: 'Önce sana.' }];
  show(<RoadmapPage />);
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Betik Yerlisi');
  expect(screen.getByRole('heading', { name: 'Yılın özeti' })).toBeInTheDocument();
  expect(screen.getAllByRole('button')).toHaveLength(1); expect(screen.getByRole('button', { name: 'Sesli kitap: oyumu geri al' })).toBeInTheDocument();
});

test('closed, failed and empty are told apart', () => {
  answer = { error: refusal('FEATURE_DISABLED') }; const view = show(<RoadmapPage />); expect(screen.getByRole('status')).toHaveTextContent('henüz açık değil'); view.unmount();
  answer = { error: refusal('INTERNAL_SERVER_ERROR') }; const { unmount } = show(<RoadmapPage />); expect(screen.getByRole('alert')).toHaveTextContent('yüklenemedi'); unmount();
  answer = { data: { roadmap: { canVote: true, items: [] }, earlyAccess: [] } }; show(<RoadmapPage />); expect(screen.getByText('Listede henüz bir madde yok.')).toBeInTheDocument();
});

test('administrators add and edit items', async () => {
  answer = { data: { adminRoadmap: [item('a', 'Sesli kitap')] } }; show(<AdminRoadmap />);
  const [fresh, old] = screen.getAllByLabelText(/^Başlık/); expect(fresh).toHaveValue(''); expect(old).toHaveValue('Sesli kitap');
  fireEvent.change(fresh, { target: { value: ' Okuma grupları ' } }); await press('Ekle');
  expect(calls.get(docs.SAVE_ROADMAP_ITEM)).toHaveBeenCalledWith({ variables: { id: null, input: { title: 'Okuma grupları', description: '', status: 'PLANNED' } } });
  expect(refetch).toHaveBeenCalled(); expect(screen.getByRole('status')).toHaveTextContent('Madde eklendi.');
  fireEvent.change(screen.getAllByLabelText('Durum')[1], { target: { value: 'ARCHIVED' } }); await press('Kaydet');
  expect(calls.get(docs.SAVE_ROADMAP_ITEM)).toHaveBeenLastCalledWith({ variables: { id: 'a', input: { title: 'Sesli kitap', description: '', status: 'ARCHIVED' } } });
});

test('administrators delete an item after a question that names the votes', async () => {
  answer = { data: { adminRoadmap: [item('a', 'Sesli kitap')] } }; answer.data.adminRoadmap[0].votes = 3; show(<AdminRoadmap />);
  await press('Sesli kitap: sil'); const dialog = screen.getByRole('alertdialog'); expect(dialog).toHaveTextContent('3 oyu kalıcı olarak silinir');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Vazgeç' })); expect(calls.get(docs.DELETE_ROADMAP_ITEM)).not.toHaveBeenCalled();
  await press('Sesli kitap: sil'); fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sil' })); await settle();
  expect(calls.get(docs.DELETE_ROADMAP_ITEM)).toHaveBeenCalledWith({ variables: { id: 'a' } }); expect(refetch).toHaveBeenCalled(); expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('the frame switch is there for every member with a package, and for whoever hid it before', async () => {
  const showToast = jest.fn(); answer = { data: { me: { id: 'u', role: 'USER', packageFrame: 'READER', bundleBadgeHidden: false } } };
  const { unmount } = show(<BundleBadgeSwitch showToast={showToast} />); screen.getByLabelText('Paket çerçevemi göster').click(); await settle();
  expect(calls.get(docs.SET_BUNDLE_BADGE_HIDDEN)).toHaveBeenCalledWith({ variables: { hidden: true } }); expect(showToast).toHaveBeenCalledWith('Paket çerçeven gizlendi.', 'success'); unmount();
  Object.assign(answer.data.me, { packageFrame: null, bundleBadgeHidden: true }); const hidden = show(<BundleBadgeSwitch showToast={showToast} />); expect(screen.getByLabelText('Paket çerçevemi göster')).not.toBeChecked(); hidden.unmount();
  answer.data.me.bundleBadgeHidden = false; expect(show(<BundleBadgeSwitch showToast={showToast} />).container).toBeEmptyDOMElement();
});
