import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useMutation } from '@apollo/client';
import OfferForm from './OfferForm';
import { press, type } from '../../components/Publishing/testKit';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useMutation: jest.fn() }));
let send, onSent;
beforeEach(() => { [send, onSent] = [jest.fn().mockResolvedValue({}), jest.fn()]; useMutation.mockImplementation(() => [send, { loading: false }]); });
const show = () => render(<OfferForm book={{ id: 'b1', title: 'Fener' }} onSent={onSent} onCancel={jest.fn()} />);

test('sends every term of the offer and says that it binds nobody', async () => {
  show(); expect(screen.getByRole('form')).toHaveTextContent('bağlayıcı değildir');
  type('Telif oranı (%) *', '12,5'); type('Tahmini baskı adedi *', '1500'); type('Hak süresi (yıl) *', '3'); type('Teklif kaç gün geçerli *', '20'); type('Notlar', ' Kapağı birlikte seçeriz. ');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Avans ödenecek' }));
  await press('Teklifi gönder');
  expect(send).toHaveBeenCalledWith({ variables: { bookId: 'b1', dealType: 'TRADITIONAL', validDays: 20, terms: { royaltyPercent: 12.5, advance: true, printRun: 1500, rightsYears: 3, ebookRights: false, notes: 'Kapağı birlikte seçeriz.' } } });
  expect(onSent).toHaveBeenCalled();
});
test('a wrong rate or a refusal stays on the form', async () => {
  show(); type('Telif oranı (%) *', 'on'); await press('Teklifi gönder');
  expect(send).not.toHaveBeenCalled(); expect(screen.getByRole('alert')).toHaveTextContent('sayı olarak');
  send.mockRejectedValue(new Error('Bu yazar şu anda teklif almıyor.')); type('Telif oranı (%) *', '10'); await press('Teklifi gönder');
  expect(screen.getByRole('alert')).toHaveTextContent('Bu yazar şu anda teklif almıyor.'); expect(onSent).not.toHaveBeenCalled();
});
