import React, { useMemo, useState } from 'react';
import { useLazyQuery, useMutation } from '@apollo/client';
import { Link } from 'react-router-dom';
import { ESTIMATE_PRINT, SEND_OFFER_REQUEST } from '../../graphql/publishing';
import useEntitlement from '../../hooks/useEntitlement';
import { errorCode, lockedBy } from '../../utils/packages';
import { day } from '../../utils/publishing';
import EntitlementCard from '../Packages/EntitlementCard';
import { Button } from '../UI/Button';
import Feedback from '../UI/Feedback';
import { Input } from '../UI/Input';
import { Select } from '../UI/Select';
import { Textarea } from '../UI/Textarea';
import { Estimate } from './Parts';

const RIGHT = 'AUTHOR_PUBLISHER_REQUESTS';
const unique = values => [...new Set(values)];

/** Prices come from the publisher's own table, so only the combinations in it can be chosen. */
export function useSpecs(publisher, suggested) {
  const rows = publisher.options || [];
  const [picked, setPicked] = useState({});
  const first = suggested.find(item => rows.some(row => row.size === item.size && row.pagesMin <= item.pages && item.pages <= row.pagesMax)) || suggested.find(item => rows.some(row => row.size === item.size));
  const size = picked.size || first?.size || rows[0]?.size;
  const pages = picked.pages ?? String(suggested.find(item => item.size === size)?.pages || '');
  const values = { size, pages };
  let left = rows.filter(row => row.size === size && row.pagesMin <= Number(pages) && Number(pages) <= row.pagesMax);
  const choices = { sizes: unique(rows.map(row => row.size)) };
  for (const [key, list] of [['paper', 'papers'], ['cover', 'covers'], ['innerColor', 'innerColors']]) {
    choices[list] = unique(left.map(row => row[key]));
    values[key] = choices[list].includes(picked[key]) ? picked[key] : choices[list][0];
    left = left.filter(row => row[key] === values[key]);
  }
  choices.quantities = unique(left.flatMap(row => row.quantities)).sort((a, b) => a - b);
  values.quantity = choices.quantities.includes(Number(picked.quantity)) ? Number(picked.quantity) : choices.quantities[0];
  return { choices, values, ready: values.quantity !== undefined, set: (name, value) => setPicked(current => ({ ...current, [name]: value })) };
}

