import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { CANCEL_EVENT, SCHEDULE_EVENT, SESSION_EVENTS, SET_REMINDER } from '../../../graphql/sessionHost';
import useEntitlement from '../../../hooks/useEntitlement';
import EntitlementCard from '../../Packages/EntitlementCard';
import { localInput, scheduleTime } from '../../ChapterSchedule';
import { Button } from '../../UI/Button';
import ConfirmDialog from '../../UI/ConfirmDialog';
import { Input } from '../../UI/Input';
import useAction from './useAction';

const isOver = event => new Date(event.startsAt).getTime() + event.durationMinutes * 60000 <= Date.now();
const nextEvening = () => { const date = new Date(); date.setDate(date.getDate() + 1); date.setHours(20, 0, 0, 0); return date; };

export function ReminderButton({ event, accessCode, signedIn }) {
  const [remind] = useMutation(SET_REMINDER), action = useAction();
  if (new Date(event.startsAt) <= new Date()) return <span className="room-note">Şu an sürüyor</span>;
  if (!signedIn) return <span className="room-note">Hatırlatma için giriş yap.</span>;
  return <>
    <Button variant={event.reminded ? 'secondary' : 'outline'} size="small" disabled={action.busy} aria-pressed={event.reminded}
      onClick={() => action.run(() => remind({ variables: { id: event.id, on: !event.reminded, ...(accessCode && { accessCode }) } }))}>{event.reminded ? 'Hatırlatma kurulu' : 'Hatırlat'}</Button>
    {action.failure && <p role="alert" className="room-note">{action.failure}</p>}
  </>;
}

function MeetingForm({ sessionId, event, onDone, refresh }) {
  const [form, setForm] = useState({ title: event?.title || '', startsAt: localInput(event ? new Date(event.startsAt) : nextEvening()), durationMinutes: String(event?.durationMinutes || 60) });
  const [schedule] = useMutation(SCHEDULE_EVENT, refresh), action = useAction();
  const change = ({ target }) => setForm(previous => ({ ...previous, [target.name]: target.value }));
  const submit = async submitted => {
    submitted.preventDefault();
    if (!form.title.trim() || !form.startsAt) { action.setFailure('Başlık ve başlangıç saati gerekli.'); return; }
    const input = { ...(event && { id: event.id }), title: form.title.trim(), startsAt: new Date(form.startsAt).toISOString(), durationMinutes: Number(form.durationMinutes) };
    if (await action.run(() => schedule({ variables: { sessionId, input } }))) onDone();
  };
  if (action.locked) return <EntitlementCard {...action.locked} />;
  return <form className="room-form" onSubmit={submit} aria-label={event ? 'Oturumu düzenle' : 'Oturum planla'}>
    <Input label="Oturum başlığı" name="title" value={form.title} maxLength={120} onChange={change} />
    <div className="room-fields">
      <label className="room-field">Başlangıç<input type="datetime-local" name="startsAt" value={form.startsAt} min={localInput(new Date())} onChange={change} /></label>
      <Input label="Süre (dakika)" name="durationMinutes" type="number" min={15} max={480} step={5} value={form.durationMinutes} onChange={change} />
    </div>
    {event?.reminderCount > 0 && <p className="room-note">Saati değiştirirsen hatırlatma kuran {event.reminderCount} kişiye haber gider.</p>}
    {action.failure && <p role="alert" className="ui-notice ui-notice--error">{action.failure}</p>}
    <div className="room-actions"><Button type="submit" isLoading={action.busy} disabled={action.busy}>Kaydet</Button><Button type="button" variant="ghost" disabled={action.busy} onClick={onDone}>Vazgeç</Button></div>
  </form>;
}

/** The calendar of one room. Everybody sees it and can ask for a reminder; those who run the room plan it. */
export default function Meetings({ session, accessCode, signedIn }) {
  const variables = { sessionId: session.id, ...(accessCode && { accessCode }) };
  const { data } = useQuery(SESSION_EVENTS, { variables, fetchPolicy: 'cache-and-network' });
  const entitled = useEntitlement('HOST_SCHEDULE'), refresh = { refetchQueries: [{ query: SESSION_EVENTS, variables }] };
  const [cancel] = useMutation(CANCEL_EVENT, refresh), action = useAction();
  const [editing, setEditing] = useState(null), [canceling, setCanceling] = useState(null), [offered, setOffered] = useState(false);
  const events = data?.sessionEvents || [], next = events.filter(event => !isOver(event)), past = events.filter(isOver);
  const manages = Boolean(session.viewerRole), mayPlan = manages && session.isActive;
  if (!events.length && !mayPlan) return null;
  const start = () => (session.viewerRole === 'OWNER' && !entitled ? setOffered(true) : setEditing('new'));
  return <section className="room-section" aria-label="Oturumlar">
    <div className="room-head"><h2>Oturumlar</h2>{mayPlan && !editing && !offered && <Button size="small" variant="outline" onClick={start}>Oturum planla</Button>}</div>
    {offered && <EntitlementCard entitlement="HOST_SCHEDULE"><p>Odandaki buluşmaları takvime koyarsın; “Hatırlat” diyen herkese bir saat önce bildirim gider.</p></EntitlementCard>}
    {editing === 'new' && <MeetingForm sessionId={session.id} refresh={refresh} onDone={() => setEditing(null)} />}
    {next.length === 0 && <p className="room-note">Planlanmış bir oturum yok.</p>}
    <ul className="room-list">{next.map(event => <li key={event.id}>
      {editing === event.id ? <MeetingForm sessionId={session.id} event={event} refresh={refresh} onDone={() => setEditing(null)} /> : <>
        <div><strong>{event.title}</strong><p>{scheduleTime(event.startsAt)} · {event.durationMinutes} dk{event.reminderCount > 0 && ` · ${event.reminderCount} hatırlatma`}</p></div>
        {session.isActive && <div className="room-actions"><ReminderButton event={event} accessCode={accessCode} signedIn={signedIn} />
          {manages && new Date(event.startsAt) > new Date() && <><Button size="small" variant="ghost" onClick={() => setEditing(event.id)}>Düzenle</Button><Button size="small" variant="ghost" onClick={() => setCanceling(event)}>İptal et</Button></>}</div>}
      </>}
    </li>)}</ul>
    {action.failure && <p role="alert" className="ui-notice ui-notice--error">{action.failure}</p>}
    {past.length > 0 && <details><summary>Geçmiş oturumlar ({past.length})</summary><ul className="room-list">{past.map(event => <li key={event.id}><div><strong>{event.title}</strong><p>{scheduleTime(event.startsAt)}</p></div></li>)}</ul></details>}
    {canceling && <ConfirmDialog tone="danger" busy={action.busy} title="Oturum iptal edilsin mi?" message={`“${canceling.title}” takvimden kalkar. Hatırlatma kuranlara haber gider.`} confirmLabel="İptal et" cancelLabel="Vazgeç"
      onCancel={() => setCanceling(null)} onConfirm={async () => { await action.run(() => cancel({ variables: { id: canceling.id } })); setCanceling(null); }} />}
  </section>;
}
