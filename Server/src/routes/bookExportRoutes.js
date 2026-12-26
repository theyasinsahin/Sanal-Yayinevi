import express from 'express';
import User from '../models/user.js';
import { consumeRate } from '../security/rateLimit.js';
import { exportFile } from '../services/bookExportService.js';
import { authenticateUser } from '../utils/auth.js';

const TYPES = { PDF: 'application/pdf', EPUB: 'application/epub+zip' };
const STATUS = { UNAUTHENTICATED: 401, ENTITLEMENT_REQUIRED: 403, NOT_FOUND: 404, RATE_LIMITED: 429 };
const router = express.Router();

router.get('/:id', async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' });
  try {
    const user = await authenticateUser(req, User);
    if (user) await consumeRate('book-export-download', String(user._id), 60, 15 * 60000);
    const { title, format, file } = await exportFile({ user }, req.params.id), extension = format.toLowerCase();
    const name = encodeURIComponent(`${title.toWellFormed().replace(/[\p{Cc}/\\:*?"<>|]+/gu, ' ').replace(/\s+/gu, ' ').trim() || 'kitap'}.${extension}`).replace(/['()*]/gu, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
    res.set({ 'Content-Type': TYPES[format], 'Content-Disposition': `attachment; filename="kitap.${extension}"; filename*=UTF-8''${name}` });
    return res.send(file);
  } catch (error) {
    const { code, entitlement, plans } = error.extensions || {}, status = STATUS[code] || 500;
    if (status === 500) console.error('Book export download failed:', error.name);
    return res.status(status).json({ error: status === 500 ? 'EXPORT_UNAVAILABLE' : code, message: status === 500 ? 'Dosya indirilemedi.' : error.message, ...(entitlement && { entitlement, plans }) });
  }
});
export default router;
