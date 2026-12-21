import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import SocialShareDialog from './SocialShareDialog';
import SocialShareButton from './SocialShareButton';
import { GET_SOCIAL_SHARE } from '../../graphql/socialShare';
import { MY_PRINTED_READING } from '../../graphql/printedReadings';
import { useAuth } from '../../context/AuthContext';
import { renderShareCard } from '../../utils/shareCard';

jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../utils/shareCard', () => ({ ...jest.requireActual('../../utils/shareCard'), renderShareCard: jest.fn() }));

const item = { type: 'QUOTE', id: 'quote-id', title: 'Kitaptan bir alıntı', description: 'Paylaşılacak satırlar.', path: '/quotes/quote-id', imagePath: '/social-share/quote.jpg', webOrigin: 'https://betik.example',
  card: { scene: 'alinti', heading: 'Kitap', byline: 'Yazar', detail: '', text: 'Paylaşılacak satırlar.', username: 'okur', imageUrl: null } };
const mock = () => ({ request: { query: GET_SOCIAL_SHARE, variables: { type: 'QUOTE', id: 'quote-id' } }, result: { data: { getSocialShare: item } } });
const show = (props = {}, mocks = [mock()]) => render(<MockedProvider mocks={mocks} addTypename={false}><SocialShareDialog target={{ type: 'QUOTE', id: 'quote-id' }} onClose={jest.fn()} {...props} /></MockedProvider>);
beforeEach(() => {
  useAuth.mockReturnValue({ user: null });
  renderShareCard.mockResolvedValue(new Blob(['card'], { type: 'image/jpeg' }));
  global.fetch = jest.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['photo'], { type: 'image/jpeg' }) });
  URL.createObjectURL = jest.fn().mockReturnValue('blob:photo'); URL.revokeObjectURL = jest.fn();
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: jest.fn().mockResolvedValue() } });
});
afterEach(() => jest.restoreAllMocks());

test('WhatsApp includes the link, the photo downloads, and captions can be copied without native sharing', async () => {
  show();
  const whatsapp = await screen.findByRole('link', { name: 'WhatsApp' });
  expect(new URL(whatsapp.href).searchParams.get('text')).toContain('/share/quote/quote-id');
  expect(await screen.findByRole('link', { name: 'Görseli indir' })).toHaveAttribute('download', 'betik-quote-quote-id-story.jpg');
  expect(screen.queryByRole('button', { name: 'Diğer uygulamalar' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Metin ve bağlantıyı kopyala' }));
  expect(await screen.findByText('Paylaşım metni ve bağlantı kopyalandı.')).toBeInTheDocument();
  expect(navigator.clipboard.writeText.mock.calls[0][0]).toContain('/share/quote/quote-id');
});

test('native image sharing uses the prepared file and includes the resource link in the caption', async () => {
  Object.defineProperty(navigator, 'share', { configurable: true, value: jest.fn().mockResolvedValue() });
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: jest.fn().mockReturnValue(true) });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Görsel ve bağlantıyı paylaş' }));
  expect(navigator.share).toHaveBeenCalledWith(expect.objectContaining({ files: [expect.any(File)], text: expect.stringContaining('/share/quote/quote-id') }));
  expect(await screen.findByText('Cihazın paylaşım menüsüne aktarıldı.')).toBeInTheDocument();
});

test('cancelling the native share sheet is not shown as an error or completed publication', async () => {
  Object.defineProperty(navigator, 'share', { configurable: true, value: jest.fn().mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'AbortError' })) });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Diğer uygulamalar' }));
  await waitFor(() => expect(navigator.share).toHaveBeenCalled());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.queryByText('Cihazın paylaşım menüsüne aktarıldı.')).not.toBeInTheDocument();
});

