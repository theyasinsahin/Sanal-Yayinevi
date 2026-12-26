import { Observable } from '@apollo/client';
import { onError } from '@apollo/client/link/error';

let prompt = null;

/** The mounted dialog registers itself here; it receives the message and answers true to publish the masked text. */
export function registerPersonalInfoPrompt(ask) {
  prompt = ask;
  return () => { if (prompt === ask) prompt = null; };
}

const masked = variables => variables.input
  ? { ...variables, input: { ...variables.input, maskPersonalInfo: true } }
  : { ...variables, maskPersonalInfo: true };

/**
 * The server refuses a public text that holds a phone number, address and the like until its writer decides.
 * Asking here covers every form at once: "hide it" sends the same request again, "edit" hands the error to the form.
 */
export const createPersonalInfoLink = () => onError(({ graphQLErrors, operation, forward, response }) => {
  const error = graphQLErrors?.find(item => item.extensions?.code === 'PERSONAL_INFO_CONFIRM');
  if (!error || !prompt) return undefined;
  return new Observable(observer => {
    let subscription;
    let closed = false;
    prompt(error.message).then(hide => {
      if (closed) return;
      if (!hide) { observer.next(response); observer.complete(); return; }
      operation.variables = masked(operation.variables);
      subscription = forward(operation).subscribe(observer);
    });
    return () => { closed = true; subscription?.unsubscribe(); };
  });
});
