// The weekly report e-mail. It holds the member's own numbers and free book suggestions, and never a word about packages,
// prices or campaigns: that would make it an advertisement, which needs a separate consent.
import { button, escapeHtml, layout, paragraph, safeUrl } from './templates.js';

const number = value => new Intl.NumberFormat('tr-TR').format(value);
const day = date => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' }).format(date);
const heading = value => `<h2 style="margin:28px 0 12px;font:700 19px/1.4 Georgia,Times,serif;color:#1a1a1a;">${escapeHtml(value)}</h2>`;
const table = rows => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font:15px/1.8 Arial,Helvetica,sans-serif;color:#4a4a4a;">${rows.map(([name, value]) => `<tr><td style="padding:4px 0;border-bottom:1px solid #e8e4d8;">${escapeHtml(name)}</td><td align="right" style="padding:4px 0;border-bottom:1px solid #e8e4d8;color:#1a1a1a;">${escapeHtml(value)}</td></tr>`).join('')}</table>`;

export function weeklyReportEmail({ weekStart, data, previous, suggestions = [], imageUrl, reportUrl, unsubscribeUrl, baseUrl }) {
  const week = `${day(weekStart)} – ${day(new Date(weekStart.getTime() + 6.5 * 86400000))}`, quiet = !data.minutes;
  const url = safeUrl(reportUrl), leave = safeUrl(unsubscribeUrl), picture = safeUrl(imageUrl);
  const change = previous && !quiet ? data.minutes - previous.minutes : null;
  const compared = change === null ? '' : change > 0 ? `Önceki haftadan ${number(change)} dakika fazla.` : change < 0 ? `Önceki haftadan ${number(-change)} dakika az.` : 'Önceki haftayla aynı.';
  const intro = quiet ? `Bu hafta (${week}) okuma kaydın yok, ama Betik’te boş durmadın.` : `Bu hafta (${week}) ${number(data.minutes)} dakika okudun. ${compared}`.trim();
  const numbers = quiet ? [['Puan', number(data.points)]] : [['Kitap', number(data.books)], ['Bölüm', number(data.chapters)], ['Aktif gün', number(data.activeDays)], ['Kesintisiz seri', `${number(data.streak)} gün`], ['Puan', number(data.points)]];
  const badges = data.badges.map(badge => `${badge.icon} ${badge.name}`), near = data.near.map(badge => [`${badge.icon} ${badge.name}`, `${number(badge.remaining)} ${badge.unit} kaldı`]);
  const quoted = !quiet && data.topLine ? `“${data.topLine.text}”${data.topLine.bookTitle ? ` — ${data.topLine.bookTitle}` : ''}` : '';
  const sections = [
    ['', numbers.map(row => row.join(': ')), table(numbers)],
    ...(!quiet && data.genres.length ? [['Türlere göre', data.genres.map(genre => `${genre.name}: ${number(genre.minutes)} dk`), table(data.genres.slice(0, 6).map(genre => [genre.name, `${number(genre.minutes)} dk`]))]] : []),
    ...(badges.length ? [['Kazandığın rozetler', badges, paragraph(badges.join('\n'))]] : []),
    ...(near.length ? [['Yaklaştığın rozetler', near.map(row => row.join(': ')), table(near)]] : []),
    ...(quoted ? [['Haftanın satırı', [quoted], paragraph(quoted)]] : []),
    ...(suggestions.length ? [['Belki seversin', suggestions.map(book => `${book.title}${book.author ? ` (${book.author})` : ''}: ${book.url}`),
      suggestions.map(book => `<p style="margin:0 0 10px;font:15px/1.7 Georgia,Times,serif;"><a href="${escapeHtml(safeUrl(book.url))}" style="color:#1a1a1a;">${escapeHtml(book.title)}</a>${book.author ? ` <span style="color:#6b6b6b;">${escapeHtml(book.author)}</span>` : ''}</p>`).join('')]] : []),
  ];
  const image = quiet ? '' : `<img src="${escapeHtml(picture)}" width="536" alt="${escapeHtml(`Haftalık karne: ${number(data.minutes)} dakika, ${number(data.books)} kitap, ${number(data.activeDays)} aktif gün`)}" style="display:block;width:100%;max-width:536px;height:auto;margin:0 0 20px;border:0;">`;
  return layout({ subject: quiet ? 'Betik · Bu haftanın kısa özeti' : `Betik · Haftalık okuma karnen: ${number(data.minutes)} dakika`, preview: intro, category: 'HAFTALIK KARNE', title: quiet ? 'Bu hafta okuma yok, hareket var.' : 'Bu hafta böyle okudun.', baseUrl,
    reason: 'Bu e-posta, hesabında haftalık karne açık olduğu için gönderildi.',
    body: paragraph(intro) + image + sections.map(([name, , html]) => (name ? heading(name) : '') + html).join('') + button('Karnemi aç', url)
      + `<p style="margin:24px 0 0;font:13px/1.8 Arial,Helvetica,sans-serif;color:#6b6b6b;">Karnen artık e-postana gelmesin istersen <a href="${escapeHtml(leave)}" style="color:#6b6b6b;">e-postayı kapat</a>. Ayarlar › Bildirimler bölümünden de kapatabilirsin.</p>`,
    text: `${intro}\n\n${sections.map(([name, rows]) => `${name ? `${name}\n` : ''}${rows.join('\n')}`).join('\n\n')}\n\nKarnemi aç:\n${url}\n\nE-postayı kapat:\n${leave}` });
}
