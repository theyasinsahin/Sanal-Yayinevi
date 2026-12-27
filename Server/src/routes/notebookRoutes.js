import express from 'express';
import User from '../models/user.js';
import { consumeRate } from '../security/rateLimit.js';
import { notebookMarkdown, notebookPdf } from '../services/notebookExport.js';
import { notebookForExport } from '../services/notebookService.js';
import { authenticateUser } from '../utils/auth.js';

const FORMATS = { md: ['text/markdown; charset=utf-8', notebookMarkdown], pdf: ['application/pdf', notebookPdf] };
const STATUS = { BAD_USER_INPUT: 400, UNAUTHENTICATED: 401, NOT_FOUND: 404, RATE_LIMITED: 429 };
const router = express.Router();

router.get('/export', async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' });
  const { format, collectionId } = req.query;
  if (!Object.hasOwn(FORMATS, String(format)) || (collectionId !== undefined && typeof collectionId !== 'string')) return res.status(400).json({ error: 'BAD_USER_INPUT', message: 'Geçersiz dosya biçimi.' });
  try {
    const user = await authenticateUser(req, User), context = { user };
    if (user) await consumeRate('notebook-export', String(user._id), 20, 15 * 60000);
    const [type, render] = FORMATS[format], file = await render(await notebookForExport(context, { collectionId: collectionId || undefined }));
    res.set({ 'Content-Type': type, 'Content-Disposition': `attachment; filename="okur-defterim.${format}"` });
    return res.send(file);
  } catch (error) {
    const code = error.extensions?.code, status = STATUS[code] || 500;
    if (status === 500) console.error('Notebook export failed:', error.name);
    return res.status(status).json({ error: status === 500 ? 'EXPORT_UNAVAILABLE' : code, message: status === 500 ? 'Defter indirilemedi.' : error.message });
  }
});
export default router;
