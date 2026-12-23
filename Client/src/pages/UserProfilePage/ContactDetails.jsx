import React from 'react';
import { ACCOUNT_KINDS, CONTACT_KINDS, VISIBILITIES, contactText } from '../../utils/contactDetails';

/** Sahibine, herkese açık olmayan bilgilerin yanında kimin gördüğünü hatırlatır; ziyaretçiye görünürlük bilgisi gelmez. */
function Audience({ visibility }) {
  if (!visibility || visibility === 'EVERYONE') return null;
  const { label, Icon } = VISIBILITIES[visibility];
  return <span className="profile-contact-audience" title={label}><Icon aria-hidden="true" /><span className="sr-only">({label})</span></span>;
}

const external = { target: '_blank', rel: 'noopener noreferrer nofollow' };

export default function ContactDetails({ details = [] }) {
  if (!details.length) return null;
  const lines = details.filter(({ kind }) => kind === 'PHONE' || kind === 'WEBSITE');
  const accounts = ACCOUNT_KINDS.filter(kind => kind !== 'WEBSITE').flatMap(kind => details.find(entry => entry.kind === kind) || []);

  return <section className="profile-contact" aria-label="İletişim bilgileri">
    {lines.map(entry => {
      const { label, Icon } = CONTACT_KINDS[entry.kind];
      return <p key={entry.kind} className="profile-contact-line">
        <Icon aria-hidden="true" />
        <a href={entry.url} aria-label={`${label}: ${contactText(entry)}`} {...(entry.kind === 'WEBSITE' ? external : {})}>{contactText(entry)}</a>
        <Audience visibility={entry.visibility} />
      </p>;
    })}
    {accounts.length > 0 && <ul className="profile-contact-accounts" aria-label="Sosyal medya hesapları">
      {accounts.map(entry => {
        const { label, Icon } = CONTACT_KINDS[entry.kind];
        return <li key={entry.kind}>
          <a href={entry.url} className="profile-contact-account" aria-label={`${label}: ${contactText(entry)}`} title={`${label}: ${contactText(entry)}`} {...external}><Icon aria-hidden="true" /></a>
          <Audience visibility={entry.visibility} />
        </li>;
      })}
    </ul>}
  </section>;
}
