// media/story/web altındaki kareleri Cloudinary'ye imzalı olarak yükler.
// Kimlik bilgisi yalnızca ortamdan okunur: CLOUDINARY_URL=cloudinary://KEY:SECRET@CLOUD
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const manifest = JSON.parse(await readFile(path.join(root, 'Client/src/components/Landing/HowItWorksStory/storyFrames.json'), 'utf8'));

if (!process.env.CLOUDINARY_URL) throw new Error('CLOUDINARY_URL tanımlı değil.');
const credentials = new URL(process.env.CLOUDINARY_URL);
const cloud = credentials.hostname;
const key = decodeURIComponent(credentials.username);
const secret = decodeURIComponent(credentials.password);

const files = [];
for (const set of ['desktop', 'mobile', 'stills']) {
  const folder = path.join(root, 'media/story/web', set);
  for (const name of (await readdir(folder)).filter(file => file.endsWith('.webp')).sort()) {
    files.push({ file: path.join(folder, name), publicId: `betik/story/${manifest.version}/${set}/${name.slice(0, -5)}` });
  }
}

async function upload({ file, publicId }) {
  const params = { overwrite: 'false', public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
  const signature = createHash('sha1')
    .update(`${Object.keys(params).sort().map(name => `${name}=${params[name]}`).join('&')}${secret}`)
    .digest('hex');
  const form = new FormData();
  Object.entries({ ...params, api_key: key, signature }).forEach(([name, value]) => form.set(name, value));
  form.set('file', new Blob([await readFile(file)], { type: 'image/webp' }), path.basename(file));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: 'POST', body: form });
  if (!response.ok) throw new Error(`${publicId}: ${response.status} ${await response.text()}`);
  return (await response.json()).existing === true;
}

let done = 0;
let skipped = 0;
const queue = [...files];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    if (await upload(queue.shift())) skipped += 1;
    done += 1;
    process.stdout.write(`\r${done}/${files.length}`);
  }
}));
console.log(`\nTamam. ${skipped ? `${skipped} dosya zaten vardı ve değiştirilmedi; yeni sürüm için storyFrames.json "version" değerini artırın. ` : ''}Sonra "published": true yapın.`);
