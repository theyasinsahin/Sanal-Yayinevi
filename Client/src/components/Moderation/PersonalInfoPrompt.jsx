import React, { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '../UI/ConfirmDialog';
import { registerPersonalInfoPrompt } from '../../utils/personalInfoLink';
// Report buttons and review badges appear on many pages; their few rules load once with this site-wide component.
import './Moderation.css';

/** Asks the writer what to do when a public text holds personal details. Mounted once for the whole site. */
export default function PersonalInfoPrompt() {
  const [message, setMessage] = useState(null);
  const answer = useRef(null);
  const settle = hide => { answer.current?.(hide); answer.current = null; setMessage(null); };

  useEffect(() => registerPersonalInfoPrompt(text => new Promise(resolve => {
    answer.current?.(false);
    answer.current = resolve;
    setMessage(text);
  })), []);
  useEffect(() => () => answer.current?.(false), []);

  if (!message) return null;
  return <ConfirmDialog title="Kişisel bilgi paylaşmak üzeresin" message={message} tone="danger"
    cancelLabel="Metni düzenle" confirmLabel="Gizleyerek yayımla"
    onCancel={() => settle(false)} onConfirm={() => settle(true)} />;
}
