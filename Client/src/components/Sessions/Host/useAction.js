import { useState } from 'react';
import { lockedBy } from '../../../utils/packages';

/** Runs one change at a time and keeps what went wrong: a missing right for the package card, or a message. */
export default function useAction() {
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState(''), [locked, setLocked] = useState(null);
  const run = async work => {
    setBusy(true); setFailure('');
    try { await work(); return true; }
    catch (error) { const lock = lockedBy(error); if (lock) setLocked(lock); else setFailure(error.message); return false; }
    finally { setBusy(false); }
  };
  return { run, busy, failure, setFailure, locked };
}
