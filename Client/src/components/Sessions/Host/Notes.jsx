import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { DELETE_NOTE, SAVE_NOTE, SESSION_EVENTS, SESSION_NOTES } from '../../../graphql/sessionHost';
import useEntitlement from '../../../hooks/useEntitlement';
import EntitlementCard from '../../Packages/EntitlementCard';
import { scheduleTime } from '../../ChapterSchedule';
import { Button } from '../../UI/Button';
import ConfirmDialog from '../../UI/ConfirmDialog';
import { Select } from '../../UI/Select';
import { Textarea } from '../../UI/Textarea';
import useAction from './useAction';

function NoteForm({ sessionId, note, events, refresh, onDone }) {
  const [text, setText] = useState(note?.text || ''), [eventId, setEventId] = useState(note?.event?.id || '');
  const [save] = useMutation(SAVE_NOTE, refresh), action = useAction();
  const submit = async publish => {
    if (!text.trim()) { action.setFailure('Not boş olamaz.'); return; }
    if (await action.run(() => save({ variables: { sessionId, input: { ...(note && { id: note.id }), eventId: eventId || null, text: text.trim(), publish } } }))) onDone();
  };
  if (action.locked) return <EntitlementCard {...action.locked} />;
  return <div className="room-form" role="group" aria-label={note ? 'Notu düzenle' : 'Yeni not'}>
    {events.length > 0 && <Select label="Hangi oturumun notu?" name="room-note-event" placeholder="" value={eventId} onChange={event => setEventId(event.target.value)}
      options={[{ value: '', label: 'Genel not' }, ...events.map(event => ({ value: event.id, label: `${event.title} (${scheduleTime(event.startsAt)})` }))]} />}
    <Textarea label="Not" name="room-note" rows={6} maxLength={5000} value={text} onChange={event => setText(event.target.value)} />
    {action.failure && <p role="alert" className="ui-notice ui-notice--error">{action.failure}</p>}
    <div className="room-actions"><Button disabled={action.busy} onClick={() => submit(true)}>Odada yayınla</Button><Button variant="outline" disabled={action.busy} onClick={() => submit(false)}>Taslak olarak sakla</Button><Button variant="ghost" disabled={action.busy} onClick={onDone}>Vazgeç</Button></div>
  </div>;
}

/** What the meetings left behind. Drafts reach only the people who run the room; the server never sends them to others. */
export default function Notes({ session, accessCode }) {
  const variables = { sessionId: session.id, ...(accessCode && { accessCode }) };
  const { data } = useQuery(SESSION_NOTES, { variables, fetchPolicy: 'cache-and-network' });
  const { data: calendar } = useQuery(SESSION_EVENTS, { variables, skip: !session.viewerRole });
  const refresh = { refetchQueries: [{ query: SESSION_NOTES, variables }] }, entitled = useEntitlement('HOST_ARCHIVE');
  const [remove] = useMutation(DELETE_NOTE, refresh), action = useAction();
  const [editing, setEditing] = useState(null), [removing, setRemoving] = useState(null), [offered, setOffered] = useState(false);
  const notes = data?.sessionNotes || [], manages = Boolean(session.viewerRole), events = calendar?.sessionEvents || [];
  if (!notes.length && !manages) return null;
  return <section className="room-section" aria-label="Oturum notları">
    <div className="room-head"><h2>Oturum notları</h2>{manages && !editing && !offered && <Button size="small" variant="outline" onClick={() => (session.viewerRole === 'OWNER' && !entitled ? setOffered(true) : setEditing('new'))}>Not ekle</Button>}</div>
    {offered && <EntitlementCard entitlement="HOST_ARCHIVE"><p>Buluşmadan sonra konuşulanları özetler, kapanan odalarını notlarıyla birlikte arşivde bulursun.</p></EntitlementCard>}
    {editing === 'new' && <NoteForm sessionId={session.id} events={events} refresh={refresh} onDone={() => setEditing(null)} />}
    {notes.map(note => editing === note.id ? <NoteForm key={note.id} sessionId={session.id} note={note} events={events} refresh={refresh} onDone={() => setEditing(null)} /> : <article key={note.id} className="room-note-card">
      <p className="room-note">{!note.publishedAt && <strong>Taslak · </strong>}{note.event ? `${note.event.title} · ` : ''}{note.author ? `${note.author.fullName || note.author.username} · ` : ''}{scheduleTime(note.publishedAt || note.createdAt)}</p>
      <p className="room-text">{note.text}</p>
      {manages && <div className="room-actions"><Button size="small" variant="ghost" onClick={() => setEditing(note.id)}>Düzenle</Button><Button size="small" variant="ghost" onClick={() => setRemoving(note)}>Sil</Button></div>}
    </article>)}
    {action.failure && <p role="alert" className="ui-notice ui-notice--error">{action.failure}</p>}
    {removing && <ConfirmDialog tone="danger" busy={action.busy} title="Not silinsin mi?" message="Silinen not geri getirilemez." confirmLabel="Sil" cancelLabel="Vazgeç" onCancel={() => setRemoving(null)}
      onConfirm={async () => { await action.run(() => remove({ variables: { id: removing.id } })); setRemoving(null); }} />}
  </section>;
}
