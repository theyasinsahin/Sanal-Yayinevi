import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import AdminLayout from '../../../components/Admin/AdminLayout';
import ImageUpload from '../../../components/ImageUpload';
import { Status } from '../../../components/Publishing/Parts';
import PriceTableEditor from '../../../components/Publishing/PriceTableEditor';
import TemplatesEditor from '../../../components/Publishing/TemplatesEditor';
import { Button } from '../../../components/UI/Button';
import Feedback from '../../../components/UI/Feedback';
import { Input } from '../../../components/UI/Input';
import { Select } from '../../../components/UI/Select';
import { Textarea } from '../../../components/UI/Textarea';
import { ADMIN_OFFER_REQUESTS, ADMIN_PRICE_TABLE, ADMIN_PUBLISHERS, ADMIN_PUBLISHER_OFFERS, SAVE_PUBLISHER } from '../../../graphql/publishing';
import { GET_ALL_GENRES } from '../../../graphql/queries/genre';
import { adminDate } from '../../../utils/admin';
import { toMinor } from '../../../utils/money';
import { DEAL_NAMES, OFFER_NAMES, REQUEST_NAMES, options } from '../../../utils/publishing';
import '../../PrintedBooks/PrintedBooks.css';
import '../../../components/Publishing/Publishing.css';

const SETUP = { PARTNERSHIP: 'ortaklık işareti ve sözleşme sürümü', ACTIVE: 'kaydın açık olması', TRADITIONAL_TEMPLATE: 'yazarın masraf ödemediği bir şablon', MEMBER: 'bağlı bir hesap' };
const KINDS = [{ value: '', label: 'Henüz girilmedi' }, { value: 'FIXED', label: 'Anlaşma başına sabit tutar' }, { value: 'PERCENT_OF_FIRST_PRINT', label: 'İlk baskı değerinin yüzdesi' }];

function start(publisher) {
  const rule = publisher?.successFeeRule;
  return { name: publisher?.name || '', shortName: publisher?.shortName || '', logoUrl: publisher?.logoUrl || '', intro: publisher?.intro || '', genreIds: publisher?.genres.map(genre => genre.id) || [],
    interestThreshold: String(publisher?.interestThreshold ?? 200), responseDays: String(publisher?.responseDays ?? 14), isPartner: publisher?.isPartner || false, isActive: publisher?.isActive ?? true, contractVersion: publisher?.contractVersion || '',
    members: publisher?.members.map(member => member.username).join(', ') || '', kind: rule?.kind || '', amount: rule?.amountMinor ? String(rule.amountMinor / 100).replace('.', ',') : '', percent: rule?.percent ? String(rule.percent).replace('.', ',') : '', chargeAuthorFunded: rule?.chargeAuthorFunded || false, reason: '' };
}

