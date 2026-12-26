import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { MANUSCRIPT_REVIEW, SAVE_MANUSCRIPT_EDITOR_SCORE } from '../../graphql/manuscriptReview';
import { Button } from '../UI/Button';
import ManuscriptReport, { RUBRIC } from './ManuscriptReport';
import './ManuscriptReview.css';

function ScoreForm({ review, onSaved }) {
  const saved = review.myEditorScore;
  const [scores, setScores] = useState(() => Object.fromEntries(RUBRIC.map(([key]) => [key, String(saved?.scores.find(item => item.key === key)?.score || '')])));
  const [note, setNote] = useState(saved?.note || ''), [message, setMessage] = useState('');
  const [save, { loading, error }] = useMutation(SAVE_MANUSCRIPT_EDITOR_SCORE);
  const submit = async event => {
    event.preventDefault(); setMessage('');
    try {
      await save({ variables: { reviewId: review.id, note, scores: RUBRIC.map(([key]) => ({ key, score: Number(scores[key]) })) } });
      setMessage('Puanların kaydedildi.'); onSaved();
    } catch { /* Shown below. */ }
  };
  return <form className="manuscript-score-form" onSubmit={submit}><fieldset disabled={loading}><legend>Editör puanı</legend>
    <p>Kitabı kendin okuyup aynı başlıklarda puan ver. Puanlar yalnızca yapay zekânın ne kadar isabetli olduğunu ölçmek için kullanılır; yazar görmez.</p>
    <div className="manuscript-score-grid">{RUBRIC.map(([key, label]) => <label key={key}>{label}<select required value={scores[key]} onChange={event => setScores({ ...scores, [key]: event.target.value })}><option value="">Seç</option>{[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}</option>)}</select></label>)}</div>
    <label>Not (isteğe bağlı)<textarea maxLength={2000} value={note} onChange={event => setNote(event.target.value)} /></label>
    {error && <p role="alert">{error.message}</p>}{message && <p role="status">{message}</p>}
    <Button type="submit" variant="outline" disabled={loading}>Puanı kaydet</Button>
  </fieldset></form>;
}

/** The author's report on the admin's book record, read-only, with a form for the editor's own scores. */
export default function AdminManuscriptReview({ bookId }) {
  const [open, setOpen] = useState(false);
  const { data, loading, error, refetch } = useQuery(MANUSCRIPT_REVIEW, { variables: { bookId }, skip: !open, fetchPolicy: 'network-only' });
  const review = data?.manuscriptReview;
  return <details onToggle={event => setOpen(event.currentTarget.open)}><summary>Yapay zekâ ön değerlendirmesi</summary>
    {loading && !data && <p role="status">Rapor yükleniyor…</p>}{error && <p role="alert">{error.message}</p>}
    {data && !review?.report && <p>{review ? 'Rapor henüz hazır değil.' : 'Yazar ön değerlendirme istemedi.'}{review?.failure && ` ${review.failure}`}</p>}
    {review?.report && <>{review.outdated && <p className="ui-notice">Metin bu rapordan sonra değişti.</p>}<ManuscriptReport report={review.report} metrics={review.metrics} />
      <p className="manuscript-note">Gerçek maliyet: {review.costUsd?.toLocaleString('tr-TR', { maximumFractionDigits: 4 })} USD</p><ScoreForm key={review.id} review={review} onSaved={() => refetch().catch(() => {})} /></>}
  </details>;
}
