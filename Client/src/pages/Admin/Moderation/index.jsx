import React, { useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Link } from 'react-router-dom';
import AdminLayout from '../../../components/Admin/AdminLayout';
import { Badge } from '../../../components/UI/Badge';
import { Button } from '../../../components/UI/Button';
import { Textarea } from '../../../components/UI/Textarea';
import { CATEGORY_LABELS, REASON_LABELS, RESOLUTION_LABELS, SEVERITY_LABELS, SOURCE_LABELS, TARGET_LABELS } from '../../../components/Moderation/labels';
import { MODERATION_QUEUE, RESOLVE_MODERATION_APPEAL, RESOLVE_MODERATION_CASE } from '../../../graphql/moderation';
import { moderationPlace } from '../../../utils/moderationPlace';
import './AdminModeration.css';

const priorities = { 3: ['Kritik', 'danger'], 2: ['Yüksek', 'warning'], 1: ['Normal', 'neutral'] };
const targetStates = { VISIBLE: 'Okurlara açık', HELD: 'Okurlardan gizli, karar bekliyor', REMOVED: 'Kaldırılmış', GONE: 'Sahibi silmiş' };
const date = value => new Date(value).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
const MIN_NOTE = 5;

function CaseCard({ item, onDone }) {
  const noteId = useId();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [resolveCase, { loading: resolving }] = useMutation(RESOLVE_MODERATION_CASE);
  const [resolveAppeal, { loading: answering }] = useMutation(RESOLVE_MODERATION_APPEAL);
  const busy = resolving || answering;
  const appealed = item.state === 'APPEALED';
  const removable = item.state === 'OPEN' && !['REMOVED', 'GONE'].includes(item.targetState);
  const restorable = item.state === 'RESOLVED' && item.resolution === 'REMOVED';
  const link = item.targetState === 'GONE' ? null : moderationPlace(item);
  const [priority, tone] = priorities[item.priority] || priorities[1];

  const decide = async (run, variables, noteRequired, message) => {
    if (busy) return;
    if (noteRequired && note.trim().length < MIN_NOTE) { setError(`Kullanıcıya iletilecek gerekçeyi yaz (en az ${MIN_NOTE} karakter).`); return; }
    setError('');
    try { await run({ variables: { id: item.id, note: note.trim(), ...variables } }); }
    catch (failure) { setError(failure.message); return; }
    onDone(message);
  };

  return <article className="moderation-case" aria-label={`${TARGET_LABELS[item.targetType]} incelemesi`}>
    <header className="moderation-case__head">
      <h2>{TARGET_LABELS[item.targetType]}</h2>
      <Badge variant={tone}>{priority}</Badge>
      {item.resolution && <Badge variant={item.resolution === 'REMOVED' ? 'danger' : 'success'}>{RESOLUTION_LABELS[item.resolution]}</Badge>}
      <time dateTime={item.createdAt}>{date(item.createdAt)}</time>
    </header>
    <blockquote className="moderation-case__text">{item.snapshot || 'Metnin saklama süresi doldu.'}</blockquote>
    <dl className="moderation-case__facts">
      <div><dt>Kategori</dt><dd>{item.categories.map(category => CATEGORY_LABELS[category] || category).join(', ') || 'Belirtilmedi'}</dd></div>
      <div><dt>Kaynak</dt><dd>{SOURCE_LABELS[item.source] || item.source}</dd></div>
      <div><dt>Durum</dt><dd>{targetStates[item.targetState]}</dd></div>
      <div><dt>Yazan</dt><dd>{item.author ? <Link to={`/user/${item.author.id}`}>{item.author.fullName} (@{item.author.username})</Link> : 'Silinmiş hesap'}</dd></div>
      {item.book && <div><dt>Kitap</dt><dd><Link to={`/book-detail/${item.book.id}`}>{item.book.title}</Link></dd></div>}
      {item.reviewer && <div><dt>Kararı veren</dt><dd>@{item.reviewer.username}, {date(item.resolvedAt)}</dd></div>}
    </dl>
    {item.assessment && <section className="moderation-case__assessment" aria-label="Otomatik değerlendirme">
      <h3>Otomatik değerlendirme</h3>
      {item.assessment.rationale && <p>{item.assessment.rationale}</p>}
      <ul>{item.assessment.findings.map((finding, index) => <li key={index}><strong>{CATEGORY_LABELS[finding.category] || finding.category}</strong>: {SEVERITY_LABELS[finding.severity]}, %{Math.round(finding.confidence * 100)} emin{finding.spans.length > 0 && ` (${finding.spans.map(span => `“${span}”`).join(', ')})`}</li>)}</ul>
      <small>Yapay zekâ yanılabilir. Karar senin.</small>
    </section>}
    {link && <p><Link className="ui-text-link" to={link}>İçeriği yerinde gör</Link></p>}
    {item.reportCount > 0 && <details className="moderation-case__reports" open={item.state === 'OPEN'}>
      <summary>{item.reportCount} şikayet</summary>
      <ul>{item.reports.map((report, index) => <li key={index}><strong>{REASON_LABELS[report.reason]}</strong>{report.note && `: ${report.note}`} <small>{report.reporter ? `@${report.reporter}` : 'Silinmiş hesap'}, {date(report.createdAt)}</small></li>)}</ul>
    </details>}
    {item.resolutionNote && <p><strong>Karar notu:</strong> {item.resolutionNote}</p>}
    {item.appeal && <section className="moderation-case__appeal" aria-label="İtiraz">
      <h3>İtiraz</h3>
      <p>{item.appeal.text || 'İtiraz metninin saklama süresi doldu.'}</p>
      <small>{date(item.appeal.createdAt)}</small>
      {item.appeal.resolvedAt && <p><strong>{item.appeal.accepted ? 'Kabul edildi' : 'Reddedildi'}:</strong> {item.appeal.note}{item.appeal.sameReviewer && ' (Başka yönetici olmadığı için ilk kararı veren yönetici sonuçlandırdı.)'}</p>}
    </section>}
    {(item.state === 'OPEN' || appealed || restorable) && <form className="moderation-case__decision" onSubmit={event => event.preventDefault()}>
      <Textarea label={item.state === 'OPEN' ? 'Kullanıcıya not (kaldırırken zorunlu)' : 'Kullanıcıya not'} name={noteId} rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} disabled={busy} />
      {error && <p className="ui-notice ui-notice--error" role="alert">{error}</p>}
      <div className="moderation-case__actions">
        {item.state === 'OPEN' && <Button type="button" variant="outline" disabled={busy} onClick={() => decide(resolveCase, { action: 'APPROVE' }, false, 'İçerik uygun bulundu.')}>Uygun bul</Button>}
        {removable && <Button type="button" variant="danger" disabled={busy} onClick={() => decide(resolveCase, { action: 'REMOVE' }, true, 'İçerik kaldırıldı ve sahibine bildirildi.')}>Kaldır</Button>}
        {restorable && <Button type="button" variant="outline" disabled={busy} onClick={() => decide(resolveCase, { action: 'RESTORE' }, true, 'İçerik geri getirildi.')}>Geri getir</Button>}
        {appealed && <>
          <Button type="button" variant="outline" disabled={busy} onClick={() => decide(resolveAppeal, { accept: true }, true, 'İtiraz kabul edildi, içerik geri getirildi.')}>İtirazı kabul et</Button>
          <Button type="button" variant="danger" disabled={busy} onClick={() => decide(resolveAppeal, { accept: false }, true, 'İtiraz reddedildi.')}>İtirazı reddet</Button>
        </>}
      </div>
    </form>}
  </article>;
}

