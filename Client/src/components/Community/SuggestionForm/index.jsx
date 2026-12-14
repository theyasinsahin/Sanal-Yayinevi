import React, { useState } from 'react';
import { useMutation } from '@apollo/client';
import { Button } from '../../UI/Button';
import { useAuth } from '../../../context/AuthContext';
import { SEND_SUGGESTION } from '../../../graphql/mutations/community';

const CATEGORIES = [
  ['FEATURE', 'Bir özellik'],
  ['BOOK', 'Bir kitap ya da yazar'],
  ['PROBLEM', 'Bir sorun'],
  ['OTHER', 'Diğer'],
];

/** "Betik'e öner": a short suggestion that reaches the team by e-mail. Members are answered at their account address. */
export default function SuggestionForm() {
  const { user } = useAuth() || {};
  const [send] = useMutation(SEND_SUGGESTION);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true); setResult(null);
    try {
      const response = await send({ variables: { input: {
        category: data.get('category'), message: data.get('message'), website: data.get('website'),
        ...(!user && data.get('email') ? { email: data.get('email') } : {}),
      } } });
      setResult({ message: response.data.sendSuggestion.message }); form.reset();
    } catch (error) { setResult({ error: true, message: error.message }); }
    finally { setBusy(false); }
  }
  return <section id="oner" className="community-suggest" aria-labelledby="suggest-title">
    <h2 id="suggest-title">Betik’e öner</h2>
    <p>Eksik bulduğun bir özellik, kataloğa eklenmesini istediğin bir kitap ya da yazar, karşılaştığın bir sorun… Önerin doğrudan ekibe e-postayla ulaşır.</p>
    <form className="community-form" onSubmit={submit} aria-label="Öneri formu">
      <label>Önerinin konusu
        <select name="category" defaultValue="FEATURE">{CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      <label>Önerin<textarea name="message" required minLength={10} maxLength={2000} /></label>
      {user
        ? <p>Yanıtımız hesabına kayıtlı e-posta adresine gelir.</p>
        : <label>E-posta (isteğe bağlı, yanıt istersen)<input name="email" type="email" autoComplete="email" maxLength={254} /></label>}
      <div hidden><label>Web sitesi<input name="website" autoComplete="off" tabIndex={-1} /></label></div>
      <Button type="submit" isLoading={busy}>Öneriyi gönder</Button>
      {result && <p className={`ui-notice ui-notice--${result.error ? 'error' : 'success'}`} role={result.error ? 'alert' : 'status'}>{result.message}</p>}
    </form>
  </section>;
}
