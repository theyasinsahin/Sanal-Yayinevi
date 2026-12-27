// An EPUB 3 book. Fonts are left to the reading device, so every character the author used stays in the text.
import { strToU8, zipSync } from 'fflate';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = text => text.replace(/[&<>"]/gu, character => ESCAPES[character]);
const TAGS = [['bold', 'strong'], ['italic', 'em'], ['underline', 'u'], ['strike', 's'], ['sup', 'sup'], ['sub', 'sub']];
const CSS = `body { margin: 0 5%; line-height: 1.5; }
h1 { margin: 3em 0 2em; text-align: center; font-size: 1.5em; }
h2, h3 { margin: 1.5em 0 .5em; }
p { margin: 0; text-align: justify; text-indent: 1.3em; }
p.first, p.item, .center, .right { text-indent: 0; }
.center { text-align: center; } .right { text-align: right; }
p.gap { margin-top: 1.5em; } p.item { margin-left: 1.5em; }
blockquote { margin: 1em 1.5em; } .picture { margin: 1em 0; text-align: center; } .picture img { max-width: 100%; }
.titlepage { text-align: center; } nav ol { list-style: none; padding: 0; }
`;
const page = (title, body, type = '') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="tr" lang="tr">
<head><title>${escape(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body${type && ` epub:type="${type}"`}>
${body}
</body>
</html>
`;
const inline = runs => runs.map(run => (run.break ? '<br/>' : TAGS.reduce((text, [mark, tag]) => (run[mark] ? `<${tag}>${text}</${tag}>` : text), escape(run.text)))).join('');

function chapterBody(chapter, title, addPicture) {
  const parts = [`<h1>${escape(title)}</h1>`];
  let previous = null, gap = false, quote = [];
  const endQuote = () => { if (quote.length) parts.push(`<blockquote>\n${quote.join('\n')}\n</blockquote>`); quote = []; };
  for (const block of chapter.blocks) {
    if (block.type !== 'quote') endQuote();
    if (block.type === 'gap') { gap = true; previous = null; continue; }
    const align = block.align === 'center' || block.align === 'right' ? block.align : '';
    const classes = extra => { const names = [extra, align, gap && 'gap'].filter(Boolean).join(' '); return names ? ` class="${names}"` : ''; };
    if (block.type === 'rule') parts.push(`<p${classes('center')}>* * *</p>`);
    else if (block.type === 'picture') parts.push(`<div class="picture"><img src="${addPicture(block)}" alt=""/></div>`);
    else if (block.type === 'heading') { const tag = block.level === 1 ? 'h2' : 'h3'; parts.push(`<${tag}${classes()}>${inline(block.runs)}</${tag}>`); }
    else if (block.type === 'quote') quote.push(`<p${classes('first')}>${inline(block.runs)}</p>`);
    else if (block.type === 'item') parts.push(`<p${block.level ? ` style="margin-left: ${1.5 * (block.level + 1)}em"` : ''}${classes('item')}>${block.marker} ${inline(block.runs)}</p>`);
    else parts.push(`<p${classes(previous === 'text' ? '' : 'first')}>${inline(block.runs)}</p>`);
    previous = block.type === 'rule' ? null : block.type; gap = false;
  }
  endQuote();
  return parts.join('\n');
}

/** `id` names the book in reading devices: the same text always gets the same one. */
export function renderEpub(document, { id, createdAt = new Date() }) {
  const uuid = `${id.slice(0, 8)}-${id.slice(8, 12)}-5${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`;
  const pictures = [], files = {}, title = escape(document.title), author = escape(document.author);
  const addPicture = ({ data }) => { const name = `picture-${pictures.length + 1}.jpg`; pictures.push([name, data]); return name; };
  const chapters = document.chapters.map((chapter, index) => {
    const name = `chapter-${index + 1}`, heading = chapter.title || 'Adsız bölüm';
    files[`OEBPS/${name}.xhtml`] = page(heading, chapterBody(chapter, heading, addPicture), 'bodymatter');
    return { name, heading };
  });
  files['OEBPS/title.xhtml'] = page(document.title, `<section class="titlepage" epub:type="titlepage"><h1>${title}</h1><p class="center">${author}</p></section>`, 'frontmatter');
  files['OEBPS/nav.xhtml'] = page('İçindekiler', `<nav epub:type="toc"><h1>İçindekiler</h1><ol>\n${chapters.map(({ name, heading }) => `<li><a href="${name}.xhtml">${escape(heading)}</a></li>`).join('\n')}\n</ol></nav>`);
  files['OEBPS/style.css'] = CSS;
  files['OEBPS/package.opf'] = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="tr">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="book-id">urn:uuid:${uuid}</dc:identifier>
<dc:title>${title}</dc:title>
<dc:language>tr</dc:language>
<dc:creator>${author}</dc:creator>
<meta property="dcterms:modified">${createdAt.toISOString().slice(0, 19)}Z</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="style" href="style.css" media-type="text/css"/>
<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>
${chapters.map(({ name }) => `<item id="${name}" href="${name}.xhtml" media-type="application/xhtml+xml"/>`).join('\n')}
${pictures.map(([name], index) => `<item id="picture-${index + 1}" href="${name}" media-type="image/jpeg"/>`).join('\n')}
</manifest>
<spine>
<itemref idref="title"/>
<itemref idref="nav"/>
${chapters.map(({ name }) => `<itemref idref="${name}"/>`).join('\n')}
</spine>
</package>
`;
  const mtime = createdAt;
  return Buffer.from(zipSync({
    // The format wants this entry first and uncompressed.
    mimetype: [strToU8('application/epub+zip'), { level: 0, mtime }],
    'META-INF/container.xml': [strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n'), { mtime }],
    ...Object.fromEntries(Object.entries(files).map(([name, text]) => [name, [strToU8(text), { mtime }]])),
    ...Object.fromEntries(pictures.map(([name, data]) => [`OEBPS/${name}`, [new Uint8Array(data), { level: 0, mtime }]])),
  }));
}
