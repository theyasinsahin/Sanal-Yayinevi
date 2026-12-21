const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const LIMIT = 5 * 1024 * 1024;

/** The caller must have checked the host; redirects are refused so that the check holds. */
export async function downloadImage(url, { timeout = 8000 } = {}) {
  const response = await fetch(url, { redirect: 'error', headers: { Accept: TYPES.join(', ') }, signal: AbortSignal.timeout(timeout) });
  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!response.ok || !TYPES.includes(type)) { await response.body?.cancel(); throw new Error('Görsel alınamadı.'); }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > LIMIT) throw new Error('Görsel çok büyük.');
    chunks.push(chunk);
  }
  return { type, body: Buffer.concat(chunks) };
}

/** Reads the size from the file header, before a small file can unpack into a huge picture. */
export function imageSize(file) {
  if (file.length < 30) return null;
  if (file.readUInt32BE(0) === 0x89504e47) return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
  if (file.toString('latin1', 0, 4) === 'RIFF' && file.toString('latin1', 8, 12) === 'WEBP') {
    const kind = file.toString('latin1', 12, 16);
    if (kind === 'VP8X') return { width: 1 + file.readUIntLE(24, 3), height: 1 + file.readUIntLE(27, 3) };
    if (kind === 'VP8 ') return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') { const bits = file.readUInt32LE(21); return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) }; }
    return null;
  }
  if (file.readUInt16BE(0) !== 0xffd8) return null;
  for (let at = 2; at + 9 < file.length;) {
    if (file[at] !== 0xff) return null;
    const marker = file[at + 1];
    if (marker === 0xff) { at += 1; continue; }
    // SOF markers carry the size; C4, C8 and CC share the range but do not.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: file.readUInt16BE(at + 7), height: file.readUInt16BE(at + 5) };
    at += 2 + file.readUInt16BE(at + 2);
  }
  return null;
}
