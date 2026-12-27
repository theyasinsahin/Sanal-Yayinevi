import React, { Suspense, lazy, useState } from 'react';
import { FlagOutlined } from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import { useRegistration } from '../../hooks/useRegistration';

const ReportDialog = lazy(() => import('./ReportDialog'));

/** "Şikayet et" for one piece of content; renders nothing on the viewer's own content. */
export default function ReportButton({ type, id, ownerId, label = 'Şikayet et', iconOnly = false, className = '' }) {
  const { user } = useAuth() || {};
  const requestRegistration = useRegistration();
  const [open, setOpen] = useState(false);
  if (user && ownerId && String(user.id) === String(ownerId)) return null;
  return <>
    <button type="button" className={`report-button ${className}`.trim()} title={iconOnly ? label : undefined} aria-label={iconOnly ? label : undefined}
      onClick={() => (user ? setOpen(true) : requestRegistration({ action: 'report' }))}>
      <FlagOutlined fontSize="inherit" aria-hidden="true" />{!iconOnly && <span>{label}</span>}
    </button>
    {open && <Suspense fallback={null}><ReportDialog type={type} id={id} onClose={() => setOpen(false)} /></Suspense>}
  </>;
}
