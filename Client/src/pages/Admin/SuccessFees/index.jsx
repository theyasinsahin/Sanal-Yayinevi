import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Link } from 'react-router-dom';
import AdminLayout from '../../../components/Admin/AdminLayout';
import { Status } from '../../../components/Publishing/Parts';
import { Button } from '../../../components/UI/Button';
import Feedback from '../../../components/UI/Feedback';
import { Input } from '../../../components/UI/Input';
import { Select } from '../../../components/UI/Select';
import { SUCCESS_FEES, UPDATE_SUCCESS_FEE } from '../../../graphql/publishing';
import { adminDate } from '../../../utils/admin';
import { money } from '../../../utils/money';
import { DEAL_NAMES, FEE_NAMES, options } from '../../../utils/publishing';
import '../../PrintedBooks/PrintedBooks.css';
import '../../../components/Publishing/Publishing.css';

const NEXT = { PENDING_INVOICE: ['INVOICED', 'WAIVED'], INVOICED: ['PAID', 'WAIVED'], WAIVED: ['PENDING_INVOICE'], PAID: [] };
const SOURCES = { REQUEST: 'yazar talebi', OFFER: 'yayınevi teklifi' };

function Fee({ fee, refresh }) {
  const [form, setForm] = useState({ status: NEXT[fee.status][0] || '', note: fee.note, reason: '' }), [error, setError] = useState('');
  const [update, { loading }] = useMutation(UPDATE_SUCCESS_FEE);
  const change = name => event => setForm(values => ({ ...values, [name]: event.target.value }));
  const submit = async event => {
    event.preventDefault(); setError('');
    try { await update({ variables: { id: fee.id, status: form.status, note: form.note.trim(), reason: form.reason.trim() } }); refresh(); } catch (failure) { setError(failure.message); }
  };
  return <article className="publishing-panel">
    <div className="publishing-head"><h3>{fee.publisherName}</h3><Status names={FEE_NAMES} value={fee.status} /></div>
    <p><strong>{money(fee.amountMinor)}</strong> · {DEAL_NAMES[fee.dealType]} · Kaynak: {SOURCES[fee.sourceType]} · Yazar onayı {adminDate(fee.confirmedAt)}</p>
    {fee.note && <p>{fee.note}</p>}
    {NEXT[fee.status].length > 0 && <form onSubmit={submit}><div className="publishing-fields">
      <Select name={`status-${fee.id}`} label="Yeni durum" value={form.status} onChange={change('status')} options={NEXT[fee.status].map(value => ({ value, label: FEE_NAMES[value] }))} />
      <Input name={`note-${fee.id}`} label="Not (fatura numarası gibi)" value={form.note} onChange={change('note')} maxLength={500} />
      <Input name={`reason-${fee.id}`} label="Gerekçe" value={form.reason} onChange={change('reason')} minLength={5} maxLength={500} required /></div>
      <Feedback error={error} /><div className="publishing-actions"><Button type="submit" variant="outline" size="small" isLoading={loading}>Durumu değiştir</Button></div></form>}
  </article>;
}

/** What partner publishers owe for signed deals. Betik only keeps the record here: no payment is taken on this page. */
export default function AdminSuccessFees() {
  const [status, setStatus] = useState(''), [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery(SUCCESS_FEES, { variables: { status: status || null, page }, fetchPolicy: 'network-only' });
  const list = data?.successFees, refresh = () => refetch().catch(() => {});
  return <AdminLayout title="Başarı Ücretleri"><div className="publishing" style={{ maxWidth: 'none', padding: 0 }}>
    <p>Yayınevinin bildirdiği ve yazarın onayladığı sözleşmeler. Bu ekrandan tahsilat yapılmaz; fatura ve ödeme durumunu elle işlersiniz.</p>
    <Feedback error={error} />{loading && !list && <p role="status">Kayıtlar yükleniyor…</p>}
    {list && <>
      <dl className="publishing-facts">{list.totals.map(total => <div key={total.status}><dt>{FEE_NAMES[total.status]}</dt><dd>{money(total.amountMinor)} ({total.count})</dd></div>)}</dl>
      {list.waitingForRule.length > 0 && <section><h2>Kuralı girilmemiş sözleşmeler</h2><p><Link to="/admin/publishers">Yayınevi kaydına</Link> başarı ücreti kuralı girilince tutar kendiliğinden hesaplanır.</p>
        <ul>{list.waitingForRule.map(item => <li key={item.id}>{item.publisherName} · {DEAL_NAMES[item.dealType]} · {adminDate(item.confirmedAt)}</li>)}</ul></section>}
      <section><h2>Kayıtlar ({list.total})</h2>
        <Select name="fee-status" label="Durum" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} options={options(FEE_NAMES, 'Hepsi')} />
        {list.total === 0 && <p>Kayıt yok.</p>}{list.items.map(fee => <Fee key={`${fee.id}-${fee.status}`} fee={fee} refresh={refresh} />)}
        {list.totalPages > 1 && <div className="printed-actions"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Önceki</Button><span>{page} / {list.totalPages}</span><Button variant="outline" disabled={page >= list.totalPages} onClick={() => setPage(page + 1)}>Sonraki</Button></div>}</section>
    </>}
  </div></AdminLayout>;
}
