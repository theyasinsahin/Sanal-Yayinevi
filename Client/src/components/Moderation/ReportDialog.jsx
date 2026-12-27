import React, { useId, useState } from 'react';
import { useMutation } from '@apollo/client';
import ConfirmDialog from '../UI/ConfirmDialog';
import { Select } from '../UI/Select';
import { Textarea } from '../UI/Textarea';
import { REPORT_CONTENT } from '../../graphql/moderation';
import { REASON_LABELS, TARGET_LABELS } from './labels';

const reasons = [{ value: '', label: 'Bir neden seç' }, ...Object.entries(REASON_LABELS).map(([value, label]) => ({ value, label }))];

export default function ReportDialog({ type, id, onClose }) {
  const fieldId = useId();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [report, { loading }] = useMutation(REPORT_CONTENT);

  const send = async () => {
    if (loading) return;
    if (!reason) { setError('Lütfen bir neden seç.'); return; }
    setError('');
    try {
      const { data } = await report({ variables: { targetType: type, targetId: id, reason, note: note.trim() } });
      setDone(data.reportContent.alreadyReported ? 'Bunu daha önce bildirmiştin; incelememiz sürüyor.' : 'Teşekkürler, bildirimin ekibimize ulaştı. Kim olduğun içeriğin sahibine söylenmez.');
    } catch (failure) { setError(failure.message); }
  };

  if (done) return <ConfirmDialog title="Bildirimin alındı" message={done} cancelLabel={null} confirmLabel="Kapat" onConfirm={onClose} onCancel={onClose} />;
  return <ConfirmDialog title={`${TARGET_LABELS[type]} için şikayet`} confirmLabel="Şikayeti gönder" busy={loading} onConfirm={send} onCancel={onClose}
    message={type === 'MESSAGE' ? 'Bu mesajı ekibimiz okuyacak. Konuşmanın geri kalanı incelenmez.' : 'Bildirimini ekibimiz inceleyecek.'}>
    <Select label="Neden" name={`${fieldId}-reason`} value={reason} options={reasons} onChange={event => setReason(event.target.value)} disabled={loading} />
    <Textarea label="Açıklama (isteğe bağlı)" name={`${fieldId}-note`} value={note} rows={3} maxLength={500} onChange={event => setNote(event.target.value)} disabled={loading} />
    {error && <p className="ui-notice ui-notice--error" role="alert">{error}</p>}
  </ConfirmDialog>;
}
