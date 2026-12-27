import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { CONFIRM_DEAL_SIGNED, OFFER_MESSAGES, REPORT_DEAL_SIGNED, SEND_OFFER_MESSAGE, SHARE_OFFER_CONTACT } from '../../graphql/publishing';
import { useAuth } from '../../context/AuthContext';
import { money, toMinor } from '../../utils/money';
import { DEAL_NAMES, day, options } from '../../utils/publishing';
import { Button } from '../UI/Button';
import ConfirmDialog from '../UI/ConfirmDialog';
import Feedback from '../UI/Feedback';
import { Input } from '../UI/Input';
import { Select } from '../UI/Select';
import { Textarea } from '../UI/Textarea';

const time = value => new Date(value).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

function Contact({ target, refresh }) {
  const { user } = useAuth() || {};
  const [open, setOpen] = useState(false), [form, setForm] = useState({ email: user?.email || '', phone: '' }), [error, setError] = useState('');
  const [share, { loading }] = useMutation(SHARE_OFFER_CONTACT);
  const change = event => setForm(values => ({ ...values, [event.target.name]: event.target.value }));
  const submit = async event => {
    event.preventDefault(); setError('');
    try { await share({ variables: { ...target, email: form.email.trim() || null, phone: form.phone.trim() || null } }); await refresh(); } catch (failure) { setError(failure.message); }
  };
  if (!open) return <div className="publishing-actions"><Button type="button" variant="outline" onClick={() => setOpen(true)}>İletişim bilgimi paylaş</Button></div>;
  return <form onSubmit={submit}>
    <p>Yazdığın bilgiyi yalnızca bu yayınevi görür. Birini boş bırakabilirsin. Paylaştıktan sonra geri alınamaz.</p>
    <div className="publishing-fields"><Input name="email" type="email" label="E-posta" value={form.email} onChange={change} maxLength={254} />
      <Input name="phone" type="tel" label="Telefon" value={form.phone} onChange={change} maxLength={20} /></div>
    <Feedback error={error} />
    <div className="publishing-actions"><Button type="submit" isLoading={loading}>Paylaş</Button><Button type="button" variant="outline" onClick={() => setOpen(false)}>Vazgeç</Button></div>
  </form>;
}

function ReportDeal({ target, dealType, refresh }) {
  const [open, setOpen] = useState(false), [form, setForm] = useState({ dealType: dealType || 'TRADITIONAL', value: '' }), [error, setError] = useState('');
  const [report, { loading }] = useMutation(REPORT_DEAL_SIGNED);
  const change = event => setForm(values => ({ ...values, [event.target.name]: event.target.value }));
  const submit = async event => {
    event.preventDefault(); setError('');
    try { await report({ variables: { ...target, dealType: form.dealType, firstPrintMinor: form.value.trim() ? toMinor(form.value.trim()) : null } }); await refresh(); } catch (failure) { setError(failure.message); }
  };
  if (!open) return <div className="publishing-actions"><Button type="button" variant="outline" onClick={() => setOpen(true)}>Sözleşme imzalandı</Button></div>;
  return <form onSubmit={submit}>
    <p>Yazardan onay istenir. Yazar onaylamadan anlaşma kaydı kesinleşmez.</p>
    <div className="publishing-fields"><Select name="dealType" label="Anlaşma türü" value={form.dealType} onChange={change} options={options(DEAL_NAMES)} />
      <Input name="value" label="İlk baskının toplam değeri (TL)" inputMode="decimal" value={form.value} onChange={change} /></div>
    <Feedback error={error} />
    <div className="publishing-actions"><Button type="submit" isLoading={loading}>Yazara onaya gönder</Button><Button type="button" variant="outline" onClick={() => setOpen(false)}>Vazgeç</Button></div>
  </form>;
}

