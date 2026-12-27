import React from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { BLOCK_PUBLISHER, PUBLISHING_SETTINGS, SAVE_OFFER_NOTICES, SAVE_PUBLISHING_VISIBLE } from '../../../graphql/publishing';
import './PublishingSettings.css';
import { Button } from '../../UI/Button';

/** Whether publishers may send offers, and the ones the author has blocked. Hidden until offers are switched on. */
export default function PublishingSettings({ showToast }) {
  const { data, refetch } = useQuery(PUBLISHING_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save, { loading }] = useMutation(SAVE_PUBLISHING_VISIBLE), [saveNotices, { loading: saving }] = useMutation(SAVE_OFFER_NOTICES), [block, { loading: unblocking }] = useMutation(BLOCK_PUBLISHER);
  if (!data?.appFeatures.publisherOffers) return null;
  const visible = data.me?.authorSettings?.publishingVisible !== false;
  const notices = data.me?.notificationSettings || {};
  const attempt = async (action, message) => { try { await action(); showToast(message, 'success'); } catch (error) { showToast(error.message, 'error'); } };
  const change = event => { const next = event.target.checked; return attempt(() => save({ variables: { visible: next } }), next ? 'Yayınevleri sana teklif gönderebilir.' : 'Yayınevleri sana teklif gönderemez.'); };
  const notify = settings => attempt(() => saveNotices({ variables: { settings } }), 'Bildirim tercihi kaydedildi.');
  const check = (label, checked, onChange) => <label className="publishing-setting"><input type="checkbox" checked={checked} disabled={loading || saving} onChange={onChange} /> {label}</label>;
  const unblock = publisher => attempt(async () => { await block({ variables: { publisherId: publisher.id, blocked: false } }); await refetch(); }, `${publisher.name} engeli kaldırıldı.`);
  return <fieldset className="settings-group"><legend className="settings-group-label">Yayınevi teklifleri</legend>
    {check('Yayınevlerinden teklif almak istiyorum', visible, change)}
    <p className="settings-field-hint">Kapatınca kitapların keşif listesinde kalır, ama anlaşmalı yayınevleri sana yeni teklif gönderemez. Açık görüşmelerin sürer.</p>
    {check('Teklif ve görüşme yeniliklerini uygulamada bildir', notices.publishingOffer !== false && notices.offerUpdate !== false, event => notify({ publishingOffer: event.target.checked, offerUpdate: event.target.checked }))}
    {check('Yeni teklifi e-postayla da bildir', notices.emailOffers !== false, event => notify({ emailOffers: event.target.checked }))}
    {data.blockedPublishers.length > 0 && <><p className="settings-row-sublabel">Engellediğin yayınevleri</p><ul className="publishing-blocked">{data.blockedPublishers.map(publisher => <li key={publisher.id}>{publisher.name}
      <Button variant="outline" size="small" disabled={unblocking} aria-label={`${publisher.name} engelini kaldır`} onClick={() => unblock(publisher)}>Engeli kaldır</Button></li>)}</ul></>}
  </fieldset>;
}
