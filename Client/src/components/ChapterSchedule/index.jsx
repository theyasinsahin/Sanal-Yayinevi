import React, { useState } from 'react';
import { useMutation } from '@apollo/client';
import { CANCEL_CHAPTER_SCHEDULE, SCHEDULE_CHAPTER } from '../../graphql/mutations/chapter';
import { GET_BOOK_BY_ID } from '../../graphql/queries/book';
import useEntitlement from '../../hooks/useEntitlement';
import { lockedBy } from '../../utils/packages';
import EntitlementCard from '../Packages/EntitlementCard';
import { Button } from '../UI/Button';
import ConfirmDialog from '../UI/ConfirmDialog';
import './ChapterSchedule.css';

export const scheduleTime = value => new Date(value).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** The value of a datetime-local field: the time on the author's own clock. */
export const localInput = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const tomorrow = () => { const date = new Date(); date.setDate(date.getDate() + 1); date.setMinutes(0, 0, 0); return date; };

/** Publication time of a hidden chapter: what is planned, and the ways to set, move or drop it. */
export default function ChapterSchedule({ chapter, bookId, disabled, onDone, beforeChange }) {
  const entitled = useEntitlement('AUTHOR_SCHEDULED_CHAPTERS');
  const refresh = { refetchQueries: [{ query: GET_BOOK_BY_ID, variables: { id: bookId } }], awaitRefetchQueries: true };
  const [schedule] = useMutation(SCHEDULE_CHAPTER, refresh), [cancel] = useMutation(CANCEL_CHAPTER_SCHEDULE, refresh);
  const [open, setOpen] = useState(false), [value, setValue] = useState(''), [failure, setFailure] = useState(''), [locked, setLocked] = useState(null), [busy, setBusy] = useState(false);
  const { scheduleState: state, publishAt } = chapter;

  const start = () => { setValue(localInput(state === 'SCHEDULED' ? new Date(publishAt) : tomorrow())); setFailure(''); setOpen(true); };
  const run = async work => {
    setBusy(true); setFailure('');
    try { await work(); setOpen(false); }
    catch (error) { const lock = lockedBy(error); if (lock) { setLocked(lock); setOpen(false); } else setFailure(error.message); }
    finally { setBusy(false); }
  };
  const save = () => {
    const time = new Date(value);
    if (Number.isNaN(time.getTime()) || time <= new Date()) { setFailure('İleri bir tarih ve saat seç.'); return undefined; }
    // The text is stored first, so that what is planned is what the author sees.
    return run(async () => { await beforeChange?.(); await schedule({ variables: { chapterId: chapter.id, publishAt: time.toISOString() } }); onDone?.('Yayın zamanı kaydedildi.'); });
  };

  const missing = locked || (!entitled && !state ? { entitlement: 'AUTHOR_SCHEDULED_CHAPTERS' } : null);
  return <section className="chapter-schedule" aria-label="Zamanlı yayın">
    {missing ? <details><summary>Bu bölüm gizli. İleri bir tarihte yayınlamak ister misin?</summary><EntitlementCard {...missing} /></details> : <>
      <p>{state === 'SCHEDULED' ? <>Bu bölüm <strong>{scheduleTime(publishAt)}</strong> tarihinde kendiliğinden yayınlanacak. O zamana kadar okurlar bu bölümün varlığını görmez.</>
        : state === 'BLOCKED' ? <span role="alert">Bu bölüm planlanan zamanda yayınlanamadı. Nedeni bildirimlerinde. Düzeltip yeni bir zaman seçebilirsin.</span>
          : 'Bu bölüm gizli. İstersen ileri bir tarihte kendiliğinden yayınlansın.'}</p>
      <div className="chapter-schedule__actions">
        {(entitled || state !== 'SCHEDULED') && <Button type="button" variant="outline" size="small" disabled={disabled || busy} onClick={start}>{state === 'SCHEDULED' ? 'Zamanı değiştir' : 'Yayın zamanı seç'}</Button>}
        {state && <Button type="button" variant="ghost" size="small" disabled={disabled || busy} onClick={() => run(async () => { await cancel({ variables: { chapterId: chapter.id } }); onDone?.('Plan kaldırıldı. Bölüm gizli kaldı.'); })}>Planı kaldır</Button>}
      </div>
      {failure && !open && <p role="alert">{failure}</p>}
    </>}
    {open && <ConfirmDialog title="Ne zaman yayınlansın?" message="Bölüm bu zamanda okurlara açılır ve kitabı takip edenlere bildirim gider. Saat, bulunduğun yerin saatidir." confirmLabel="Kaydet" busy={busy} onCancel={() => setOpen(false)} onConfirm={save}>
      <label className="chapter-schedule__field">Tarih ve saat
        <input type="datetime-local" value={value} min={localInput(new Date())} disabled={busy} onChange={event => setValue(event.target.value)} /></label>
      {failure && <p role="alert">{failure}</p>}
    </ConfirmDialog>}
  </section>;
}
