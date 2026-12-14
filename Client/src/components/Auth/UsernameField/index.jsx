import React, { useEffect, useId, useState } from 'react';
import { useQuery } from '@apollo/client';
import { CHECK_USERNAME_AVAILABILITY } from '../../../graphql/queries/user';
import { normalizeUsername, usernameFormatError, formatChangeDate } from '../../../utils/username';
import './UsernameField.css';

const DEBOUNCE_MS = 450;

/** What the form should do with the current name: `idle`, `checking`, `available` or `unavailable`. */
export function usernameStatus({ normalized, current, formatError, checked, loading, settled, locked = false }) {
  // While the 30-day limit is on the field is disabled and no check is made, so there is nothing to wait for.
  if (locked || !normalized || normalized === current) return 'idle';
  if (formatError) return 'unavailable';
  if (!settled || loading || !checked || checked.username !== normalized) return 'checking';
  return checked.available ? 'available' : 'unavailable';
}

/**
 * Username input with a live "available / taken" note, two or three suggestions when the name cannot be
 * used, a preview of how the typed name will be saved and, on the profile, the 30-day change limit.
 */
export default function UsernameField({
  value, onChange, fullName = '', currentUsername = '', changeAvailableAt = null,
  label = 'Kullanıcı adı', name = 'username', icon, disabled = false, onStatusChange,
}) {
  const id = useId();
  const normalized = normalizeUsername(value);
  const current = normalizeUsername(currentUsername);
  const [debounced, setDebounced] = useState(normalized);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(normalized), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [normalized]);

  // An unchanged legacy name is never flagged; the rules apply to new names.
  const formatError = normalized !== current ? usernameFormatError(normalized) : null;
  const locked = Boolean(changeAvailableAt && new Date(changeAvailableAt) > new Date());
  const skip = locked || !debounced || debounced === current || Boolean(usernameFormatError(debounced));
  const { data, loading } = useQuery(CHECK_USERNAME_AVAILABILITY, {
    variables: { username: debounced, fullName: (fullName || '').trim() || null },
    skip, fetchPolicy: 'network-only',
  });
  const checked = data?.checkUsernameAvailability;
  const status = usernameStatus({ normalized, current, formatError, checked, loading, settled: debounced === normalized, locked });
  useEffect(() => { onStatusChange?.(status); }, [status, onStatusChange]);

  const reason = formatError || (status === 'unavailable' ? checked?.reason || 'Bu kullanıcı adı alınmış.' : '');
  const suggestions = status === 'unavailable' && !formatError ? (checked?.suggestions || []).slice(0, 3) : [];
  const showPreview = normalized && value.trim() !== normalized && !formatError;

  return <div className="input-wrapper username-field">
    <label className="input-label" htmlFor={name}>
      {icon && <span className="label-icon">{icon}</span>}
      {label} <span className="required-mark">*</span>
    </label>
    <div className={`input-container${reason ? ' has-error' : ''}`}>
      <input id={name} name={name} type="text" className="form-input" value={value} required
        onChange={event => onChange(event.target.value)} disabled={disabled || locked}
        autoComplete="username" autoCapitalize="none" spellCheck="false" maxLength={40}
        aria-describedby={`${id}-hint ${id}-status`} aria-invalid={reason ? 'true' : undefined} />
    </div>
    <p id={`${id}-hint`} className="username-field-hint">
      {locked
        ? `Kullanıcı adını 30 günde bir değiştirebilirsin. Bir sonraki değişiklik: ${formatChangeDate(changeAvailableAt)}.`
        : '3–20 karakter; küçük harf, rakam, nokta ve alt çizgi.'}
      {showPreview && <> Kaydedilecek ad: <strong>@{normalized}</strong></>}
    </p>
    <p id={`${id}-status`} className={`username-field-status is-${status}`} role="status" aria-live="polite">
      {status === 'checking' && 'Kontrol ediliyor…'}
      {status === 'available' && `@${normalized} müsait.`}
      {status === 'unavailable' && reason}
    </p>
    {suggestions.length > 0 && <div className="username-field-suggestions" role="group" aria-label="Önerilen kullanıcı adları">
      <span>Şunlardan birini seçebilirsin:</span>
      {suggestions.map(suggestion => <button key={suggestion} type="button" className="username-field-chip" onClick={() => onChange(suggestion)}>
        @{suggestion}
      </button>)}
    </div>}
  </div>;
}
