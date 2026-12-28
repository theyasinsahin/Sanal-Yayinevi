
import React from 'react';
import { FaFacebookF, FaInstagram, FaLinkedinIn, FaTiktok } from 'react-icons/fa';
import { FaXTwitter } from 'react-icons/fa6';

const platforms = [
  {
    name: 'Instagram',
    url: 'https://www.instagram.com/betik.digital/',
    Icon: FaInstagram
  },
  {
    name: 'Facebook',
    url: 'https://www.facebook.com/betik.digital/',
    Icon: FaFacebookF
  },
  {
    name: 'X',
    url: 'https://twitter.com/betiktr',
    Icon: FaXTwitter
  },
  {
    name: 'LinkedIn',
    url: 'https://www.linkedin.com/company/betik-digital/',
    Icon: FaLinkedinIn
  },
  {
    name: 'TikTok',
    url: 'https://www.tiktok.com/@betik.digital',
    Icon: FaTiktok
  }
];

export default function SocialLinks() {
  return (
    <div className="social-links">
      {platforms
        .filter(platform => platform.url)
        .map(({ name, url, Icon }) => (
          <a
            key={name}
            href={url}
            aria-label={`Betik ${name}`}
            target="_blank"
            rel="noopener noreferrer"
            className="social-icon"
          >
            <Icon aria-hidden="true" />
          </a>
        ))}
    </div>
  );
}
