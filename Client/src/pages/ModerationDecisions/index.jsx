import React, { useEffect, useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { useLocation } from 'react-router-dom';
import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import { Badge } from '../../components/UI/Badge';
import { Button } from '../../components/UI/Button';
import { Textarea } from '../../components/UI/Textarea';
import { RESOLUTION_LABELS, TARGET_LABELS } from '../../components/Moderation/labels';
import { APPEAL_MODERATION, MY_MODERATION_CASES } from '../../graphql/moderation';
import './ModerationDecisions.css';

const date = value => new Date(value).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });

function status(item) {
  if (item.state === 'OPEN') return ['İnceleniyor', 'warning'];
  if (item.state === 'APPEALED') return ['İtirazın inceleniyor', 'warning'];
  return [RESOLUTION_LABELS[item.resolution], item.resolution === 'REMOVED' ? 'danger' : 'success'];
}

function Decision({ item }) {
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [appeal, { loading }] = useMutation(APPEAL_MODERATION);
  const [label, tone] = status(item);

  const send = async event => {
    event.preventDefault();
    if (loading) return;
    if (text.trim().length < 10) { setError('İtirazını en az 10 karakterle açıkla.'); return; }
    setError('');
    try { await appeal({ variables: { id: item.id, text: text.trim() } }); setOpen(false); }
    catch (failure) { setError(failure.message); }
  };

  return <article className="moderation-decision" id={`karar-${item.id}`} tabIndex={-1} aria-label={`${TARGET_LABELS[item.targetType]}: ${label}`}>
    <header><h2>{TARGET_LABELS[item.targetType]}</h2><Badge variant={tone}>{label}</Badge><time dateTime={item.createdAt}>{date(item.createdAt)}</time></header>
    {item.snapshot && <blockquote>{item.snapshot}</blockquote>}
    {item.resolutionNote && <p><strong>Gerekçe:</strong> {item.resolutionNote}</p>}
    {item.appealText && <p><strong>İtirazın:</strong> {item.appealText}</p>}
    {item.appealNote && <p><strong>İtiraz sonucu:</strong> {item.appealAccepted ? 'Kabul edildi.' : 'Reddedildi.'} {item.appealNote}</p>}
    {item.canAppeal && !open && <Button variant="outline" onClick={() => setOpen(true)}>Karara itiraz et</Button>}
    {item.canAppeal && open && <form onSubmit={send}>
      <p>Bir karara yalnız bir kez itiraz edebilirsin. İtirazını mümkünse başka bir yönetici inceler.</p>
      <Textarea label="İtiraz gerekçen" name={fieldId} value={text} rows={4} maxLength={1000} onChange={event => setText(event.target.value)} disabled={loading} />
      {error && <p className="ui-notice ui-notice--error" role="alert">{error}</p>}
      <div className="moderation-decision__actions"><Button type="submit" isLoading={loading}>İtirazı gönder</Button><Button type="button" variant="ghost" disabled={loading} onClick={() => setOpen(false)}>Vazgeç</Button></div>
    </form>}
  </article>;
}

export default function ModerationDecisions() {
  const { hash } = useLocation();
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery(MY_MODERATION_CASES, { variables: { page }, fetchPolicy: 'network-only' });
  const result = data?.myModerationCases;
  useEffect(() => {
    const target = result && hash.startsWith('#karar-') && document.getElementById(hash.slice(1));
    if (target) { target.scrollIntoView?.({ block: 'center' }); target.focus({ preventScroll: true }); }
    // Only when the list first arrives; answering an appeal must not move the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(result), hash]);

  return <MainLayout><Container maxWidth="3xl">
    <div className="moderation-decisions">
      <h1>İçerik kararları</h1>
      <p>İncelemeye alınan ya da kaldırılan içeriklerin ve kararların gerekçeleri burada durur.</p>
      {loading && !result && <p role="status">Kararlar yükleniyor…</p>}
      {error && <p className="ui-notice ui-notice--error" role="alert">{error.message} <button type="button" className="ui-text-link" onClick={() => refetch().catch(() => {})}>Tekrar dene</button></p>}
      {result?.items.length === 0 && <p>İçeriklerinle ilgili bir inceleme yok.</p>}
      {result?.items.map(item => <Decision key={item.id} item={item} />)}
      {result && result.totalPages > 1 && <div className="moderation-decision__actions">
        <Button variant="outline" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>Önceki</Button>
        <span>{page} / {result.totalPages}</span>
        <Button variant="outline" disabled={loading || page >= result.totalPages} onClick={() => setPage(page + 1)}>Sonraki</Button>
      </div>}
    </div>
  </Container></MainLayout>;
}
