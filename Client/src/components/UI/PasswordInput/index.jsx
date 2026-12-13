import React, { useState } from 'react';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { Input } from '../Input';

/**
 * Password field with a show/hide toggle. The toggle's name is visually hidden text rather than
 * an aria-label, so `getByLabelText('Şifre')` style queries still find only the input.
 */
export const PasswordInput = ({ disabled = false, ...props }) => {
  const [visible, setVisible] = useState(false);
  return <Input {...props} disabled={disabled} type={visible ? 'text' : 'password'} autoCapitalize="none" spellCheck={false}
    endAdornment={<button type="button" className="password-toggle" onClick={() => setVisible(value => !value)}
      aria-pressed={visible} aria-controls={props.id || props.name} disabled={disabled}>
      {visible ? <VisibilityOff fontSize="small" aria-hidden="true" /> : <Visibility fontSize="small" aria-hidden="true" />}
      <span className="sr-only">{visible ? 'Şifreyi gizle' : 'Şifreyi göster'}</span>
    </button>} />;
};

export default PasswordInput;