export default function AdminModeration() {
  const [view, setView] = useState('OPEN');
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState('');
  const { data, loading, error, refetch } = useQuery(MODERATION_QUEUE, { variables: { view, page }, fetchPolicy: 'network-only' });
  const queue = data?.moderationQueue;
  const choose = next => { setView(next); setPage(1); setMessage(''); };
  const done = text => { setMessage(text); refetch().catch(() => {}); };
  const views = [['OPEN', `Bekleyenler${queue ? ` (${queue.openCount})` : ''}`], ['APPEALED', `İtirazlar${queue ? ` (${queue.appealedCount})` : ''}`], ['RESOLVED', 'Sonuçlananlar']];

  return <AdminLayout title="Denetim Kuyruğu">
    <nav className="moderation-views" aria-label="Denetim listeleri">{views.map(([value, label]) =>
      <Button key={value} type="button" variant={view === value ? 'primary' : 'outline'} aria-pressed={view === value} onClick={() => choose(value)}>{label}</Button>)}</nav>
    {message && <p className="ui-notice ui-notice--success" role="status">{message}</p>}
    {loading && !queue && <p role="status">Denetim kayıtları yükleniyor…</p>}
    {error && <p className="ui-notice ui-notice--error" role="alert">{error.message} <button type="button" className="ui-text-link" onClick={() => refetch().catch(() => {})}>Tekrar dene</button></p>}
    {queue?.items.length === 0 && <p>{view === 'OPEN' ? 'İnceleme bekleyen içerik yok.' : view === 'APPEALED' ? 'Bekleyen itiraz yok.' : 'Henüz sonuçlanan bir inceleme yok.'}</p>}
    {queue?.items.map(item => <CaseCard key={`${item.id}:${item.state}`} item={item} onDone={done} />)}
    {queue && (queue.totalPages > 1 || page > 1) && <div className="moderation-pager">
      <Button variant="outline" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>Önceki</Button>
      <span>{page} / {Math.max(1, queue.totalPages)}</span>
      <Button variant="outline" disabled={loading || page >= queue.totalPages} onClick={() => setPage(page + 1)}>Sonraki</Button>
    </div>}
  </AdminLayout>;
}
