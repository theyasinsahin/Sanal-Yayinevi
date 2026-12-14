import React from 'react';
import { APP_STORE_URL, PLAY_STORE_URL } from '../../../config/integrations';

/** App Store / Google Play links. Nothing is drawn until at least one store address is configured. */
export default function StoreLinks({ appStoreUrl = APP_STORE_URL, playStoreUrl = PLAY_STORE_URL }) {
  const stores = [['App Store’dan indir', appStoreUrl], ['Google Play’den indir', playStoreUrl]].filter(([, url]) => url);
  if (!stores.length) return null;
  return <ul className="store-links" aria-label="Mobil uygulama">
    {stores.map(([label, url]) => <li key={label}><a href={url} target="_blank" rel="noopener noreferrer" className="store-link">{label}</a></li>)}
  </ul>;
}
