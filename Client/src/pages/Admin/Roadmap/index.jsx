import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import AdminLayout from '../../../components/Admin/AdminLayout';
import { Button } from '../../../components/UI/Button';
import Feedback from '../../../components/UI/Feedback';
import { Input } from '../../../components/UI/Input';
import { Select } from '../../../components/UI/Select';
import { Textarea } from '../../../components/UI/Textarea';
import { ADMIN_ROADMAP, SAVE_ROADMAP_ITEM } from '../../../graphql/bundle';
import '../../PrintedBooks/PrintedBooks.css';
import '../../../components/Publishing/Publishing.css';

const STATUSES = [['PLANNED', 'Oylamada'], ['BUILDING', 'Üzerinde çalışılıyor'], ['DONE', 'Tamamlandı'], ['ARCHIVED', 'Arşivde (üyeler görmez)']].map(([value, label]) => ({ value, label }));
const EMPTY = { title: '', description: '', status: 'PLANNED' };

function ItemForm({ item, onSaved }) {
  const key = item?.id || 'new', start = item ? { title: item.title, description: item.description, status: item.status } : EMPTY;
  const [form, setForm] = useState(start), [error, setError] = useState(''), [done, setDone] = useState('');
  const [save, { loading }] = useMutation(SAVE_ROADMAP_ITEM);
  const change = name => event => { setForm(values => ({ ...values, [name]: event.target.value })); setDone(''); };
  const submit = async event => {
    event.preventDefault(); setError(''); setDone('');
    try {
      await save({ variables: { id: item?.id || null, input: { ...form, title: form.title.trim(), description: form.description.trim() } } });
      if (!item) setForm(EMPTY);
      setDone(item ? 'Kaydedildi.' : 'Madde eklendi.'); onSaved();
    } catch (failure) { setError(failure.message); }
  };
  return <form className="publishing-panel" aria-label={item ? item.title : 'Yeni madde'} onSubmit={submit}>
    {item && <p><strong>{item.votes}</strong> oy</p>}
    <div className="publishing-fields">
      <Input name={`title-${key}`} label="Başlık" value={form.title} onChange={change('title')} minLength={3} maxLength={120} required />
      <Select name={`status-${key}`} label="Durum" value={form.status} onChange={change('status')} options={STATUSES} /></div>
    <Textarea name={`description-${key}`} label="Açıklama" value={form.description} onChange={change('description')} rows={2} maxLength={1000} />
    <Feedback error={error} message={done} />
    <div className="publishing-actions"><Button type="submit" size="small" variant={item ? 'outline' : 'primary'} isLoading={loading}>{item ? 'Kaydet' : 'Ekle'}</Button></div>
  </form>;
}

/** The list Betik Yerlisi members vote on. Items are archived, never deleted, so votes are kept. */
export default function AdminRoadmap() {
  const { data, loading, error, refetch } = useQuery(ADMIN_ROADMAP, { fetchPolicy: 'network-only' });
  const items = data?.adminRoadmap || [], refresh = () => refetch().catch(() => {});
  return <AdminLayout title="Yol Haritası"><div className="publishing" style={{ maxWidth: 'none', padding: 0 }}>
    <p>Oylama yalnızca “Oylamada” durumundaki maddelerde açıktır. Oylar bir dilektir; bu listeye tarih ya da söz yazmayın.</p>
    <section><h2>Yeni madde</h2><ItemForm onSaved={refresh} /></section>
    <Feedback error={error} />{loading && !data && <p role="status">Maddeler yükleniyor…</p>}
    {data && <section><h2>Maddeler ({items.length})</h2>{items.length === 0 && <p>Henüz madde yok.</p>}{items.map(item => <ItemForm key={item.id} item={item} onSaved={refresh} />)}</section>}
  </div></AdminLayout>;
}
