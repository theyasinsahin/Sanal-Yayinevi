import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { UPCOMING_EVENTS } from '../../../graphql/sessionHost';
import { sessionPath } from '../../../utils/publicPaths';
import { scheduleTime } from '../../ChapterSchedule';
import { ReminderButton } from './Meetings';
import './RoomPanels.css';

/** The next meetings of the rooms the visitor can see. Nothing at all when none is planned. */
export default function Upcoming({ signedIn }) {
  const { data } = useQuery(UPCOMING_EVENTS, { fetchPolicy: 'cache-and-network' });
  const events = data?.upcomingSessionEvents || [];
  if (!events.length) return null;
  return <section className="room-section room-upcoming" aria-label="Yaklaşan oturumlar"><h2>Yaklaşan oturumlar</h2>
    <ul className="room-list">{events.map(event => <li key={event.id}><div><strong>{event.title}</strong><p>{scheduleTime(event.startsAt)} · <Link to={sessionPath(event.session)}>{event.session.title}</Link></p></div>
      {/* Reminders of a room with a code are set inside the room. */}
      {(event.session.type !== 'PRIVATE' || event.reminded) && <div className="room-actions"><ReminderButton event={event} signedIn={signedIn} /></div>}</li>)}</ul>
  </section>;
}
