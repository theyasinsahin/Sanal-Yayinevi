import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PackagesPage from './index';
import PackageCheckout from './Checkout';
import PackagePreview from './Preview';
import SubscriptionResult from './Result';
import { CHECKOUT_DETAILS, CONFIRM_STUDENT_CODE, MY_PACKAGE_STATE, PACKAGES, REQUEST_STUDENT_CODE, RESUME_SUBSCRIPTION, START_SUBSCRIPTION } from '../../graphql/subscription';
import { UPDATE_BIRTH_DATE } from '../../graphql/mutations/user';
import { leaveTo } from '../../utils/leaveTo';

let mockUser;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../utils/leaveTo', () => ({ leaveTo: jest.fn() }));
beforeEach(() => { mockUser = { id: 'u1' }; leaveTo.mockReset(); });

const plan = (code, name, monthlyMinor, yearlyMinor, extra = {}) => ({ __typename: 'Package', code, name, monthlyMinor, yearlyMinor, studentMonthlyMinor: null, trialDays: 7, entitlements: [], onSale: true, ...extra });
const plans = [plan('READER', 'Okur', 4900, 44900, { studentMonthlyMinor: 2900, entitlements: ['READER_GOALS'] }), plan('AUTHOR', 'Yazar', 11900, 109900), plan('HOST', 'Ev Sahibi', 9900, 89900), plan('BUNDLE', 'Betik Yerlisi', 17900, 164900, { onSale: false })];
const list = (items = plans, packagePreview = false) => ({ request: { query: PACKAGES }, result: { data: { appFeatures: { __typename: 'AppFeatures', packagePreview }, plans: items } } });
const closed = plans.map(item => ({ ...item, onSale: false }));
const state = (mySubscriptions = [], availableTrials = ['READER', 'AUTHOR', 'HOST', 'BUNDLE']) => ({ request: { query: MY_PACKAGE_STATE }, result: { data: { availableTrials, mySubscriptions: mySubscriptions.map(item => ({ __typename: 'PackageSubscription', id: item.plan, open: true, status: 'ACTIVE', ...item })) } } });
const documents = [['PRE_INFORMATION', 'Ön bilgilendirme'], ['WITHDRAWAL_WAIVER', 'Cayma hakkı']].map(([type, title]) => ({ __typename: 'PurchaseDocument', type, title, version: 'v1', body: `TODO(HUKUK) ${title}` }));
const details = (extra = {}) => ({ request: { query: CHECKOUT_DETAILS }, result: { data: { plans: plans.map(({ entitlements, ...item }) => item), purchaseDocuments: documents, availableTrials: ['READER'], myStudentStatus: { __typename: 'StudentStatus', verified: false, expiresAt: null }, me: { __typename: 'User', id: 'u1', birthDateNeeded: false }, ...extra } } });
const show = (path, mocks) => render(<MockedProvider mocks={mocks}><MemoryRouter initialEntries={[path]}><Routes><Route path="/paketler" element={<PackagesPage />} /><Route path="/paketler/test" element={<PackagePreview />} /><Route path="/paketler/odeme" element={<PackageCheckout />} /><Route path="/abonelik/sonuc" element={<SubscriptionResult />} /></Routes></MemoryRouter></MockedProvider>);
const card = name => within(screen.getByRole('article', { name: `${name} paketi` }));
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('the package page', () => {
  test('four packages with monthly and yearly prices, the student price and everything that stays free', async () => {
    show('/paketler', [list(), state()]);
    expect(await screen.findAllByRole('article')).toHaveLength(4);
    expect(card('Okur').getByText('₺49,00')).toBeInTheDocument();
    expect(card('Okur').getByText('Okuma hedefleri ve kişisel meydan okumalar')).toBeInTheDocument();
    expect(card('Okur').getByRole('link', { name: 'Öğrenciysen ayda ₺29,00' })).toHaveAttribute('href', '/paketler/odeme?paket=READER&donem=aylik&fiyat=ogrenci');
    // The student price stands above the button, so that all buttons share one line at the foot of the cards.
    expect(card('Okur').getAllByRole('link').map(link => link.textContent)).toEqual(['Öğrenciysen ayda ₺29,00', '7 gün ücretsiz dene']);
    expect(screen.queryByText(/Yıl sonu|özeti/)).not.toBeInTheDocument();
    expect(card('Betik Yerlisi').getByText('Yakında')).toBeInTheDocument();
    expect(card('Betik Yerlisi').queryByRole('link')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Yıllık'));
    expect(card('Yazar').getByText('₺1.099,00')).toBeInTheDocument();
    expect(card('Okur').getAllByRole('link')).toHaveLength(1);
    expect(card('Okur').getByRole('link', { name: '7 gün ücretsiz dene' })).toHaveAttribute('href', '/paketler/odeme?paket=READER&donem=yillik');
    expect(screen.getByText('Sınırsız okuma ve sınırsız kitap paylaşma')).toBeInTheDocument();
    // Voting on the roadmap is free, so no package lists it.
    expect(screen.getByText('Yol haritasında oy vermek')).toBeInTheDocument();
    expect(card('Betik Yerlisi').queryByText(/[Yy]ol harita/)).not.toBeInTheDocument();
  });

  test('an open package is managed, a used trial is not offered again', async () => {
    show('/paketler', [list(), state([{ plan: 'READER' }], ['HOST'])]);
    expect(await screen.findByRole('link', { name: 'Paketin açık, yönet' })).toHaveAttribute('href', '/profile?sekme=settings&bolum=abonelik');
    expect(card('Yazar').getByRole('link', { name: 'Paketi al' })).toBeInTheDocument();
    expect(card('Ev Sahibi').getByRole('link', { name: '7 gün ücretsiz dene' })).toBeInTheDocument();
  });

  test('a visitor signs in first and comes back to the chosen package', async () => {
    mockUser = null; show('/paketler', [list()]);
    await screen.findAllByRole('article');
    expect(card('Okur').getByRole('link', { name: '7 gün ücretsiz dene' })).toHaveAttribute('href', `/login?returnTo=${encodeURIComponent('/paketler/odeme?paket=READER&donem=aylik')}`);
  });

  test('before the sale opens there is no price and no button', async () => {
    show('/paketler', [list(closed), state()]);
    expect(await screen.findByText(/henüz satışta değil/)).toBeInTheDocument();
    expect(screen.queryByText(/₺/)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });
});

describe('the preview before the sale', () => {
  test('a visitor sees every package and reaches the test screen without signing in', async () => {
    mockUser = null; show('/paketler', [list(closed, true)]);
    expect(await screen.findAllByRole('article')).toHaveLength(4);
    expect(screen.getByText(/ücret alınmaz, paket açılmaz/)).toBeInTheDocument();
    expect(screen.queryByText('Yakında')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Yıllık'));
    fireEvent.click(card('Betik Yerlisi').getByRole('link'));
    expect(await screen.findByText('Betik Yerlisi · Yıllık · ₺1.649,00')).toBeInTheDocument();
    expect(screen.getByText(/Bu bir test ekranı/)).toBeInTheDocument();
    ['textbox', 'checkbox', 'button'].forEach(role => expect(screen.queryByRole(role)).not.toBeInTheDocument());
    expect(leaveTo).not.toHaveBeenCalled();
  });

  test('the student price keeps its own line', async () => {
    show('/paketler/test?paket=READER&donem=aylik&fiyat=ogrenci', [list(closed, true)]);
    expect(await screen.findByText('Okur · Öğrenci, aylık · ₺29,00')).toBeInTheDocument();
  });

  test.each([['paket=READER&donem=aylik', false], ['paket=yok', true], ['paket=AUTHOR&donem=aylik&fiyat=ogrenci', true]])('%s shows nothing with the preview %s', async (query, open) => {
    show(`/paketler/test?${query}`, [list(closed, open)]);
    expect(await screen.findByText('Bu paket şu anda gösterilmiyor.')).toBeInTheDocument();
    expect(screen.queryByText(/₺/)).not.toBeInTheDocument();
  });
});

describe('checkout', () => {
  const consents = documents.map(({ type: name, version }) => ({ type: name, version }));
  const invoice = { type: 'INDIVIDUAL', name: 'Ada Yazar', address: 'Örnek Mahallesi 1, Ankara', taxId: null };
  const startMock = (variables = {}, result = { data: { startSubscription: { __typename: 'CheckoutStart', url: 'https://api.test/odeme/1' } } }) => ({ request: { query: START_SUBSCRIPTION, variables: { plan: 'READER', period: 'MONTHLY', variant: 'STANDARD', consents, invoice, ...variables } }, result });
  const fill = async () => { await screen.findByText('Fatura bilgileri'); type(/^Ad soyad/, 'Ada Yazar'); type(/^Adres/, 'Örnek Mahallesi 1, Ankara'); };
  const accept = () => screen.getAllByRole('checkbox').forEach(box => fireEvent.click(box));
  const send = () => fireEvent.submit(screen.getByRole('button', { name: 'Güvenli ödemeye geç' }).closest('form')); // eslint-disable-line testing-library/no-node-access

  test('nothing is ticked beforehand and both boxes are needed', async () => {
    show('/paketler/odeme?paket=READER&donem=aylik', [details(), startMock()]);
    await fill();
    expect(screen.getByText(/İlk 7 gün ücretsiz/)).toBeInTheDocument();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(2); boxes.forEach(box => expect(box).not.toBeChecked());
    fireEvent.click(boxes[0]); send();
    expect(await screen.findByRole('alert')).toHaveTextContent('iki onay kutusunu');
    fireEvent.click(boxes[1]); send();
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('https://api.test/odeme/1'));
  });

  test('the birth date is asked once, before the payment', async () => {
    const saved = jest.fn(() => ({ data: { updateBirthDate: { __typename: 'User', id: 'u1', birthDate: '1990-05-20', birthDateNeeded: false, canCorrectBirthDate: true } } }));
    show('/paketler/odeme?paket=READER&donem=aylik', [details({ me: { __typename: 'User', id: 'u1', birthDateNeeded: true } }), { request: { query: UPDATE_BIRTH_DATE, variables: { birthDate: '1990-05-20' } }, result: saved }, startMock()]);
    await fill(); type(/^Doğum tarihin/, '1990-05-20'); accept(); send();
    await waitFor(() => expect(leaveTo).toHaveBeenCalled());
    expect(saved).toHaveBeenCalledTimes(1);
  });

  test('a company adds its tax number', async () => {
    show('/paketler/odeme?paket=AUTHOR&donem=yillik', [details(), startMock({ plan: 'AUTHOR', period: 'YEARLY', invoice: { type: 'COMPANY', name: 'Örnek Ltd.', address: 'Örnek Mahallesi 1, Ankara', taxId: '1234567890' } })]);
    await screen.findByText('Fatura bilgileri');
    expect(screen.getByText(/bugün çekilir/)).toBeInTheDocument();
    type('Fatura türü', 'COMPANY'); type(/^Şirket unvanı/, 'Örnek Ltd.'); type(/^Vergi numarası/, '1234567890'); type(/^Adres/, 'Örnek Mahallesi 1, Ankara'); accept(); send();
    await waitFor(() => expect(leaveTo).toHaveBeenCalled());
  });

  test('the student price waits for a verified school address', async () => {
    const verified = { __typename: 'StudentStatus', verified: true, expiresAt: '2028-01-01T00:00:00Z' };
    show('/paketler/odeme?paket=READER&donem=aylik&fiyat=ogrenci', [details(), { request: { query: REQUEST_STUDENT_CODE, variables: { schoolEmail: 'ada@ornek.edu.tr' } }, result: { data: { requestStudentCode: true } } }, { request: { query: CONFIRM_STUDENT_CODE, variables: { code: '123456' } }, result: { data: { confirmStudentCode: verified } } }, details({ myStudentStatus: verified })]);
    expect(await screen.findByRole('button', { name: 'Güvenli ödemeye geç' })).toBeDisabled();
    expect(screen.getByText(/₺29,00$/)).toBeInTheDocument();
    type(/^Okul e-postan/, 'ada@ornek.edu.tr'); fireEvent.click(screen.getByRole('button', { name: 'Kod gönder' }));
    fireEvent.change(await screen.findByLabelText('Doğrulama kodu'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adresi doğrula' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Güvenli ödemeye geç' })).toBeEnabled());
  });

  test('a refusal is shown; changed texts are fetched and accepted again', async () => {
    const outdated = { errors: [{ message: 'Metinler güncellendi.', extensions: { code: 'CONSENT_OUTDATED' } }] };
    show('/paketler/odeme?paket=READER&donem=aylik', [details(), startMock({}, outdated), details({ purchaseDocuments: documents.map(item => ({ ...item, version: 'v2' })) })]);
    await fill(); accept(); send();
    expect(await screen.findByRole('alert')).toHaveTextContent('Metinler güncellendi.');
    await waitFor(() => screen.getAllByRole('checkbox').forEach(box => expect(box).not.toBeChecked()));
    expect(leaveTo).not.toHaveBeenCalled();
  });

  test('starting again names the canceled subscription', async () => {
    show('/paketler/odeme?paket=READER&donem=aylik&yenile=s1', [details({ availableTrials: [] }), { request: { query: RESUME_SUBSCRIPTION, variables: { id: 's1', consents, invoice } }, result: { data: { resumeSubscription: { __typename: 'CheckoutStart', url: 'https://api.test/odeme/2' } } } }]);
    await fill(); accept(); send();
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('https://api.test/odeme/2'));
  });

  test.each(['paket=BUNDLE&donem=aylik', 'paket=yok', 'paket=AUTHOR&donem=aylik&fiyat=ogrenci'])('%s cannot be bought', async query => {
    show(`/paketler/odeme?${query}`, [details()]);
    expect(await screen.findByText('Bu paket şu anda satışta değil.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Güvenli ödemeye geç' })).not.toBeInTheDocument();
  });
});

describe('the way back from the payment', () => {
  test('says open only when the server has an open package', async () => {
    show('/abonelik/sonuc?durum=basarili&paket=READER', [state([{ plan: 'READER', status: 'TRIALING' }])]);
    expect(await screen.findByText('Okur paketin açıldı')).toBeInTheDocument();
  });
  test('an address that claims success proves nothing', async () => {
    show('/abonelik/sonuc?durum=basarili&paket=READER', [state([]), state([])]);
    expect(await screen.findByText('Ödemen kontrol ediliyor')).toBeInTheDocument();
    expect(screen.queryByText('Okur paketin açıldı')).not.toBeInTheDocument();
  });
  test.each([['basarisiz', 'Ödeme tamamlanmadı', '/paketler'], ['inceleniyor', 'Ödemeni inceliyoruz', '/contact'], ['<b>', 'Ödeme tamamlanmadı', '/paketler']])('%s', (result, title, link) => {
    show(`/abonelik/sonuc?durum=${encodeURIComponent(result)}&paket=READER`, []);
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', link);
  });
});
