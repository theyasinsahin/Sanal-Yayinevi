import React, { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import { MainLayout } from '../../components/Layout/MainLayout';
import EntitlementCard from '../../components/Packages/EntitlementCard';
import { downloadFile, saveBlob } from '../../components/BookExport/download';
import useAction from '../../components/Sessions/Host/useAction';
import { Button } from '../../components/UI/Button';
import ConfirmDialog from '../../components/UI/ConfirmDialog';
import { Container } from '../../components/UI/Container';
import Feedback from '../../components/UI/Feedback';
import { Input } from '../../components/UI/Input';
import { PageMasthead } from '../../components/UI/PageMasthead';
import Pager from '../../components/UI/Pager';
import { Textarea } from '../../components/UI/Textarea';
import { useAuth } from '../../context/AuthContext';
import { DELETE_NOTEBOOK_COLLECTION, NOTEBOOK, REMOVE_NOTEBOOK_ENTRY, SAVE_NOTEBOOK_COLLECTION, SAVE_NOTEBOOK_ENTRY } from '../../graphql/readerPackage';
import { SHARE_FORMATS, renderShareCard } from '../../utils/shareCard';
import '../../components/ReaderPackage/ReaderPackage.css';

const SOURCES = { '': 'Hepsi', LINE: 'Çizdiğim satırlar', QUOTE: 'Kaydettiğim alıntılar' };
const day = value => new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

function EntryForm({ entry, collections, busy, onSave, onCancel }) {
  const id = useId();
  const [note, setNote] = useState(entry.note), [chosen, setChosen] = useState(entry.collectionIds);
  const toggle = key => setChosen(current => current.includes(key) ? current.filter(item => item !== key) : [...current, key]);
  return <form className="notebook-form" onSubmit={event => { event.preventDefault(); onSave({ note: note.trim(), collectionIds: chosen }); }}>
    <Textarea name={`${id}-note`} label="Notun" value={note} maxLength={2000} rows={3} onChange={event => setNote(event.target.value)} />
    {collections.length > 0 && <fieldset className="notebook-checks"><legend>Koleksiyonlar</legend>
      {collections.map(item => <label key={item.id}><input type="checkbox" checked={chosen.includes(item.id)} onChange={() => toggle(item.id)} /> {item.name}</label>)}</fieldset>}
    <div className="reader-actions"><Button type="submit" isLoading={busy}>Kaydet</Button><Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Vazgeç</Button></div>
  </form>;
}

function Entry({ entry, collections, writable, busy, editing, onEdit, onSave, onRemove, onPicture }) {
  const names = collections.filter(item => entry.collectionIds.includes(item.id)).map(item => item.name);
  const about = entry.text.length > 40 ? `${entry.text.slice(0, 40)}…` : entry.text;
  return <li className="notebook-entry">
    <blockquote>{entry.text}</blockquote>
    <p className="notebook-source"><Link to={`/book-detail/${entry.bookId}`}>{entry.bookTitle}</Link><span>{[entry.authorName, entry.chapterTitle, day(entry.collectedAt)].filter(Boolean).join(' · ')}</span></p>
    {editing ? <EntryForm entry={entry} collections={collections} busy={busy} onSave={onSave} onCancel={() => onEdit(false)} /> : <>
      {entry.note && <p className="notebook-note"><strong>Notun:</strong> {entry.note}</p>}
      {names.length > 0 && <ul className="notebook-tags" aria-label="Koleksiyonlar">{names.map(name => <li key={name}>{name}</li>)}</ul>}
      <div className="reader-actions">
        {writable && <Button variant="outline" size="small" disabled={busy} aria-label={`Notu düzenle: ${about}`} onClick={() => onEdit(true)}>{entry.note ? 'Notu düzenle' : 'Not ekle'}</Button>}
        {SHARE_FORMATS.map(format => <Button key={format.id} variant="ghost" size="small" disabled={busy} aria-label={`${format.label} görselini indir: ${about}`} onClick={() => onPicture(format)}>{format.label} görseli</Button>)}
        <Button variant="ghost" size="small" disabled={busy} aria-label={`Defterden çıkar: ${about}`} onClick={onRemove}>Çıkar</Button>
      </div></>}
  </li>;
}

function Collections({ items, chosen, writable, busy, onChoose, onSave, onDelete }) {
  const [form, setForm] = useState(null), current = items.find(item => item.id === chosen);
  const submit = async event => { event.preventDefault(); if (await onSave({ id: form.id, name: form.name.trim() })) setForm(null); };
  return <section className="reader-section" aria-label="Koleksiyonlar"><h2>Koleksiyonlar</h2>
    <div className="notebook-chips"><button type="button" aria-pressed={!chosen} onClick={() => onChoose('')}>Bütün defter</button>
      {items.map(item => <button key={item.id} type="button" aria-pressed={chosen === item.id} onClick={() => onChoose(item.id)}>{item.name} ({item.count})</button>)}</div>
    {writable && (form ? <form className="notebook-form" onSubmit={submit}>
      <Input name="notebook-collection" label={form.id ? 'Yeni adı' : 'Koleksiyonun adı'} required maxLength={60} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} />
      <div className="reader-actions"><Button type="submit" isLoading={busy}>Kaydet</Button><Button type="button" variant="ghost" onClick={() => setForm(null)}>Vazgeç</Button></div></form>
      : <div className="reader-actions"><Button variant="outline" size="small" onClick={() => setForm({ name: '' })}>Yeni koleksiyon</Button>
        {current && <><Button variant="ghost" size="small" onClick={() => setForm({ id: current.id, name: current.name })}>Adını değiştir</Button><Button variant="ghost" size="small" onClick={() => onDelete(current)}>Koleksiyonu sil</Button></>}</div>)}
  </section>;
}