const DEAL_STATES = { REPORTED: 'onay bekliyor', CONFIRMED: 'yazar onayladı', REJECTED: 'yazar onaylamadı' };
function Deal({ target, deal, side, refresh }) {
  const [asking, setAsking] = useState(null), [error, setError] = useState('');
  const [answer, { loading }] = useMutation(CONFIRM_DEAL_SIGNED);
  const confirm = async () => {
    setError('');
    try { await answer({ variables: { ...target, confirmed: asking } }); await refresh(); } catch (failure) { setError(failure.message); }
    setAsking(null);
  };
  return <div className="publishing-panel">
    <h4>İmzalanan sözleşme</h4>
    <p>{DEAL_NAMES[deal.type]}, {day(deal.reportedAt)} günü bildirildi: {DEAL_STATES[deal.state]}.{deal.firstPrintMinor != null && ` İlk baskının değeri ${money(deal.firstPrintMinor)}.`}</p>
    {side === 'AUTHOR' && deal.state === 'REPORTED' && <><p>Yayınevi seninle sözleşme imzaladığını bildirdi. Doğruysa onayla, imzalamadıysan reddet.</p>
      <div className="publishing-actions"><Button type="button" onClick={() => setAsking(true)}>Evet, imzaladım</Button><Button type="button" variant="outline" onClick={() => setAsking(false)}>Hayır, imzalamadım</Button></div></>}
    <Feedback error={error} />
    {asking !== null && <ConfirmDialog title={asking ? 'Sözleşme imzaladın mı?' : 'Bildirimi reddet'} message={asking ? 'Yalnızca kâğıt üzerinde ya da e-imzayla imzaladığın bir sözleşme varsa onayla.' : 'Yayınevine sözleşme imzalamadığın bildirilir.'}
      confirmLabel={asking ? 'Onaylıyorum' : 'Reddet'} busy={loading} onConfirm={confirm} onCancel={() => setAsking(null)} />}
  </div>;
}

/** Everything that happens after a request or offer was sent: messages, contact details and the signed deal. */
export default function OfferTalk({ type, record, side, canWrite, closedNote, canShare, canReport, refresh }) {
  const target = { parentType: type, parentId: record.id };
  const [page, setPage] = useState(1), [text, setText] = useState(''), [error, setError] = useState('');
  const { data, error: loadError, refetch } = useQuery(OFFER_MESSAGES, { variables: { ...target, page }, fetchPolicy: 'cache-and-network' });
  const [send, { loading }] = useMutation(SEND_OFFER_MESSAGE);
  const talk = data?.offerMessages;
  const submit = async event => {
    event.preventDefault(); setError('');
    if (!text.trim()) return;
    try { await send({ variables: { ...target, text: text.trim() } }); setText(''); setPage(1); await Promise.all([refetch({ ...target, page: 1 }), refresh()]); } catch (failure) { setError(failure.message); }
  };
  return <section aria-label="Görüşme">
    {record.deal && <Deal target={target} deal={record.deal} side={side} refresh={refresh} />}
    <h4>Mesajlar</h4>
    {loadError && !talk && <p role="alert">Mesajlar yüklenemedi. <Button type="button" variant="link" onClick={() => refetch().catch(() => {})}>Tekrar dene</Button></p>}
    {talk?.total === 0 && <p className="publishing-note">Henüz mesaj yok.</p>}
    {talk?.items.length > 0 && <ol className="publishing-messages">{[...talk.items].reverse().map(message => <li key={message.id} className={message.mine ? 'is-mine' : ''}>
      <small>{message.mine ? 'Sen' : message.side === 'AUTHOR' ? 'Yazar' : 'Yayınevi'} · {time(message.createdAt)}</small>{message.text}</li>)}</ol>}
    {talk?.totalPages > 1 && <div className="publishing-actions"><Button type="button" variant="outline" size="small" disabled={page >= talk.totalPages} onClick={() => setPage(page + 1)}>Daha eski</Button><span>{page} / {talk.totalPages}</span><Button type="button" variant="outline" size="small" disabled={page <= 1} onClick={() => setPage(page - 1)}>Daha yeni</Button></div>}
    {canWrite ? <form onSubmit={submit}><Textarea name={`message-${record.id}`} label="Mesajın" rows={3} maxLength={4000} value={text} onChange={event => setText(event.target.value)} />
      <Feedback error={error} /><div className="publishing-actions"><Button type="submit" isLoading={loading} disabled={!text.trim()}>Gönder</Button></div></form> : <p className="publishing-note">{closedNote}</p>}
    {record.contact ? <p><strong>{side === 'AUTHOR' ? 'Paylaştığın iletişim bilgisi' : 'Yazarın iletişim bilgisi'}:</strong> {[record.contact.email, record.contact.phone].filter(Boolean).join(' · ')}</p>
      : canShare && <Contact target={target} refresh={refresh} />}
    {canReport && !['REPORTED', 'CONFIRMED'].includes(record.deal?.state) && <ReportDeal target={target} dealType={record.dealType} refresh={refresh} />}
  </section>;
}
