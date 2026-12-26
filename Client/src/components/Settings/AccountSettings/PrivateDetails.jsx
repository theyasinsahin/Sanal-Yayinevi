import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Button } from '../../UI/Button';
import { Input } from '../../UI/Input';
import BirthDateField from '../../Packages/BirthDateField';
import { CONFIRM_EMAIL_CODE, REQUEST_EMAIL_CODE, UPDATE_BIRTH_DATE } from '../../../graphql/mutations/user';
import { MY_ACCOUNT } from '../../../graphql/queries/user';

function EmailVerification({ showToast }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [request, { loading: requesting }] = useMutation(REQUEST_EMAIL_CODE);
  const [confirm, { loading: confirming }] = useMutation(CONFIRM_EMAIL_CODE);
  const attempt = work => async () => { try { await work(); } catch (error) { showToast(error.message, 'error'); } };
  return <div className="settings-group">
    <span className="settings-group-label">E-posta Doğrulaması</span>
    <p className="settings-field-hint">E-posta adresin henüz doğrulanmadı. Doğrulamak için adresine bir kod gönderelim.</p>
    {sent && <Input label="Doğrulama kodu" name="emailCode" value={code} onChange={event => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />}
    <div className="settings-actions">
      {sent && <Button onClick={attempt(async () => { await confirm({ variables: { code: code.trim() } }); showToast('E-posta adresin doğrulandı.', 'success'); })} isLoading={confirming} disabled={!/^\d{6}$/.test(code.trim())}>Doğrula</Button>}
      <Button variant="outline" onClick={attempt(async () => { await request(); setSent(true); showToast('Kod e-posta adresine gönderildi.', 'success'); })} isLoading={requesting}>{sent ? 'Yeni kod gönder' : 'Kod gönder'}</Button>
    </div>
  </div>;
}

function BirthDate({ account, showToast }) {
  const [value, setValue] = useState(account.birthDateNeeded ? '' : account.birthDate || '');
  const [save, { loading }] = useMutation(UPDATE_BIRTH_DATE);
  const changed = value && (account.birthDateNeeded || value !== account.birthDate);
  const submit = async () => {
    try { await save({ variables: { birthDate: value } }); showToast('Doğum tarihin kaydedildi.', 'success'); } catch (error) { showToast(error.message, 'error'); }
  };
  const rule = account.birthDateNeeded ? 'Henüz doğum tarihini girmedin.' : account.canCorrectBirthDate ? 'Yanlış girdiysen bir kez düzeltebilirsin.' : 'Yeniden değiştirmek için destek ekibine yaz.';
  return <div className="settings-group">
    <span className="settings-group-label">Doğum Tarihi</span>
    <BirthDateField value={value} onChange={event => setValue(event.target.value)} disabled={!account.canCorrectBirthDate} hint={`Yalnızca sen görürsün, profilinde yer almaz. ${rule}`} required={false} />
    {changed && account.canCorrectBirthDate && <div className="settings-actions"><Button onClick={submit} isLoading={loading}>Doğum tarihini kaydet</Button></div>}
  </div>;
}

/** What only the member may see or change about their account. */
export default function PrivateDetails({ showToast }) {
  const { data } = useQuery(MY_ACCOUNT, { fetchPolicy: 'cache-and-network' });
  if (!data?.me) return null;
  return <>
    {!data.me.isVerified && <EmailVerification showToast={showToast} />}
    <BirthDate key={data.me.birthDate} account={data.me} showToast={showToast} />
  </>;
}
