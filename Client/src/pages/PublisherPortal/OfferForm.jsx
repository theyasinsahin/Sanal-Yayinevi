import React, { useState } from 'react';
import { useMutation } from '@apollo/client';
import { SEND_PUBLISHER_OFFER } from '../../graphql/publishing';
import { DEAL_NAMES, options } from '../../utils/publishing';
import { Button } from '../../components/UI/Button';
import Feedback from '../../components/UI/Feedback';
import { Input } from '../../components/UI/Input';
import { Select } from '../../components/UI/Select';
import { Textarea } from '../../components/UI/Textarea';

const EMPTY = { dealType: 'TRADITIONAL', royalty: '', advance: false, printRun: '1000', rightsYears: '2', ebookRights: false, notes: '', validDays: '30' };

/** An invitation to talks about one book. Not binding for either side. */
export default function OfferForm({ book, onSent, onCancel }) {
  const [form, setForm] = useState(EMPTY), [error, setError] = useState('');
  const [send, { loading }] = useMutation(SEND_PUBLISHER_OFFER);
  const change = event => setForm(values => ({ ...values, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const submit = async event => {
    event.preventDefault(); setError('');
    const royaltyPercent = Number(form.royalty.trim().replace(',', '.'));
    if (!form.royalty.trim() || !Number.isFinite(royaltyPercent)) { setError('Telif oranını sayı olarak yazın.'); return; }
    try {
      await send({ variables: { bookId: book.id, dealType: form.dealType, validDays: Number(form.validDays),
        terms: { royaltyPercent, advance: form.advance, printRun: Number(form.printRun), rightsYears: Number(form.rightsYears), ebookRights: form.ebookRights, notes: form.notes.trim() || null } } });
      onSent();
    } catch (failure) { setError(failure.message); }
  };
  return <form className="publishing-panel" onSubmit={submit} aria-label={`${book.title} için teklif`}>
    <h4>“{book.title}” için teklif</h4>
    <p className="publishing-note">Bu bir görüşme davetidir, bağlayıcı değildir. Yazar kabul edince yalnızca mesajlaşma açılır.</p>
    <div className="publishing-fields">
      <Select name="dealType" label="Anlaşma türü" value={form.dealType} onChange={change} options={options(DEAL_NAMES)} />
      <Input name="royalty" label="Telif oranı (%)" inputMode="decimal" value={form.royalty} onChange={change} required />
      <Input name="printRun" label="Tahmini baskı adedi" type="number" min={50} max={100000} value={form.printRun} onChange={change} required />
      <Input name="rightsYears" label="Hak süresi (yıl)" type="number" min={1} max={20} value={form.rightsYears} onChange={change} required />
      <Input name="validDays" label="Teklif kaç gün geçerli" type="number" min={3} max={90} value={form.validDays} onChange={change} required />
    </div>
    <label className="publishing-check"><input type="checkbox" name="advance" checked={form.advance} onChange={change} /> Avans ödenecek</label>
    <label className="publishing-check"><input type="checkbox" name="ebookRights" checked={form.ebookRights} onChange={change} /> E-kitap hakkı da isteniyor</label>
    <Textarea name="notes" label="Notlar" rows={3} maxLength={2000} value={form.notes} onChange={change} />
    <Feedback error={error} />
    <div className="publishing-actions"><Button type="submit" isLoading={loading}>Teklifi gönder</Button><Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button></div>
  </form>;
}
