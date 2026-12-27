import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as templates from '../emails/templates.js';
import { weeklyReportEmail } from '../emails/weeklyReport.js';

// Fully synthetic fixtures: never read .env, connect to SMTP or access a database.
const baseUrl = 'https://example.test';
const notice = { plan: 'Okur', period: 'MONTHLY', amountMinor: 4900, date: new Date('2027-02-01T09:00:00Z'), settingsUrl: `${baseUrl}/profile?sekme=settings&bolum=abonelik`, baseUrl };
const week = { weekStart: new Date('2027-01-04T00:00:00+03:00'), imageUrl: `${baseUrl}/social-share/link-preview.jpg`, reportUrl: `${baseUrl}/karne/2027-01-04`, unsubscribeUrl: `${baseUrl}/api/reports/unsubscribe?token=example-preview-token`, baseUrl,
  previous: { minutes: 180 }, suggestions: [{ title: 'Fener', author: 'Deniz Yılmaz', url: `${baseUrl}/book-detail/ornek` }],
  data: { minutes: 240, books: 2, chapters: 9, activeDays: 5, streak: 8, points: 255, genres: [{ name: 'Roman', minutes: 160 }, { name: 'Şiir', minutes: 80 }], badges: [{ icon: '⏱️', name: 'Okur' }], near: [{ icon: '📚', name: 'Kitap Kurdu', remaining: 60, unit: 'dakika okuma' }], topLine: { text: 'Gece uzundu ve kimse uyumuyordu.', bookTitle: 'Fener', people: 2 } } };
const samples = {
  registration: templates.registrationEmail({ code: '123456', username: 'Deniz', baseUrl }),
  'password-reset': templates.passwordResetEmail({ resetUrl: `${baseUrl}/reset-password/example-preview-token`, baseUrl }),
  'email-changed': templates.emailChangedEmail({ baseUrl }),
  contact: templates.contactMessageEmail({ name: 'Deniz Yılmaz', email: 'deniz@example.test', subject: 'Hikâyemi paylaşmak istiyorum', message: 'Merhaba Betik ekibi,\n\nYazmaya başladığım hikâyemi okurlarla buluşturmak istiyorum. Önerilerinizi paylaşabilir misiniz?\n\nTeşekkürler.', baseUrl }),
  newsletter: templates.newsletterConfirmationEmail({ confirmUrl: `${baseUrl}/newsletter?token=example-preview-token&action=confirm`, unsubscribeUrl: `${baseUrl}/newsletter?token=example-preview-token&action=unsubscribe`, baseUrl }),
  'package-renewal': templates.subscriptionNoticeEmail({ ...notice, kind: 'RENEWAL' }),
  'trial-end': templates.subscriptionNoticeEmail({ ...notice, kind: 'TRIAL_END' }),
  'payment-failed': templates.subscriptionNoticeEmail({ ...notice, kind: 'PAYMENT_FAILED' }),
  'student-price-ending': templates.subscriptionNoticeEmail({ ...notice, kind: 'STUDENT_END' }),
  'publisher-offer': templates.publisherOfferEmail({ publisher: 'Örnek Yayınları', bookTitle: 'Fener', validUntil: new Date('2027-03-01T09:00:00Z'), offerUrl: `${baseUrl}/dashboard/ornek?panel=publishing`, baseUrl }),
  'weekly-report': weeklyReportEmail(week),
  'weekly-report-quiet': weeklyReportEmail({ ...week, suggestions: [], data: { ...week.data, minutes: 0, genres: [], topLine: null, points: 15 } }),
  'student-code': templates.codeEmail({ code: '123456', purpose: 'STUDENT', baseUrl }),
};
const directory = new URL('../../../email-previews/', import.meta.url);
await mkdir(directory, { recursive: true });
for (const [name, message] of Object.entries(samples)) {
  await writeFile(new URL(`${name}.html`, directory), message.html);
  await writeFile(new URL(`${name}.txt`, directory), `${message.subject}\n\n${message.text}`);
}
await writeFile(new URL('index.html', directory), `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Betik e-posta taslakları</title><body style="background:#f5f4f0;color:#1a1a1a;font:18px/1.8 Georgia,serif;max-width:760px;margin:48px auto;padding:20px"><h1>Betik · E-posta taslakları</h1><p>Örnek içerikler kullanılır; e-posta gönderilmez. Dar ekranı görmek için tarayıcıyı küçültebilirsin.</p><ul>${Object.keys(samples).map(name => `<li><a href="${name}.html">${samples[name].subject}</a> · <a href="${name}.txt">Düz metin</a></li>`).join('')}</ul></body></html>`);
console.log(`${Object.keys(samples).length} e-posta taslağı hazır: ${fileURLToPath(new URL('index.html', directory))}`);
