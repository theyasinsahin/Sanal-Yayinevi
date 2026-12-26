import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@apollo/client';
import { Button } from '../../../components/UI/Button';
import Feedback from '../../../components/UI/Feedback';
import BirthDateField from '../../../components/Packages/BirthDateField';
import { COMPLETE_GOOGLE_REGISTRATION } from '../../../graphql/mutations/user';
import { errorCode } from '../../../utils/packages';

/** Somebody new from Google: the account is opened only with a birth date. */
export default function GoogleRegistration({ registrationToken, name, onDone }) {
  const [birthDate, setBirthDate] = useState('');
  const [error, setError] = useState(null);
  const [complete, { loading }] = useMutation(COMPLETE_GOOGLE_REGISTRATION);
  // The Google answer is used up or too old: only a new sign-in helps.
  const over = ['REGISTRATION_EXPIRED', 'CONFLICT'].includes(errorCode(error));
  async function submit(event) {
    event.preventDefault();
    setError(null);
    try { const { data } = await complete({ variables: { registrationToken, birthDate } }); onDone(data.completeGoogleRegistration); } catch (failure) { setError(failure); }
  }
  return <form className="google-registration" onSubmit={submit}>
    <h1>{name ? `Hoş geldin, ${name}` : 'Hoş geldin'}</h1>
    <p>Hesabını açmak için doğum tarihini gir.</p>
    <BirthDateField value={birthDate} onChange={event => setBirthDate(event.target.value)} disabled={over} />
    <Feedback error={error} />
    {over ? <Link className="btn btn-primary btn-large" to="/login">Giriş sayfasına dön</Link> : <Button type="submit" size="large" isLoading={loading}>Hesabımı aç</Button>}
  </form>;
}
