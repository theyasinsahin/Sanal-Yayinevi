import { API_URL } from '../config/api';
import { formatCount } from './formatCount';
import { isShareScene, paintShareCard } from './shareCardPaint';

export { SHARE_FORMATS, shareCardFor } from './shareCardPaint';

const abortError = () => Object.assign(new Error('Paylaşım görseli iptal edildi.'), { name: 'AbortError' });
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous'; image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Görsel yüklenemedi.'));
    image.src = url;
  });
}
const sceneUrl = name => `${process.env.PUBLIC_URL || ''}/social-share/sahneler/${name}`;
const pictureUrl = value => new URL(value, value.startsWith('/share/') ? API_URL : window.location.origin).href;

export async function renderShareCard(card, format, signal) {
  if (!isShareScene(card.scene)) throw new Error('Bu paylaşım için görsel tasarımı yok.');
  const canvas = document.createElement('canvas');
  canvas.width = format.width; canvas.height = format.height;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) throw new Error('Tarayıcı görsel hazırlamayı desteklemiyor.');
  const texts = Object.values(card).filter(value => typeof value === 'string').join(' ');
  const [scene, picture, pencil] = await Promise.all([
    loadImage(sceneUrl(`${card.scene}-${format.id}.jpg`)),
    // A cover that cannot be read must not cost the reader the whole image.
    card.imageUrl ? loadImage(pictureUrl(card.imageUrl)).catch(() => null) : null,
    card.scene === 'alinti' ? loadImage(sceneUrl('kalem-cizgisi.png')) : null,
    ...['400', '700'].map(weight => document.fonts?.load(`${weight} 40px "Courier Prime"`, `${texts}…@ABCÇĞİÖŞÜabcçğıöşü`)),
    card.scene === 'bolum' ? document.fonts?.load('400 40px Literata', `${texts}…`) : null,
  ]);
  if (signal?.aborted) throw abortError();
  const stats = card.stats?.map(({ value, label }) => ({ value: formatCount(value), label }));
  paintShareCard(ctx, { ...card, stats }, format, { scene, picture, pencil }, window.Path2D);
  const blob = await new Promise(resolve => { canvas.toBlob(resolve, 'image/jpeg', 0.92); });
  if (signal?.aborted) throw abortError();
  if (!blob) throw new Error('Görsel hazırlanamadı.');
  return blob;
}