test('private content cannot be exported but existing Betik messaging remains available', async () => {
  const send = jest.fn(), close = jest.fn();
  show({ onSendInBetik: send, onClose: close }, [{ request: mock().request, error: new Error('Bu içerik herkese açık değil.') }]);
  expect(await screen.findByRole('alert')).toHaveTextContent('herkese açık değil');
  expect(screen.queryByRole('link', { name: 'WhatsApp' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Betik’te mesajla gönder' }));
  expect(send).toHaveBeenCalled(); expect(close).toHaveBeenCalled();
});

test('sharing a chapter waits for save completion and keeps the dialog closed on save failure', async () => {
  const beforeOpen = jest.fn().mockRejectedValue(new Error('offline'));
  render(<MockedProvider><SocialShareButton type="CHAPTER" id="chapter" label="Bölümü paylaş" beforeOpen={beforeOpen} /></MockedProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Bölümü paylaş' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('kaydedilemedi');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('the dialog supports Escape and restores focus to its opener', async () => {
  render(<MockedProvider mocks={[mock()]} addTypename={false}><SocialShareButton type="QUOTE" id="quote-id" /></MockedProvider>);
  const opener = screen.getByRole('button', { name: 'Paylaş' });
  opener.focus(); fireEvent.click(opener);
  const dialog = await screen.findByRole('dialog');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});

test('the reader picks the image size and the matching file is prepared again', async () => {
  show();
  expect(await screen.findByRole('link', { name: 'Görseli indir' })).toHaveAttribute('download', 'betik-quote-quote-id-story.jpg');
  fireEvent.click(screen.getByRole('radio', { name: 'Gönderi' }));
  await waitFor(() => expect(screen.getByRole('link', { name: 'Görseli indir' })).toHaveAttribute('download', 'betik-quote-quote-id-gonderi.jpg'));
  expect(renderShareCard).toHaveBeenLastCalledWith(expect.objectContaining({ scene: 'alinti' }), expect.objectContaining({ id: 'gonderi', width: 1080, height: 1350 }), expect.anything());
});

test('a failed drawing falls back to the general image and says so', async () => {
  renderShareCard.mockRejectedValue(new Error('no canvas'));
  show();
  expect(await screen.findByRole('link', { name: 'Görseli indir' })).toHaveAttribute('download', 'betik-quote-quote-id.jpg');
  expect(screen.getByText(/genel Betik görseli kullanılıyor/)).toBeInTheDocument();
});

describe('own rating and review on a printed book', () => {
  const printed = { ...item, type: 'BOOK', id: 'book-id', card: { ...item.card, scene: 'basili', text: '', detail: 'Yayınevi, 2019' } };
  const showPrinted = reading => render(<MockedProvider addTypename={false} mocks={[
    { request: { query: GET_SOCIAL_SHARE, variables: { type: 'BOOK', id: 'book-id' } }, result: { data: { getSocialShare: printed } } },
    { request: { query: MY_PRINTED_READING, variables: { bookId: 'book-id' } }, result: { data: { myPrintedBookReading: reading } } },
  ]}><SocialShareDialog target={{ type: 'BOOK', id: 'book-id' }} onClose={jest.fn()} /></MockedProvider>);
  const reading = { id: 'r', userId: 'me', rating: 4.5, review: 'Çok sevdim.', readAt: '2026-01-01', updatedAt: '2026-01-01' };
  const lastCard = () => renderShareCard.mock.calls[renderShareCard.mock.calls.length - 1][0];
  beforeEach(() => useAuth.mockReturnValue({ user: { id: 'me', username: 'okur' } }));

  test('both start off and can be added separately or together', async () => {
    showPrinted(reading);
    const rating = await screen.findByRole('checkbox', { name: 'Puanımı ekle' }), review = screen.getByRole('checkbox', { name: 'Yorumumu ekle' });
    expect(rating).not.toBeChecked(); expect(review).not.toBeChecked();
    await waitFor(() => expect(lastCard()).toMatchObject({ scene: 'basili' }));
    expect(lastCard().rating).toBeUndefined();
    fireEvent.click(rating);
    expect(screen.getByText(/gizli olsa bile/)).toBeInTheDocument();
    await waitFor(() => expect(lastCard()).toMatchObject({ scene: 'basili', rating: 4.5, review: '', username: 'okur' }));
    fireEvent.click(review);
    await waitFor(() => expect(lastCard()).toMatchObject({ scene: 'basili-yorum', rating: 4.5, review: 'Çok sevdim.' }));
    fireEvent.click(rating);
    await waitFor(() => expect(lastCard()).toMatchObject({ scene: 'basili-yorum', rating: 0, review: 'Çok sevdim.' }));
  });

  test('a record without a review offers only the rating, and another account\'s record offers nothing', async () => {
    const { unmount } = showPrinted({ ...reading, review: '' });
    expect(await screen.findByRole('checkbox', { name: 'Puanımı ekle' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Yorumumu ekle' })).not.toBeInTheDocument();
    unmount();
    showPrinted({ ...reading, userId: 'someone-else' });
    await screen.findByRole('link', { name: 'Görseli indir' });
    await new Promise(resolve => { setTimeout(resolve, 20); });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