export default function PrintCalculator({ bookId, publisher, publishing, labels, onSent }) {
  const entitled = useEntitlement(RIGHT);
  const { choices, values, ready, set } = useSpecs(publisher, publishing.suggestedPages);
  const [locked, setLocked] = useState(null), [error, setError] = useState(null), [result, setResult] = useState(null);
  const [chapters, setChapters] = useState([]), [message, setMessage] = useState(''), [agreed, setAgreed] = useState(false);
  const [estimate, { loading: calculating }] = useLazyQuery(ESTIMATE_PRINT, { fetchPolicy: 'network-only' });
  const [send, { loading: sending }] = useMutation(SEND_OFFER_REQUEST);
  const specs = useMemo(() => ({ size: values.size, pages: Number(values.pages), paper: values.paper, cover: values.cover, innerColor: values.innerColor, quantity: values.quantity }),
    [values.size, values.pages, values.paper, values.cover, values.innerColor, values.quantity]);
  const current = result && JSON.stringify(result.specs) === JSON.stringify(specs) ? result.estimate : null;
  if (locked || !entitled) return <EntitlementCard {...(locked || { entitlement: RIGHT })} title="Baskı hesabı ve teklif talebi"><p>Yayınevlerinden gelen teklifleri görmek ve yanıtlamak ücretsizdir. Teklif istemek için paket gerekir.</p></EntitlementCard>;

  const failed = problem => { const lock = lockedBy(problem); if (lock) setLocked(lock); else setError(problem); };
  const calculate = async event => {
    event.preventDefault(); setError(null);
    const { data, error: problem } = await estimate({ variables: { bookId, publisherId: publisher.id, specs } });
    if (problem) failed(problem); else setResult({ specs, estimate: data.estimatePrint });
  };
  const submit = async event => {
    event.preventDefault(); setError(null);
    try {
      await send({ variables: { input: { bookId, publisherId: publisher.id, specs, priceTableVersion: current.priceTableVersion, sampleChapterIds: chapters, message: message.trim() || null, consent: { publisherId: publisher.id, version: publishing.consent.version } } } });
      onSent();
    } catch (problem) { failed(problem); }
  };
  const list = (name, label, key) => <Select name={`${publisher.id}-${name}`} label={label} value={String(values[name] ?? '')} onChange={event => { set(name, event.target.value); }} disabled={!choices[key].length}
    options={choices[key].map(value => ({ value: String(value), label: labels?.[key]?.find(item => item.code === value)?.label || value.toLocaleString('tr-TR') }))} />;
  const toggle = id => setChapters(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
  const canSend = publisher.thresholdReached && !publishing.blockers.length && !publisher.openRequestId;
  return <div>
    <form onSubmit={calculate} aria-label={`${publisher.name} baskı hesabı`}>
      <div className="publishing-fields">
        {list('size', 'Boyut', 'sizes')}
        <Input name={`${publisher.id}-pages`} label="Sayfa sayısı" type="number" min={16} max={2000} value={values.pages} onChange={event => set('pages', event.target.value)} required />
        {list('paper', 'Kâğıt', 'papers')}{list('cover', 'Kapak', 'covers')}{list('innerColor', 'İç baskı', 'innerColors')}{list('quantity', 'Adet', 'quantities')}
      </div>
      <p className="publishing-note">Sayfa sayısı {publishing.wordCount.toLocaleString('tr-TR')} kelimeden tahmin edildi, değiştirebilirsin.</p>
      {!ready && <p role="status">Yayınevinin fiyat tablosunda bu boyut ve sayfa sayısı yok. Başka bir seçim dene.</p>}
      <div className="publishing-actions"><Button type="submit" variant="outline" disabled={!ready} isLoading={calculating}>Tahmini tutarı hesapla</Button></div>
    </form>
    {current && <Estimate estimate={current} />}
    {current && canSend && <form onSubmit={submit} style={{ marginTop: '1rem' }} aria-label="Teklif talebi">
      <h4>Teklif iste</h4>
      <fieldset><legend>Örnek bölümler (en çok {publishing.sampleLimit})</legend>
        {publishing.chapters.map(chapter => <label key={chapter.id} className="publishing-check"><input type="checkbox" checked={chapters.includes(chapter.id)} disabled={!chapters.includes(chapter.id) && chapters.length >= publishing.sampleLimit} onChange={() => toggle(chapter.id)} /> {chapter.title}</label>)}
      </fieldset>
      <Textarea name={`${publisher.id}-message`} label="Yayınevine mesaj (isteğe bağlı)" rows={3} maxLength={2000} value={message} onChange={event => setMessage(event.target.value)} />
      <details><summary>{publishing.consent.title}</summary><p className="publishing-sample">{publishing.consent.body}</p></details>
      <label className="publishing-check"><input type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} required /> Yazar dosyamın yalnızca {publisher.name} ile paylaşılmasına onay veriyorum.</label>
      <div className="publishing-actions"><Button type="submit" isLoading={sending} disabled={!agreed || !chapters.length}>Talebi gönder</Button></div>
      <p className="publishing-note">{publisher.name}, {publisher.responseDays} gün içinde yanıt vermeyi taahhüt eder. Talep göndermek seni bağlamaz. <Link to="/imza-oncesi">İmzadan önce nelere bakmalı?</Link></p>
    </form>}
    <Feedback error={errorCode(error) === 'PRICES_EXPIRED' ? `Fiyat tablosunun süresi ${day(publisher.pricesValidUntil)} günü doldu. Yayınevi yenileyince yeniden dene.` : errorCode(error) === 'BIRTH_DATE_REQUIRED' ? 'Teklif istemek için önce Ayarlar’daki Kişisel Bilgiler bölümünden doğum tarihini gir.' : error} />
  </div>;
}
