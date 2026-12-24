import { FaEarthEurope, FaFacebookF, FaGlobe, FaInstagram, FaLetterboxd, FaLinkedinIn, FaLock, FaPhone, FaPinterestP, FaThreads, FaTiktok, FaUserGroup, FaXTwitter, FaYoutube } from 'react-icons/fa6';
import { SiVsco } from 'react-icons/si';

/** Labels and icons only; accepted formats and the final links are decided by the server (utils/contactDetails.js). */
export const CONTACT_KINDS = {
  PHONE: { label: 'Telefon', Icon: FaPhone, placeholder: '0532 123 45 67' },
  INSTAGRAM: { label: 'Instagram', Icon: FaInstagram, placeholder: 'kullaniciadi' },
  X: { label: 'X', Icon: FaXTwitter, placeholder: 'kullaniciadi' },
  TIKTOK: { label: 'TikTok', Icon: FaTiktok, placeholder: 'kullaniciadi' },
  YOUTUBE: { label: 'YouTube', Icon: FaYoutube, placeholder: '@kanaladi' },
  FACEBOOK: { label: 'Facebook', Icon: FaFacebookF, placeholder: 'Kullanıcı adı veya bağlantı' },
  LINKEDIN: { label: 'LinkedIn', Icon: FaLinkedinIn, placeholder: 'Kullanıcı adı veya bağlantı' },
  THREADS: { label: 'Threads', Icon: FaThreads, placeholder: 'kullaniciadi' },
  PINTEREST: { label: 'Pinterest', Icon: FaPinterestP, placeholder: 'kullaniciadi' },
  LETTERBOXD: { label: 'Letterboxd', Icon: FaLetterboxd, placeholder: 'kullaniciadi' },
  VSCO: { label: 'VSCO', Icon: SiVsco, placeholder: 'kullaniciadi' },
  WEBSITE: { label: 'Web sitesi', Icon: FaGlobe, placeholder: 'ornek.com' },
};
export const ACCOUNT_KINDS = Object.keys(CONTACT_KINDS).filter(kind => kind !== 'PHONE');

export const VISIBILITIES = {
  EVERYONE: { label: 'Herkese açık', Icon: FaEarthEurope },
  FOLLOWERS: { label: 'Takipçilere özel', Icon: FaUserGroup },
  NOBODY: { label: 'Herkese kapalı', Icon: FaLock },
};

// A phone number starts closed; an account someone chooses to add is usually meant to be seen.
export const newContact = kind => ({ kind, value: '', visibility: kind === 'PHONE' ? 'NOBODY' : 'EVERYONE' });

/** Form state: the phone row is always there, accounts appear in a fixed order. */
export function contactForm(details = []) {
  const byKind = new Map(details.map(({ kind, value, visibility }) => [kind, { kind, value, visibility: visibility || 'NOBODY' }]));
  return Object.keys(CONTACT_KINDS).flatMap(kind => byKind.get(kind) || (kind === 'PHONE' ? newContact(kind) : []));
}

/** +905321234567 → +90 532 123 45 67; other countries stay as stored. */
export const formatPhone = value => value.replace(/^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/, '+90 $1 $2 $3 $4');

export function contactText({ kind, value }) {
  if (kind === 'PHONE') return formatPhone(value);
  if (kind === 'WEBSITE') return value.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  return value.startsWith('profile.php') ? 'profil' : `@${value.split('/').pop().replace(/^@/, '')}`;
}
