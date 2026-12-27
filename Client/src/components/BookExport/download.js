import { API_URL } from '../../config/api';
import { sessionToken } from '../../utils/authSession';

/** Hands a file that is already in memory to the browser. */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Fetches a private file of the server with the session token and hands it to the browser. */
export async function downloadFile(path, name) {
  const response = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${sessionToken()}` } });
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    const error = new Error(details?.message || 'Dosya indirilemedi. Lütfen tekrar dene.');
    // The same shape as a refused GraphQL request, so that the same card can explain it.
    if (details?.error === 'ENTITLEMENT_REQUIRED') error.graphQLErrors = [{ extensions: { code: details.error, entitlement: details.entitlement, plans: details.plans } }];
    throw error;
  }
  saveBlob(await response.blob(), name);
}
export const downloadExport = (id, name) => downloadFile(`/api/exports/${encodeURIComponent(id)}`, name);