export function PublisherForm({ publisher, onSaved, onCancel }) {
  const [form, setForm] = useState(() => start(publisher)), [error, setError] = useState('');
  const genres = (useQuery(GET_ALL_GENRES).data?.getAllGenres || []).filter(genre => genre.isActive || form.genreIds.includes(genre.id));
  const [save, { loading }] = useMutation(SAVE_PUBLISHER);
  const id = publisher?.id || 'new', set = (name, value) => setForm(values => ({ ...values, [name]: value }));
  const field = (name, label, extra = {}) => <Input name={`${name}-${id}`} label={label} value={form[name]} onChange={event => set(name, event.target.value)} {...extra} />;
  const check = (name, label) => <label className="publishing-check"><input type="checkbox" checked={form[name]} onChange={event => set(name, event.target.checked)} /> {label}</label>;
  const submit = async event => {
    event.preventDefault(); setError('');
    try {
      const successFeeRule = form.kind ? { kind: form.kind, chargeAuthorFunded: form.chargeAuthorFunded, ...(form.kind === 'FIXED' ? { amountMinor: toMinor(form.amount.trim()) } : { percent: Number(form.percent.trim().replace(',', '.')) }) } : null;
      const input = { name: form.name.trim(), shortName: form.shortName.trim(), logoUrl: form.logoUrl, intro: form.intro.trim(), genreIds: form.genreIds, interestThreshold: Number(form.interestThreshold), responseDays: Number(form.responseDays),
        isPartner: form.isPartner, isActive: form.isActive, contractVersion: form.contractVersion.trim(), memberUsernames: form.members.split(/[\s,]+/).map(name => name.replace(/^@/, '')).filter(Boolean), ...(successFeeRule && { successFeeRule }) };
      const { data } = await save({ variables: { ...(publisher && { id: publisher.id }), input, reason: form.reason.trim() } });
      set('reason', ''); onSaved(data.savePublisher);
    } catch (failure) { setError(failure.message); }
  };
  return <form onSubmit={submit} aria-label={publisher ? `${publisher.name} kaydı` : 'Yeni yayınevi'}>
    <div className="publishing-fields">{field('name', 'Yayınevi adı', { required: true, maxLength: 120 })}{field('shortName', 'Kısa ad', { required: true, maxLength: 40 })}
      {field('interestThreshold', 'Gereken “Basılmasını istiyorum” sayısı', { type: 'number', min: 100, max: 300, required: true })}{field('responseDays', 'Yanıt süresi (gün)', { type: 'number', min: 1, max: 90, required: true })}</div>
    <Textarea name={`intro-${id}`} label="Tanıtım" rows={3} maxLength={1000} value={form.intro} onChange={event => set('intro', event.target.value)} />
    <div style={{ width: 120, height: 120, marginBottom: '1rem' }}><ImageUpload label="Logo yükle" aspectRatio={1} maxWidth={400} currentImage={form.logoUrl} onUploadSuccess={url => set('logoUrl', url)} onError={setError} /></div>
    <details><summary>Yayımladığı türler ({form.genreIds.length})</summary>{genres.map(genre => <label key={genre.id} className="publishing-check"><input type="checkbox" checked={form.genreIds.includes(genre.id)} onChange={() => set('genreIds', form.genreIds.includes(genre.id) ? form.genreIds.filter(item => item !== genre.id) : [...form.genreIds, genre.id])} /> {genre.name}</label>)}</details>
    {field('members', 'Bağlı hesapların kullanıcı adları (virgülle ayırın)', { maxLength: 800 })}
    <p className="publishing-note">Hesapların rolü önceden “Yayınevi sahibi” olmalı. Bir hesap yalnızca bir yayınevine bağlanabilir.</p>
    {check('isPartner', 'Anlaşmalı yayınevi')}{field('contractVersion', 'Ortaklık sözleşmesinin sürümü', { maxLength: 60 })}
    {check('isActive', 'Kayıt açık')}
    <h4>Başarı ücreti kuralı</h4><p className="publishing-note">Sözleşme imzalanınca yayınevinin Betik’e ödeyeceği tutar. Kural girilmeden tutar hesaplanmaz. Yeni kural eski kayıtları değiştirmez.</p>
    <div className="publishing-fields"><Select name={`kind-${id}`} label="Hesap biçimi" value={form.kind} onChange={event => set('kind', event.target.value)} options={KINDS} />
      {form.kind === 'FIXED' && field('amount', 'Tutar (TL)', { inputMode: 'decimal', required: true })}{form.kind === 'PERCENT_OF_FIRST_PRINT' && field('percent', 'Yüzde', { inputMode: 'decimal', required: true })}</div>
    {form.kind && check('chargeAuthorFunded', 'Yazarın masrafa katıldığı anlaşmalarda da alınır')}
    {field('reason', 'Gerekçe', { required: true, minLength: 5, maxLength: 500 })}
    <Feedback error={error} />
    <div className="publishing-actions"><Button type="submit" isLoading={loading}>Kaydet</Button>{onCancel && <Button variant="outline" onClick={onCancel}>Vazgeç</Button>}</div>
  </form>;
}

function Prices({ publisher, refresh }) {
  const { data, error, refetch } = useQuery(ADMIN_PRICE_TABLE, { variables: { publisherId: publisher.id }, fetchPolicy: 'network-only' });
  if (error) return <Feedback error={error} />;
  if (!data) return <p role="status">Fiyat tablosu yükleniyor…</p>;
  return <PriceTableEditor publisher={{ ...publisher, priceTable: data.adminPriceTable }} admin onSaved={() => Promise.all([refetch(), refresh()])} />;
}

