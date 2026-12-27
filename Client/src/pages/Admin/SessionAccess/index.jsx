import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import AdminLayout from '../../../components/Admin/AdminLayout';
import { Button } from '../../../components/UI/Button';
import { Input } from '../../../components/UI/Input';
import { CLOSED_HOSTS, SET_HOST_CLOSED } from '../../../graphql/sessionAccess';
import { adminDate } from '../../../utils/admin';
import '../../PrintedBooks/PrintedBooks.css';

/** Closing outranks the monthly right and the host package; the rooms that are open stay open. */
export default function AdminSessionAccess() {
  const { data } = useQuery(CLOSED_HOSTS, { fetchPolicy: 'network-only' });
  const [change, { loading }] = useMutation(SET_HOST_CLOSED, { refetchQueries: [{ query: CLOSED_HOSTS }] });
  const [form, setForm] = useState({ username: '', reason: '' }), [message, setMessage] = useState('');
  const update = event => setForm(previous => ({ ...previous, [event.target.name]: event.target.value }));
  async function decide(username, closed) {
    setMessage('');
    if (!username.trim() || form.reason.trim().length < 5) { setMessage('Kullanıcı adı ve en az 5 karakterlik gerekçe gerekli.'); return; }
    try { await change({ variables: { username: username.trim(), closed, reason: form.reason.trim() } }); setForm({ username: '', reason: '' }); setMessage(closed ? 'Oda açma kapatıldı.' : 'Oda açma yeniden açıldı.'); }
    catch (failure) { setMessage(failure.message); }
  }
  return <AdminLayout title="Oda Açması Kapatılanlar"><section className="printed-panel" aria-label="Oda açması kapatılanlar">
    <h2>Oda açmayı kapat</h2>
    <p>Herkes izin istemeden ayda bir oda açar; Ev Sahibi ve Betik Yerlisi paketlerinde sınır yok. Gerekirse bir üyenin oda açmasını buradan kapatabilirsin. Açık odaları etkilenmez.</p>
    <Input label="Kullanıcı adı" name="username" value={form.username} onChange={update} />
    <Input label="Gerekçe" name="reason" value={form.reason} maxLength={500} onChange={update} />
    <Button variant="danger" disabled={loading} onClick={() => decide(form.username, true)}>Oda açmasını kapat</Button>
    {message && <p role="status">{message}</p>}
    {data?.closedSessionHosts.map(item => <p key={item.user.id}>@{item.user.username} · {adminDate(item.closedAt)} <Button size="small" variant="outline" disabled={loading} onClick={() => decide(item.user.username, false)}>Yeniden aç</Button></p>)}
  </section></AdminLayout>;
}
