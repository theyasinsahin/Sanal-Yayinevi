import React, { useState } from 'react';
import { useMutation } from '@apollo/client';
import { SAVE_DEAL_TEMPLATES } from '../../graphql/publishing';
import { DEAL_NAMES, options } from '../../utils/publishing';
import { Button } from '../UI/Button';
import Feedback from '../UI/Feedback';
import { Input } from '../UI/Input';
import { Select } from '../UI/Select';
import { Textarea } from '../UI/Textarea';

let counter = 0;
const empty = type => ({ key: ++counter, id: null, type, title: '', summary: '', royalty: '', cost: '0' });
const text = value => String(value).replace('.', ',');
const number = value => { const parsed = Number(String(value).trim().replace(',', '.')); if (!String(value).trim() || !Number.isFinite(parsed)) throw new Error('Oranları sayı olarak yaz.'); return parsed; };
const fromSaved = list => list.length ? list.map(item => ({ key: ++counter, id: item.id, type: item.type, title: item.title, summary: item.summary, royalty: text(item.royaltyPercent), cost: text(item.authorCostPercent) })) : [empty('TRADITIONAL')];

/** The kinds of deal a publisher offers. One of them always has to be without any cost for the author. */
export default function TemplatesEditor({ publisher, admin = false, onSaved }) {
  const [items, setItems] = useState(() => fromSaved(publisher.dealTemplates)), [reason, setReason] = useState('');
  const [error, setError] = useState(''), [message, setMessage] = useState('');
  const [save, { loading }] = useMutation(SAVE_DEAL_TEMPLATES);
  const change = (key, values) => { setItems(list => list.map(item => item.key === key ? { ...item, ...values } : item)); setMessage(''); };
  const submit = async event => {
    event.preventDefault(); setError(''); setMessage('');
    try {
      const templates = items.map(item => ({ ...(item.id && { id: item.id }), type: item.type, title: item.title.trim(), summary: item.summary.trim(), royaltyPercent: number(item.royalty), authorCostPercent: item.type === 'TRADITIONAL' ? 0 : number(item.cost) }));
      const { data } = await save({ variables: { ...(admin && { publisherId: publisher.id, reason: reason.trim() }), templates } });
      setItems(fromSaved(data.saveDealTemplates)); setReason('');
      await onSaved?.();
      setMessage('Anlaşma şablonları kaydedildi.');
    } catch (failure) { setError(failure.message); }
  };
  return <form onSubmit={submit} aria-label="Anlaşma şablonları">
    <p>Yazarlar teklif istemeden önce bu şablonları görür. En az bir şablonda masrafın tamamını yayınevi üstlenmeli.</p>
    {items.map((item, index) => <fieldset key={item.key} className="publishing-panel"><legend>{index + 1}. şablon</legend>
      <div className="publishing-fields"><Select name={`type-${item.key}`} label="Tür" value={item.type} onChange={event => change(item.key, { type: event.target.value })} options={options(DEAL_NAMES)} />
        <Input name={`title-${item.key}`} label="Ad" required maxLength={80} value={item.title} onChange={event => change(item.key, { title: event.target.value })} />
        <Input name={`royalty-${item.key}`} label="Telif oranı (%)" inputMode="decimal" required value={item.royalty} onChange={event => change(item.key, { royalty: event.target.value })} />
        {item.type !== 'TRADITIONAL' && <Input name={`cost-${item.key}`} label="Masrafta yazarın payı (%)" inputMode="decimal" required value={item.cost} onChange={event => change(item.key, { cost: event.target.value })} />}</div>
      <Textarea name={`summary-${item.key}`} label="Kısa açıklama" rows={2} maxLength={500} value={item.summary} onChange={event => change(item.key, { summary: event.target.value })} />
      {items.length > 1 && <Button type="button" variant="link" onClick={() => setItems(list => list.filter(other => other.key !== item.key))}>Şablonu sil</Button>}
    </fieldset>)}
    <div className="publishing-actions"><Button type="button" variant="outline" onClick={() => setItems(list => [...list, empty('CO_PUBLISHING')])}>Şablon ekle</Button></div>
    {admin && <Input name="template-reason" label="Gerekçe" value={reason} onChange={event => setReason(event.target.value)} minLength={5} maxLength={500} required />}
    <Feedback error={error} message={message} />
    <div className="publishing-actions"><Button type="submit" isLoading={loading}>Şablonları kaydet</Button></div>
  </form>;
}