/** The reader's private notebook: every underlined line and saved quote, with notes and collections. */
export default function NotebookPage() {
  const { user } = useAuth();
  const [typed, setTyped] = useState(''), [search, setSearch] = useState(''), [source, setSource] = useState(''), [collectionId, setCollection] = useState(''), [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null), [asking, setAsking] = useState(null);
  const { run, busy, failure, locked } = useAction();
  useEffect(() => { const timer = setTimeout(() => { setSearch(typed.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [typed]);
  const { data, previousData, error, refetch } = useQuery(NOTEBOOK, { fetchPolicy: 'cache-and-network', variables: { search: search || null, collectionId: collectionId || null, source: source || null, page } });
  const [saveEntry] = useMutation(SAVE_NOTEBOOK_ENTRY), [removeEntry] = useMutation(REMOVE_NOTEBOOK_ENTRY), [saveCollection] = useMutation(SAVE_NOTEBOOK_COLLECTION), [deleteCollection] = useMutation(DELETE_NOTEBOOK_COLLECTION);
  const shown = data || previousData, notebook = shown?.notebook, collections = shown?.notebookCollections || [];
  const writable = Boolean(notebook?.writable) && !locked;
  // Removing the last line of the last page would leave the reader on an empty page.
  useEffect(() => { if (data && page > Math.max(1, data.notebook.pages)) setPage(Math.max(1, data.notebook.pages)); }, [data, page]);
  const change = work => run(async () => { await work(); await refetch(); });
  const choose = (set, value) => { set(value); setPage(1); setEditing(null); };
  const save = async (entry, values) => { if (await change(() => saveEntry({ variables: { source: entry.source, sourceId: entry.sourceId, ...values } }))) setEditing(null); };
  const download = format => run(() => downloadFile(`/api/notebook/export?format=${format}${collectionId ? `&collectionId=${encodeURIComponent(collectionId)}` : ''}`, `okur-defterim.${format}`));
  const picture = (entry, format) => run(async () => saveBlob(await renderShareCard({ scene: 'alinti', heading: entry.bookTitle, byline: entry.authorName, detail: entry.chapterTitle, text: entry.text, username: user?.username, imageUrl: null }, format), `betik-alinti-${format.id}.jpg`));
  const confirm = async () => {
    const { entry, collection } = asking;
    await change(async () => { if (entry) await removeEntry({ variables: { id: entry.id } }); else { await deleteCollection({ variables: { id: collection.id } }); setCollection(''); } });
    setAsking(null);
  };
  const filtered = Boolean(search || source || collectionId);
  return <MainLayout><Container maxWidth="6xl"><div className="reader-page">
    <PageMasthead eyebrow="Yalnız sana görünür" title={<>Alıntı <em>defterim</em></>} description="Altını çizdiğin satırlar ve kaydettiğin alıntılar burada kendiliğinden toplanır." />
    <Feedback error={error ? 'Defter yüklenemedi. Lütfen sayfayı yenile.' : failure} />
    {!notebook && !error && <p role="status">Defter yükleniyor…</p>}
    {notebook && !writable && <EntitlementCard entitlement="READER_QUOTE_NOTEBOOK">{notebook.size > 0 && <p>Defterin duruyor: okuyabilir ve indirebilirsin. Not yazmak ve yeni satır toplamak için paket gerekir.</p>}</EntitlementCard>}
    {notebook && (writable || notebook.size > 0) && <>
      <div className="notebook-layout"><div className="notebook-side">
      <Collections items={collections} chosen={collectionId} writable={writable} busy={busy} onChoose={value => choose(setCollection, value)}
        onSave={variables => change(() => saveCollection({ variables }))} onDelete={collection => setAsking({ collection })} />
      <section className="reader-section" aria-label="Defterini indir"><h2>Defterini indir</h2>
        <p className="reader-note">{collectionId ? 'Yalnız açık olan koleksiyon iner.' : 'Bütün satırların ve notların tek dosyada.'}</p>
        <div className="reader-actions"><Button size="small" disabled={busy || !notebook.size} onClick={() => download('pdf')}>PDF indir</Button><Button variant="outline" size="small" disabled={busy || !notebook.size} onClick={() => download('md')}>Markdown indir</Button></div></section>
      </div><div className="notebook-main">
      <div className="reader-fields">
        <label htmlFor="notebook-search">Defterde ara<input id="notebook-search" type="search" maxLength={100} value={typed} onChange={event => setTyped(event.target.value)} /></label>
        <label htmlFor="notebook-source">Göster<select id="notebook-source" value={source} onChange={event => choose(setSource, event.target.value)}>{Object.entries(SOURCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <p className="notebook-count" role="status">{notebook.total.toLocaleString('tr-TR')} satır</p>
      {notebook.items.length ? <ul className="notebook-list">{notebook.items.map(entry => <Entry key={entry.id} entry={entry} collections={collections} writable={writable} busy={busy} editing={editing === entry.id}
        onEdit={open => setEditing(open ? entry.id : null)} onSave={values => save(entry, values)} onRemove={() => setAsking({ entry })} onPicture={format => picture(entry, format)} />)}</ul>
        : <p>{filtered ? 'Bu seçime uyan satır yok.' : 'Defterin henüz boş. Kitap okurken bir satır seç; altını çizdiğin ya da alıntı olarak kaydettiğin her satır buraya gelir.'}</p>}
      {notebook.pages > 1 && <Pager page={page} setPage={setPage} count={page < notebook.pages ? 20 : 0} />}
      </div></div>
    </>}
    {asking && <ConfirmDialog tone="danger" busy={busy} onConfirm={confirm} onCancel={() => setAsking(null)} confirmLabel={asking.entry ? 'Çıkar' : 'Sil'} title={asking.entry ? 'Satır defterden çıkarılsın mı?' : 'Koleksiyon silinsin mi?'}
      message={asking.entry ? 'Notun da silinir. Kitaptaki çizgin ya da kaydettiğin alıntı yerinde kalır.' : `“${asking.collection.name}” silinir, içindeki satırlar defterinde kalır.`} />}
  </div></Container></MainLayout>;
}
