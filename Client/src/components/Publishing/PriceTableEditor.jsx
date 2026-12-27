import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { PRINT_CHOICES, SAVE_PRICE_TABLE } from '../../graphql/publishing';
import { toMinor } from '../../utils/money';
import { day } from '../../utils/publishing';
import { Button } from '../UI/Button';
import Feedback from '../UI/Feedback';
import { Input } from '../UI/Input';
import { Select } from '../UI/Select';

let counter = 0;
const key = () => ++counter;
const emptyTier = () => ({ key: key(), quantity: '', unit: '' });
const emptyRow = choices => ({ key: key(), size: choices.sizes[0].code, pagesMin: '', pagesMax: '', paper: choices.papers[0].code, cover: choices.covers[0].code, innerColor: choices.innerColors[0].code, tiers: [emptyTier()] });
const fromTable = table => (table?.rows || []).map(row => ({ ...row, key: key(), pagesMin: String(row.pagesMin), pagesMax: String(row.pagesMax),
  tiers: row.tiers.map(tier => ({ key: key(), quantity: String(tier.quantity), unit: (tier.unitMinor / 100).toFixed(2).replace('.', ',') })) }));
// The day in Istanbul, where Turkey keeps UTC+3 all year.
const dateInput = value => value ? new Date(value).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) : '';

/** Members edit their own table; an administrator names the publisher and gives a reason. */
export default function PriceTableEditor({ publisher, admin = false, onSaved }) {
  const choices = useQuery(PRINT_CHOICES).data?.printChoices;
  const table = publisher.priceTable;
  const [rows, setRows] = useState(() => fromTable(table)), [validUntil, setValidUntil] = useState(() => dateInput(table?.validUntil)), [reason, setReason] = useState('');
  const [error, setError] = useState(''), [message, setMessage] = useState('');
  const [save, { loading }] = useMutation(SAVE_PRICE_TABLE);
  if (!choices) return <p role="status">Fiyat tablosu yükleniyor…</p>;
  const change = (rowKey, values) => { setRows(list => list.map(row => row.key === rowKey ? { ...row, ...values } : row)); setMessage(''); };
  const changeTier = (row, tierKey, values) => change(row.key, { tiers: row.tiers.map(tier => tier.key === tierKey ? { ...tier, ...values } : tier) });
  const submit = async event => {
    event.preventDefault(); setError(''); setMessage('');
    try {
      const input = rows.map(row => ({ size: row.size, pagesMin: Number(row.pagesMin), pagesMax: Number(row.pagesMax), paper: row.paper, cover: row.cover, innerColor: row.innerColor,
        tiers: row.tiers.map(tier => ({ quantity: Number(tier.quantity), unitMinor: toMinor(tier.unit.trim()) })) }));
      await save({ variables: { ...(admin && { publisherId: publisher.id, reason: reason.trim() }), baseVersion: table?.version || 0, validUntil: `${validUntil}T23:59:59+03:00`, rows: input } });
      await onSaved?.();
      setMessage('Fiyat tablosu kaydedildi. Yazarlar artık bu fiyatları görür.'); setReason('');
    } catch (failure) { setError(failure.message); }
  };
  const select = (row, name, label, list) => <Select name={`${name}-${row.key}`} label={label} value={row[name]} onChange={event => change(row.key, { [name]: event.target.value })} options={choices[list].map(item => ({ value: item.code, label: item.label }))} />;
  return <form onSubmit={submit} aria-label="Fiyat tablosu">
    <p>Yazarın gördüğü bütün tutarlar bu tablodan gelir. Adet başı fiyatları <strong>KDV dahil, TL</strong> olarak yaz. Tabloda olmayan bir seçim için hesap yapılmaz.</p>
    <p className="publishing-note">{table ? `Sürüm ${table.version}, son değişiklik ${day(table.updatedAt)}. ${table.expired ? 'Süresi dolduğu için yazarlar hesap yapamıyor.' : `${day(table.validUntil)} gününe kadar geçerli.`}` : 'Henüz fiyat girilmedi.'}</p>
    {rows.map((row, index) => <fieldset key={row.key} className="publishing-panel"><legend>{index + 1}. satır</legend>
      <div className="publishing-fields">{select(row, 'size', 'Boyut', 'sizes')}{select(row, 'paper', 'Kâğıt', 'papers')}{select(row, 'cover', 'Kapak', 'covers')}{select(row, 'innerColor', 'İç baskı', 'innerColors')}
        <Input name={`pagesMin-${row.key}`} label="En az sayfa" type="number" min={choices.pagesMin} max={choices.pagesMax} required value={row.pagesMin} onChange={event => change(row.key, { pagesMin: event.target.value })} />
        <Input name={`pagesMax-${row.key}`} label="En çok sayfa" type="number" min={choices.pagesMin} max={choices.pagesMax} required value={row.pagesMax} onChange={event => change(row.key, { pagesMax: event.target.value })} /></div>
      {row.tiers.map((tier, position) => <div key={tier.key} className="publishing-fields">
        <Input name={`quantity-${tier.key}`} label={`${position + 1}. adet`} type="number" min={1} required value={tier.quantity} onChange={event => changeTier(row, tier.key, { quantity: event.target.value })} />
        <Input name={`unit-${tier.key}`} label="Adet başı fiyat (TL)" inputMode="decimal" required value={tier.unit} onChange={event => changeTier(row, tier.key, { unit: event.target.value })} />
        {row.tiers.length > 1 && <Button type="button" variant="link" onClick={() => change(row.key, { tiers: row.tiers.filter(item => item.key !== tier.key) })}>Bu adedi sil</Button>}
      </div>)}
      <div className="publishing-actions"><Button type="button" variant="outline" size="small" onClick={() => change(row.key, { tiers: [...row.tiers, emptyTier()] })}>Adet ekle</Button>
        <Button type="button" variant="link" onClick={() => setRows(list => list.filter(item => item.key !== row.key))}>Satırı sil</Button></div>
    </fieldset>)}
    <div className="publishing-actions"><Button type="button" variant="outline" onClick={() => setRows(list => [...list, emptyRow(choices)])}>Satır ekle</Button></div>
    <Input name="validUntil" label="Fiyatların geçerli olduğu son gün" type="date" required value={validUntil} onChange={event => setValidUntil(event.target.value)} />
    {admin && <Input name="price-reason" label="Gerekçe" value={reason} onChange={event => setReason(event.target.value)} minLength={5} maxLength={500} required />}
    <Feedback error={error} message={message} />
    <div className="publishing-actions"><Button type="submit" isLoading={loading} disabled={!rows.length}>Tabloyu kaydet</Button></div>
  </form>;
}