function PublisherCard({ publisher, refresh }) {
  const [part, setPart] = useState(''), [message, setMessage] = useState('');
  const show = value => { setPart(current => current === value ? '' : value); setMessage(''); };
  return <article className="publishing-panel">
    <div className="publishing-head"><h3>{publisher.name}</h3><span className={`publishing-status${publisher.setupNeeded.length ? '' : ' publishing-status--good'}`}>{publisher.setupNeeded.length ? 'Yazarlara kapalı' : 'Yazarlara açık'}</span></div>
    {publisher.setupNeeded.length > 0 && <p>Eksik: {publisher.setupNeeded.map(step => SETUP[step]).join(', ')}.</p>}
    <p className="publishing-note">{publisher.members.length ? publisher.members.map(member => `@${member.username}`).join(', ') : 'Bağlı hesap yok'} · {publisher.priceTable ? `Fiyat tablosu ${adminDate(publisher.priceTable.updatedAt)}${publisher.priceTable.expired ? ' (süresi doldu)' : ''}` : 'Fiyat tablosu yok'}{!publisher.successFeeRule && ' · Başarı ücreti kuralı yok'}</p>
    <Feedback message={message} />
    <div className="publishing-actions">{[['record', 'Kaydı düzenle'], ['prices', 'Fiyat tablosu'], ['templates', 'Anlaşma şablonları']].map(([value, label]) => <Button key={value} variant="outline" size="small" aria-expanded={part === value} onClick={() => show(value)}>{label}</Button>)}</div>
    {part === 'record' && <PublisherForm publisher={publisher} onSaved={() => { setPart(''); setMessage('Kayıt güncellendi.'); refresh(); }} onCancel={() => setPart('')} />}
    {part === 'prices' && <Prices publisher={publisher} refresh={refresh} />}
    {part === 'templates' && <TemplatesEditor publisher={publisher} admin onSaved={refresh} />}
  </article>;
}

const Pages = ({ list, page, setPage }) => list.totalPages > 1 && <div className="printed-actions"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Önceki</Button><span>{page} / {list.totalPages}</span><Button variant="outline" disabled={page >= list.totalPages} onClick={() => setPage(page + 1)}>Sonraki</Button></div>;

function Records({ title, query, name, names }) {
  const [status, setStatus] = useState(''), [page, setPage] = useState(1);
  const { data, error } = useQuery(query, { variables: { status: status || null, page }, fetchPolicy: 'network-only' });
  const list = data?.[name];
  return <section><h2>{title}{list && ` (${list.total})`}</h2>
    <Select name={`${name}-status`} label="Durum" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} options={options(names, 'Hepsi')} />
    <Feedback error={error} />
    {list?.total === 0 && <p>Kayıt yok.</p>}
    {list?.items.length > 0 && <div className="publishing-scroll" role="region" aria-label={title} tabIndex={0}><table className="publishing-table"><thead><tr><th scope="col">Kitap</th><th scope="col">Yazar</th><th scope="col">Yayınevi</th>{list.items[0].dealType && <th scope="col">Anlaşma</th>}<th scope="col">Durum</th><th scope="col">Tarih</th></tr></thead>
      <tbody>{list.items.map(item => <tr key={item.id}><td>{item.bookTitle || '—'}</td><td>{item.authorUsername ? `@${item.authorUsername}` : 'Silinmiş hesap'}</td><td>{item.publisherName}</td>{item.dealType && <td>{DEAL_NAMES[item.dealType]}</td>}<td><Status names={names} value={item.status} /></td><td>{adminDate(item.createdAt)}</td></tr>)}</tbody></table></div>}
    {list && <Pages list={list} page={page} setPage={setPage} />}
  </section>;
}

export default function AdminPublishers() {
  const [page, setPage] = useState(1), [adding, setAdding] = useState(false), [message, setMessage] = useState('');
  const { data, loading, error, refetch } = useQuery(ADMIN_PUBLISHERS, { variables: { page }, fetchPolicy: 'network-only' });
  const list = data?.adminPublishers, refresh = () => refetch().catch(() => {});
  return <AdminLayout title="Yayınevleri">
    <div className="publishing" style={{ maxWidth: 'none', padding: 0 }}>
      <div><p>Anlaşmalı yayınevlerini, fiyat tablolarını ve bütün talep ve teklifleri buradan yönetin. Mesajların ve yazar dosyalarının içeriği yönetime gösterilmez.</p>
        {adding ? <div className="publishing-panel"><h2>Yeni yayınevi</h2><PublisherForm onSaved={saved => { setAdding(false); setMessage(`${saved.name} eklendi.`); refresh(); }} onCancel={() => setAdding(false)} /></div> : <Button onClick={() => { setAdding(true); setMessage(''); }}>Yayınevi ekle</Button>}
        <Feedback error={error} message={message} /></div>
      <section><h2>Yayınevleri{list && ` (${list.total})`}</h2>{loading && !list && <p role="status">Yayınevleri yükleniyor…</p>}{list?.total === 0 && <p>Henüz yayınevi eklenmedi.</p>}
        {list?.items.map(publisher => <PublisherCard key={publisher.id} publisher={publisher} refresh={refresh} />)}{list && <Pages list={list} page={page} setPage={setPage} />}</section>
      <Records title="Yazar talepleri" query={ADMIN_OFFER_REQUESTS} name="adminOfferRequests" names={REQUEST_NAMES} />
      <Records title="Yayınevi teklifleri" query={ADMIN_PUBLISHER_OFFERS} name="adminPublisherOffers" names={OFFER_NAMES} />
    </div>
  </AdminLayout>;
}
