import { API_URL } from '../../config/api';
import { sessionToken } from '../../utils/authSession';

/** Fetches a finished file with the session token and hands it to the browser. */
export async function downloadExport(id, name) {
  const response = await fetch(`${API_URL}/api/exports/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${sessionToken()}` } });
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    const error = new Error(details?.message || 'Dosya indirilemedi. Lütfen tekrar dene.');
    // The same shape as a refused GraphQL request, so that the same card can explain it.
    if (details?.error === 'ENTITLEMENT_REQUIRED') error.graphQLErrors = [{ extensions: { code: details.error, entitlement: details.entitlement, plans: details.plans } }];
    throw error;
  }
  const url = URL.createObjectURL(await response.blob()), link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
