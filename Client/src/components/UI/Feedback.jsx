import React from 'react';

/** Result line of an action: an error is announced at once, a message politely. */
export default function Feedback({ error, message }) {
  return <>
    {error && <p className="ui-notice ui-notice--error" role="alert">{error.message || error}</p>}
    {message && <p className="ui-notice" role="status">{message}</p>}
  </>;
}
