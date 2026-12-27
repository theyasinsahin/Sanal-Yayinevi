import React, { useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { READING_GOALS, REMOVE_READING_GOAL, SET_READING_GOAL } from '../../graphql/readerPackage';
import EntitlementCard from '../Packages/EntitlementCard';
import useAction from '../Sessions/Host/useAction';
import { Button } from '../UI/Button';
import ConfirmDialog from '../UI/ConfirmDialog';
import Feedback from '../UI/Feedback';
import './ReaderPackage.css';

const PERIODS = { WEEKLY: 'Haftalık', MONTHLY: 'Aylık' }, KINDS = { MINUTES: 'dakika', BOOKS: 'kitap' };
const MOST = { MINUTES: { WEEKLY: 10080, MONTHLY: 44640 }, BOOKS: { WEEKLY: 50, MONTHLY: 200 } };
const day = value => new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
// Periods end at midnight, so the last day a reader can still use is the one before.
const lastDay = value => day(new Date(new Date(value).getTime() - 1));
const goalName = goal => `${PERIODS[goal.period]} ${goal.target.toLocaleString('tr-TR')} ${KINDS[goal.kind]}`;

function Goal({ goal, busy, onRemove }) {
  const share = Math.min(100, Math.round(goal.value / goal.target * 100)), reached = goal.past.filter(item => item.reached).length;
  return <li className="reading-goal">
    <div className="reading-goal__head"><strong>{goalName(goal)}</strong>
      <Button variant="ghost" size="small" disabled={busy} aria-label={`${goalName(goal)} hedefini kaldır`} onClick={onRemove}>Kaldır</Button></div>
    {goal.measurable ? <>
      <div className="reading-goal__bar" role="progressbar" aria-label={goalName(goal)} aria-valuemin={0} aria-valuemax={goal.target} aria-valuenow={Math.min(goal.value, goal.target)}><span style={{ width: `${share}%` }} /></div>
      <p>{goal.value.toLocaleString('tr-TR')} / {goal.target.toLocaleString('tr-TR')} {KINDS[goal.kind]}{goal.value >= goal.target ? '. Bu dönemin hedefi tamam.' : `. ${lastDay(goal.periodEndsAt)} gününe kadar.`}</p>
    </> : <p>Okuma günlüğü şu anda kapalı olduğu için bu hedef ölçülemiyor.</p>}
    {goal.endsAt && <p>Meydan okuma {lastDay(goal.endsAt)} günü biter.</p>}
    {goal.past.length > 0 && <p>Önceki {goal.past.length} dönemin {reached} tanesinde hedefe ulaştın.</p>}
  </li>;
}

function GoalForm({ busy, onSave, onCancel }) {
  const id = useId();
  const [form, setForm] = useState({ kind: 'MINUTES', period: 'WEEKLY', target: '120', days: '' });
  const set = key => event => setForm(current => ({ ...current, [key]: event.target.value }));
  const most = MOST[form.kind][form.period];
  const submit = event => { event.preventDefault(); onSave({ kind: form.kind, period: form.period, target: Number(form.target), days: form.days ? Number(form.days) : null }); };
  return <form className="reading-goal-form" onSubmit={submit}>
    <div className="reader-fields">
      <label htmlFor={`${id}-kind`}>Ne sayılsın?<select id={`${id}-kind`} value={form.kind} onChange={event => setForm(current => ({ ...current, kind: event.target.value, target: event.target.value === 'BOOKS' ? '1' : '120' }))}>
        <option value="MINUTES">Okuma dakikası</option><option value="BOOKS">Bitirilen kitap</option></select></label>
      <label htmlFor={`${id}-period`}>Ne sıklıkla?<select id={`${id}-period`} value={form.period} onChange={set('period')}>
        <option value="WEEKLY">Her hafta</option><option value="MONTHLY">Her ay</option></select></label>
      <label htmlFor={`${id}-target`}>Hedef<input id={`${id}-target`} type="number" inputMode="numeric" required min={1} max={most} value={form.target} onChange={set('target')} /></label>
      <label htmlFor={`${id}-days`}>Süre<select id={`${id}-days`} value={form.days} onChange={set('days')}>
        <option value="">Ben kaldırana kadar</option><option value="30">30 günlük meydan okuma</option><option value="100">100 günlük meydan okuma</option><option value="365">365 günlük meydan okuma</option></select></label>
    </div>
    <p className="reader-note">Aynı türden bir hedefin varsa yenisi onun yerine geçer.</p>
    <div className="reader-actions"><Button type="submit" isLoading={busy}>Hedefi kaydet</Button><Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Vazgeç</Button></div>
  </form>;
}

/** The reader's own goals with progress. Goals that exist stay readable without the package; new ones need it. */
export default function ReadingGoals({ writable, selling }) {
  const { data, error, refetch } = useQuery(READING_GOALS, { fetchPolicy: 'cache-and-network' });
  const [save] = useMutation(SET_READING_GOAL), [remove] = useMutation(REMOVE_READING_GOAL);
  const [adding, setAdding] = useState(false), [removing, setRemoving] = useState(null);
  const { run, busy, failure, locked } = useAction();
  const goals = data?.readingGoals || [];
  if (!writable && !goals.length && !selling) return null;
  const store = async variables => { if (await run(async () => { await save({ variables }); await refetch(); })) setAdding(false); };
  const drop = async () => { await run(async () => { await remove({ variables: { id: removing.id } }); await refetch(); }); setRemoving(null); };
  return <section className="reader-section" aria-label="Okuma hedeflerin"><h2>Okuma hedeflerin</h2>
    <Feedback error={error ? 'Hedefler yüklenemedi.' : failure} />
    {goals.length > 0 ? <ul className="reading-goals">{goals.map(goal => <Goal key={goal.id} goal={goal} busy={busy} onRemove={() => setRemoving(goal)} />)}</ul>
      : writable && !adding && <p>Haftada kaç dakika ya da ayda kaç kitap okumak istediğini seç; ilerlemeni burada gör.</p>}
    {!writable || locked ? <EntitlementCard entitlement="READER_GOALS" /> : adding ? <GoalForm busy={busy} onSave={store} onCancel={() => setAdding(false)} />
      : <Button variant="outline" onClick={() => setAdding(true)}>Hedef ekle</Button>}
    {removing && <ConfirmDialog title="Hedef kaldırılsın mı?" message={`${goalName(removing)} hedefin ve geçmiş dönemleri silinir.`} confirmLabel="Kaldır" tone="danger" busy={busy} onConfirm={drop} onCancel={() => setRemoving(null)} />}
  </section>;
}
