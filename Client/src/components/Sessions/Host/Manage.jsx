import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { LEAVE_COHOSTS, SESSION_STATS, SET_COHOSTS, UPDATE_PAGE } from '../../../graphql/sessionHost';
import useEntitlement from '../../../hooks/useEntitlement';
import { lockedBy } from '../../../utils/packages';
import EntitlementCard from '../../Packages/EntitlementCard';
import { scheduleTime } from '../../ChapterSchedule';
import { Button } from '../../UI/Button';
import { Input } from '../../UI/Input';
import { Textarea } from '../../UI/Textarea';
import useAction from './useAction';

function PageForm({ session }) {
  const [form, setForm] = useState({ title: session.title, description: session.description || '', rules: session.rules || '' });
  const [update] = useMutation(UPDATE_PAGE), action = useAction(), [saved, setSaved] = useState(false);
  const change = ({ target }) => { setSaved(false); setForm(previous => ({ ...previous, [target.name]: target.value })); };
  const submit = async event => {
    event.preventDefault();
    if (!form.title.trim()) { action.setFailure('Oda adı boş olamaz.'); return; }
    setSaved(await action.run(() => update({ variables: { sessionId: session.id, input: form } })));
  };
  if (action.locked) return <EntitlementCard {...action.locked} />;
  return <form className="room-form" onSubmit={submit} aria-label="Oda açıklaması ve kuralları">
    <Input label="Oda adı" name="title" maxLength={150} value={form.title} onChange={change} />
    <Textarea label="Açıklama" name="description" rows={5} maxLength={2000} value={form.description} onChange={change} />
    <Textarea label="Kurallar" name="rules" rows={4} maxLength={2000} value={form.rules} onChange={change} />
    {action.failure && <p role="alert" className="ui-notice ui-notice--error">{action.failure}</p>}{saved && <p role="status">Oda bilgileri güncellendi.</p>}
    <div className="room-actions"><Button type="submit" isLoading={action.busy} disabled={action.busy}>Kaydet</Button></div>
  </form>;
}

function CoHosts({ session }) {
  const [name, setName] = useState(''), [change] = useMutation(SET_COHOSTS), action = useAction();
  const people = session.coHosts || [];
  const save = usernames => action.run(() => change({ variables: { sessionId: session.id, usernames } }));
  const add = async event => {
    event.preventDefault();
    const username = name.trim().replace(/^@/, '');
    if (username && await save([...people.map(person => person.username), username])) setName('');
  };
  if (action.locked) return <EntitlementCard {...action.locked} />;
  return <>
    <p>Ortak ev sahibi oturum planlar, not yazar ve uygunsuz yazıları kaldırır. Odayı kapatamaz, başka ortak ekleyemez.</p>
    <ul className="room-list">{people.map(person => <li key={person.id}><span>{person.fullName || person.username} (@{person.username})</span><Button size="small" variant="ghost" disabled={action.busy} aria-label={`${person.username} ortaklıktan çıkar`} onClick={() => save(people.filter(item => item.id !== person.id).map(item => item.username))}>Çıkar</Button></li>)}</ul>
    {people.length < 3 ? <form className="room-inline" onSubmit={add} aria-label="Ortak ev sahibi ekle"><Input label="Kullanıcı adı" name="room-cohost" value={name} onChange={event => setName(event.target.value)} /><Button type="submit" variant="outline" disabled={action.busy || !name.trim()}>Ekle</Button></form> : <p className="room-note">En çok 3 ortak ev sahibi olabilir.</p>}
    {action.failure && <p role="alert" className="ui-notice ui-notice--error">{action.failure}</p>}
  </>;
}

const duration = minutes => minutes < 60 ? `${minutes} dk` : minutes < 2880 ? `${Math.floor(minutes / 60)} sa${minutes % 60 ? ` ${minutes % 60} dk` : ''}` : `${Math.round(minutes / 1440)} gün`;
function Stats({ session }) {
  const { data, loading, error } = useQuery(SESSION_STATS, { variables: { sessionId: session.id }, fetchPolicy: 'network-only' });
  const lock = lockedBy(error), stats = data?.sessionStats;
  if (lock) return <EntitlementCard {...lock} />;
  if (error) return <p role="alert" className="ui-notice ui-notice--error">{error.message}</p>;
  if (loading || !stats) return <p role="status">İstatistikler yükleniyor…</p>;
  const facts = [['Katılan kişi', stats.participants.toLocaleString('tr-TR')], ['Son 30 günde yazan', stats.recentParticipants.toLocaleString('tr-TR')], ['Yazı', stats.messages.toLocaleString('tr-TR')],
    ['Planlı oturum süresi', duration(stats.plannedMinutes)], ['İlk ve son yazı arası', stats.firstMessageAt ? duration(stats.spanMinutes) : '—']];
  return <>
    <dl className="room-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    {stats.events.length > 0 && <div className="room-scroll" role="region" aria-label="Oturum oturum katılım" tabIndex={0}><table><thead><tr><th scope="col">Oturum</th><th scope="col">Yazan</th><th scope="col">Yazı</th><th scope="col">Hatırlatma</th></tr></thead>
      <tbody>{stats.events.map(({ event, messages, participants }) => <tr key={event.id}><td>{event.title}<br /><small>{scheduleTime(event.startsAt)}</small></td><td>{participants}</td><td>{messages}</td><td>{event.reminderCount}</td></tr>)}</tbody></table></div>}
    <p className="room-note">Süreler planlanan oturumlardan ve yazıların saatinden hesaplanır. Kimin odada olduğu izlenmez.</p>
  </>;
}

const TABS = [['page', 'Oda açıklaması ve kuralları', 'HOST_ROOM_PAGE', PageForm], ['hosts', 'Ortak ev sahipleri', 'HOST_COHOST', CoHosts], ['stats', 'İstatistikler', 'HOST_ROOM_STATS', Stats]];
/** For the owner and the co-hosts. A co-host never sees a package card: the package is the owner's. */
export default function Manage({ session, onLeft }) {
  const [open, setOpen] = useState(null), owner = session.viewerRole === 'OWNER';
  const rights = { HOST_ROOM_PAGE: useEntitlement('HOST_ROOM_PAGE'), HOST_COHOST: useEntitlement('HOST_COHOST'), HOST_ROOM_STATS: useEntitlement('HOST_ROOM_STATS') };
  const [leave] = useMutation(LEAVE_COHOSTS), action = useAction();
  const tabs = TABS.filter(([key]) => (key === 'stats' || session.isActive) && (key !== 'hosts' || owner));
  const [, , right, Panel] = tabs.find(([key]) => key === open) || [];
  return <section className="room-section" aria-label="Oda yönetimi">
    <div className="room-tabs">{tabs.map(([key, label]) => <button type="button" key={key} aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>{label}</button>)}
      {!owner && <button type="button" disabled={action.busy} onClick={async () => { if (await action.run(() => leave({ variables: { sessionId: session.id } }))) onLeft(); }}>Ortaklıktan ayrıl</button>}</div>
    {action.failure && <p role="alert" className="ui-notice ui-notice--error">{action.failure}</p>}
    {Panel && (owner && !rights[right] ? <EntitlementCard entitlement={right} /> : <Panel session={session} />)}
  </section>;
}
