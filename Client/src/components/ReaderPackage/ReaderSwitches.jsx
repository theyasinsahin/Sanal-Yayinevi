import React from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { BUNDLE_BADGE, SET_BUNDLE_BADGE_HIDDEN } from '../../graphql/bundle';
import { READER_SETTINGS, SAVE_WEEKLY_REPORT_EMAIL, SET_PERSONAL_RECOMMENDATIONS } from '../../graphql/readerPackage';
import { errorCode } from '../../utils/packages';
import EntitlementCard from '../Packages/EntitlementCard';

const Row = ({ label, sub, checked, disabled, onChange }) => <div className="settings-row">
  <div className="settings-row-info"><span className="settings-row-label">{label}</span><span className="settings-row-sublabel">{sub}</span></div>
  <div className="settings-row-control"><label className="settings-toggle">
    <input type="checkbox" aria-label={label} checked={checked} disabled={disabled} onChange={onChange} /><span className="toggle-track" /></label></div>
</div>;
const useSwitch = (mutation, showToast) => {
  const [save, { loading }] = useMutation(mutation);
  const change = async (variables, message, explain = error => error.message) => {
    try { await save({ variables }); showToast(message, 'success'); } catch (error) { showToast(explain(error), 'error'); }
  };
  return [change, loading];
};

/** The weekly report by e-mail. Shown to members who get a report. */
export function WeeklyReportSwitch({ showToast }) {
  const { data } = useQuery(READER_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [change, saving] = useSwitch(SAVE_WEEKLY_REPORT_EMAIL, showToast);
  if (!data?.appFeatures.weeklyReport || !data.me?.entitlements.includes('READER_WEEKLY_REPORT')) return null;
  return <div className="settings-group"><span className="settings-group-label">E-posta</span>
    <Row label="Haftalık okuma karnesi" sub="Pazartesi sabahı geçen haftanın karnesi e-postana gelir. Kapatsan da karneni sitede görebilirsin." disabled={saving}
      checked={data.me.notificationSettings?.emailWeeklyReport !== false}
      onChange={event => change({ settings: { emailWeeklyReport: event.target.checked } }, event.target.checked ? 'Haftalık karne e-postayla gelecek.' : 'Haftalık karne e-postası kapatıldı.')} />
  </div>;
}

/** What others see of the package on the profile. Members without a package have nothing to hide, unless they hid it earlier. */
export function BundleBadgeSwitch({ showToast }) {
  const { data } = useQuery(BUNDLE_BADGE, { fetchPolicy: 'cache-and-network' });
  const [change, saving] = useSwitch(SET_BUNDLE_BADGE_HIDDEN, showToast);
  if (!data?.me || data.me.role === 'ADMIN' || !(data.me.packageFrame || data.me.bundleBadgeHidden)) return null;
  return <div className="settings-group"><span className="settings-group-label">Paketim</span>
    {/* TODO(KVKK): others can see which package a member has; the privacy text has to say so. */}
    <Row label="Paket çerçevemi göster" sub="Profil fotoğrafının çevresindeki ince çerçeveden herkes hangi pakette olduğunu görür. Kapatırsan çerçeve ve “Yerli” rozeti kimseye görünmez." checked={!data.me.bundleBadgeHidden} disabled={saving}
      onChange={event => change({ hidden: !event.target.checked }, event.target.checked ? 'Paket çerçeven profilinde görünüyor.' : 'Paket çerçeven gizlendi.')} />
  </div>;
}

const REFUSALS = {
  BIRTH_DATE_REQUIRED: 'Kişisel öneriyi açmak için önce Hesap bölümünden gerçek doğum tarihini gir.',
  ADULT_REQUIRED: 'Kişisel öneri 18 yaş ve üstü içindir. Basit öneriler sana açık kalır.',
};
/** The explicit choice behind recommendations made from the reading history. Off until the reader turns it on. */
export function PersonalRecommendationsSwitch({ showToast }) {
  const { data } = useQuery(READER_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [change, saving] = useSwitch(SET_PERSONAL_RECOMMENDATIONS, showToast);
  if (!data?.appFeatures.aiRecommendations || !data.me) return null;
  const enabled = Boolean(data.me.personalRecommendations);
  // Someone whose package ended can still switch it off, which also deletes what was prepared.
  if (!enabled && !data.me.entitlements.includes('READER_AI_RECOMMENDATIONS')) return data.appFeatures.subscriptions ? <EntitlementCard entitlement="READER_AI_RECOMMENDATIONS" /> : null;
  return <div className="settings-group"><span className="settings-group-label">Öneriler</span>
    {/* TODO(KVKK): the explicit consent text for this choice is written by the lawyer. */}
    <Row label="Okuma geçmişime göre öneri hazırla" disabled={saving} checked={enabled}
      sub="Okuduğun kitapların türleri ve etiketleri, adın ve hesabın olmadan yapay zekâ hizmetine gider. Kitaplardaki satırların ve notların gitmez. Kapatınca hazırlanan öneriler silinir."
      onChange={event => change({ enabled: event.target.checked }, event.target.checked ? 'Kişisel önerin hazırlanacak. Keşfet’teki “Senin için” sekmesinde göreceksin.' : 'Kişisel öneri kapatıldı, hazırlananlar silindi.', error => REFUSALS[errorCode(error)] || error.message)} />
  </div>;
}
