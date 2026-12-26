import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import AdminLayout from '../../../components/Admin/AdminLayout';
import { Button } from '../../../components/UI/Button';
import { Input } from '../../../components/UI/Input';
import { Select } from '../../../components/UI/Select';
import Feedback from '../../../components/UI/Feedback';
import { COMPLIMENTARY_GRANTS, GRANT_COMPLIMENTARY, REVOKE_COMPLIMENTARY } from '../../../graphql/subscription';
import { adminDate } from '../../../utils/admin';
import { PACKAGE_NAMES, packageOptions } from '../../../utils/packages';
import '../../PrintedBooks/PrintedBooks.css';

const STATUS = { ACTIVE: 'Açık', ENDED: 'Süresi doldu', REVOKED: 'Kaldırıldı' };
const EMPTY = { username: '', plan: 'AUTHOR', days: '30', reason: '' };

function GrantForm({ refresh }) {
  const [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [grant, { loading }] = useMutation(GRANT_COMPLIMENTARY);
  const change = event => setForm(values => ({ ...values, [event.target.name]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setMessage(''); setError('');
    try {
      const { data } = await grant({ variables: { ...form, username: form.username.trim(), reason: form.reason.trim(), days: Number(form.days) } });
      setMessage(`@${data.grantComplimentary.user.username} için ${PACKAGE_NAMES[form.plan]} paketi açıldı.`);
      setForm(EMPTY);
      refresh().catch(() => {});
    } catch (failure) { setError(failure.message); }
  }
  return <form className="printed-panel" onSubmit={submit}>
    <h2>Ücretsiz paket ver</h2>
    <Input label="Kullanıcı adı" name="username" value={form.username} onChange={change} maxLength={60} required />
    <Select label="Paket" name="plan" value={form.plan} onChange={change} options={packageOptions} />
    <Input label="Süre (gün)" name="days" type="number" min={1} max={730} value={form.days} onChange={change} required />
    <Input label="Gerekçe" name="reason" value={form.reason} onChange={change} minLength={5} maxLength={500} required />
    <div className="printed-actions"><Button type="submit" disabled={loading}>Paketi ver</Button></div>
    <Feedback error={error} message={message} />
  </form>;
}

function Grant({ item, refresh }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [revoke, { loading }] = useMutation(REVOKE_COMPLIMENTARY);
  async function remove() {
    setError('');
    if (reason.trim().length < 5) { setError('Paketi kaldırmak için en az 5 karakterlik gerekçe girin.'); return; }
    try { await revoke({ variables: { id: item.id, reason: reason.trim() } }); refresh().catch(() => {}); } catch (failure) { setError(failure.message); }
  }
  return <article className="printed-panel">
    <h2>{item.user ? `${item.user.fullName} (@${item.user.username})` : 'Silinmiş hesap'}</h2>
    <p>{PACKAGE_NAMES[item.plan]} · {STATUS[item.status]} · {adminDate(item.startsAt)} – {adminDate(item.endsAt)}</p>
    <p className="printed-description">{item.reason}{item.grantedBy && ` · Veren: @${item.grantedBy.username}`}</p>
    {item.status === 'ACTIVE' && <>
      <Input label="Kaldırma gerekçesi" name={`revoke-${item.id}`} value={reason} onChange={event => setReason(event.target.value)} maxLength={500} />
      <div className="printed-actions"><Button variant="danger" onClick={remove} disabled={loading}>Paketi kaldır</Button></div>
    </>}
    <Feedback error={error} />
  </article>;
}

export default function AdminSubscriptions() {
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery(COMPLIMENTARY_GRANTS, { variables: { page }, fetchPolicy: 'network-only' });
  const result = data?.complimentaryGrants;
  return <AdminLayout title="Abonelikler">
    <p>Test kullanıcılarına ve beta yazarlara süreli ücretsiz paket verin. Her işlem gerekçesiyle yönetim geçmişine yazılır.</p>
    <GrantForm refresh={refetch} />
    {loading && <p role="status">Paketler yükleniyor…</p>}
    <Feedback error={error} />
    {result && <>
      <h2>Verilen paketler ({result.total})</h2>
      {result.items.map(item => <Grant key={item.id} item={item} refresh={refetch} />)}
      {result.total === 0 && <p>Henüz ücretsiz paket verilmedi.</p>}
      {result.totalPages > 1 && <div className="printed-actions"><Button variant="outline" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Önceki</Button><span>{page} / {result.totalPages}</span><Button variant="outline" disabled={loading || page >= result.totalPages} onClick={() => setPage(value => value + 1)}>Sonraki</Button></div>}
    </>}
  </AdminLayout>;
}
