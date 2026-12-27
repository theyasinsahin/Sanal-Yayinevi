import React, { useState } from 'react';
import { useMutation } from '@apollo/client';
import { Button } from '../UI/Button';
import { Input } from '../UI/Input';
import Feedback from '../UI/Feedback';
import { CONFIRM_STUDENT_CODE, REQUEST_STUDENT_CODE } from '../../graphql/subscription';

/** Two small steps: a code to the school address, then the code itself. Not a form, because it sits inside one. */
export default function StudentVerification({ onVerified }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [request, { loading: requesting }] = useMutation(REQUEST_STUDENT_CODE);
  const [confirm, { loading: confirming }] = useMutation(CONFIRM_STUDENT_CODE);
  const attempt = work => async () => { setError(''); try { await work(); } catch (failure) { setError(failure.message); } };
  const send = attempt(async () => { await request({ variables: { schoolEmail: email.trim() } }); setSent(true); });
  const check = attempt(async () => { await confirm({ variables: { code: code.trim() } }); await onVerified(); });
  return <fieldset className="package-fieldset">
    <legend>Öğrenci doğrulaması</legend>
    <Input label="Okul e-postan (edu.tr)" name="schoolEmail" type="email" value={email} onChange={event => { setEmail(event.target.value); setSent(false); }} maxLength={254} />
    {!sent && <Button variant="outline" onClick={send} isLoading={requesting} disabled={!email.trim()}>Kod gönder</Button>}
    {sent && <>
      <p role="status">{email.trim()} adresine 10 dakika geçerli bir kod gönderdik.</p>
      <Input label="Doğrulama kodu" name="studentCode" value={code} onChange={event => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
      <Button variant="outline" onClick={check} isLoading={confirming} disabled={!/^\d{6}$/.test(code.trim())}>Adresi doğrula</Button>
    </>}
    <Feedback error={error} />
  </fieldset>;
}
