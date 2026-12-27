import React from 'react';
import UserProfileLink from '../../UI/UserProfileLink';
import Manage from './Manage';
import Meetings from './Meetings';
import Notes from './Notes';
import './RoomPanels.css';

/** Everything around the conversation of a room: rules, co-hosts, meetings, notes and the tools of those who run it. */
export default function RoomPanels({ session, accessCode, signedIn, onLeft }) {
  return <div className="room-panels">
    {session.coHosts?.length > 0 && <p className="room-note">Ortak ev sahipleri: {session.coHosts.map((person, index) => <React.Fragment key={person.id}>{index > 0 && ', '}<UserProfileLink user={person}>{person.fullName || person.username}</UserProfileLink></React.Fragment>)}</p>}
    {session.rules && <section className="room-section" aria-label="Oda kuralları"><h2>Oda kuralları</h2><p className="room-text">{session.rules}</p></section>}
    {session.viewerRole && <Manage session={session} onLeft={onLeft} />}
    <Meetings session={session} accessCode={accessCode} signedIn={signedIn} />
    <Notes session={session} accessCode={accessCode} />
  </div>;
}
