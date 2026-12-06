// "Nasıl çalışır" SVG sahnesinin saf durum fonksiyonları. Çizim (StoryScene) ve testler aynı sayıları kullanır.
// Koordinatlar viewBox birimidir (640 × 480). Kaydırma ilerlemesi 0–1; adım sınırları kare dizisiyle ortaktır.
import { STEP_POINTS } from './storyFrames';
import { storySteps } from './steps';

// Görünüm biraz yukarıdan başlar: masa çizgisi alta, altyazıya yakın oturur.
export const VIEW = { top: -20, width: 640, height: 480 };

// Her adımın ilk %70'i hareket, kalanı bekleme: metin okunurken çizim durur.
export const MOTION_SHARE = 0.7;

export const motionEnd = step => STEP_POINTS[step] + (STEP_POINTS[step + 1] - STEP_POINTS[step]) * MOTION_SHARE;
export const holdPoint = step => (motionEnd(step) + STEP_POINTS[step + 1]) / 2;

const clamp01 = value => Math.min(1, Math.max(0, value));
const inOut = t => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
const lerp = (from, to, t) => from + (to - from) * t;
const local = (progress, step) => clamp01((progress - STEP_POINTS[step]) / (motionEnd(step) - STEP_POINTS[step]));
const phase = (u, from, to) => inOut(clamp01((u - from) / (to - from)));

// --- Daktilo ---------------------------------------------------------------
export const TYPE = {
  fontSize: 18,
  charWidth: 10.8, // Courier Prime: 0.6em
  lineHeight: 22,
  maxChars: 15,
  sheet: { x: 220, width: 200, height: 220, top: 174 },
  textX: 238,
  firstBaseline: 40, // sayfa içinde
  strikeX: 330, // harfin vurulduğu sabit nokta
};

export function wrapTyped(text, max = TYPE.maxChars) {
  return text.split(' ').reduce((lines, word) => {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
    return lines;
  }, []);
}

export const TYPED_LINES = wrapTyped(storySteps[0].line);

// Şaryo her satırda sola kayar; harf hep aynı noktaya vurulur.
const CARRIAGE_START = TYPE.strikeX - TYPE.textX;
const RETURN_WEIGHT = 4;

export const KEY_ROWS = [10, 9, 8];
export const KEY_COUNT = KEY_ROWS.reduce((sum, count) => sum + count, 0);

export function typingAt(u) {
  const span = clamp01((u - 0.04) / 0.92);
  const weights = TYPED_LINES.map((line, index) => line.length + (index < TYPED_LINES.length - 1 ? RETURN_WEIGHT : 0));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let clock = span * total;
  let line = 0;
  while (line < TYPED_LINES.length - 1 && clock >= weights[line]) { clock -= weights[line]; line += 1; }
  const length = TYPED_LINES[line].length;
  const typed = Math.min(length, Math.floor(clock + 1e-9));
  const returning = clock > length ? phase((clock - length) / RETURN_WEIGHT, 0, 1) : 0;
  const width = typed * TYPE.charWidth;
  const advanced = line + returning;
  return {
    line,
    reveal: TYPED_LINES.map((text, index) => {
      if (index < line) return text.length * TYPE.charWidth;
      return index === line ? width : 0;
    }),
    carriageX: CARRIAGE_START - lerp(width, 0, returning),
    sheetY: -TYPE.lineHeight * advanced,
    caret: { line: returning > 0.5 ? line + 1 : line, x: returning > 0.5 ? 0 : width },
    // Yazarken bir tuş iner; hangisi olduğu harften türetilir (rastgele değil, her seferinde aynı).
    key: span > 0 && span < 1 && returning === 0 && clock % 1 < 0.6 ? (line * 7 + typed * 5) % KEY_COUNT : -1,
  };
}

// --- Kitap, fişler, raf -----------------------------------------------------
export const BOOK = { x: 230, y: 96, width: 180, height: 260, cx: 320, cy: 226 };
export const SLOT = { x: 300, y: 154, width: 34, height: 206 };
// Kitap ile yanındaki fiş birlikte ortalansın diye kitabın yana kayma miktarı.
export const SIDE_SHIFT = 92;
export const BOOK_TO_SLOT = { x: SLOT.x + SLOT.width / 2 - BOOK.cx, y: SLOT.y + SLOT.height / 2 - BOOK.cy };

// Testlerin çakışma denetimi için her parçanın dönüşümsüz kutusu: [x1, y1, x2, y2].
export const BOXES = {
  typewriter: [136, 86, 566, 414], // şaryo en sağdayken dahil
  stack: [236, 100, 412, 360],
  book: [230, 96, 416, 382],
  bookTitle: [258, 116, 404, 256],
  publishStamp: [298, 278, 402, 322], // kitabın içinde
  readers0: [444, 120, 594, 172],
  readers1: [444, 190, 594, 242],
  readers2: [444, 260, 594, 312],
  receipt: [40, 140, 204, 370],
  successStamp: [52, 292, 192, 352], // makbuzun içinde
  shelf: [112, 120, 528, 414],
  spine: [SLOT.x, SLOT.y, SLOT.x + SLOT.width, 392],
};

const hidden = { o: 0 };

export function sceneAt(progress) {
  const p = clamp01(progress);
  const [u0, u1, u2, u3] = [0, 1, 2, 3].map(step => local(p, step));
  const typing = typingAt(u0);

  const typewriterOut = phase(u1, 0.02, 0.3);
  const sheetLift = phase(u1, 0, 0.24);
  const stackIn = phase(u1, 0.24, 0.42);
  const bind = phase(u1, 0.42, 0.58);
  // Kitap ortada ciltlenir, sonra okur fişlerine yer açmak için sola kayar.
  const slideLeft = phase(u1, 0.58, 0.74);
  const stampIn = phase(u1, 0.74, 0.86);
  const readersIn = [0, 1, 2].map(index => phase(u1, 0.78 + index * 0.06, 0.9 + index * 0.03));

  // Önce okur fişleri çekilir, sonra kitap sağa geçer ve makbuz solda yer alır: kompozisyon hep ortada kalır.
  const readersOut = phase(u2, 0, 0.16);
  const slideRight = phase(u2, 0.16, 0.42);
  const receiptIn = phase(u2, 0.4, 0.56);
  const meter = clamp01((u2 - 0.56) / 0.3);
  const successIn = phase(u2, 0.88, 0.97);

  const receiptOut = phase(u3, 0, 0.18);
  const toShelf = phase(u3, 0.12, 0.5);
  const bookOut = phase(u3, 0.34, 0.52);
  const shelfIn = phase(u3, 0.2, 0.44);
  const spineIn = phase(u3, 0.42, 0.78);

  const bookShown = bind * (1 - bookOut);
  const bookX = lerp(lerp(lerp(0, -SIDE_SHIFT, slideLeft), SIDE_SHIFT, slideRight), BOOK_TO_SLOT.x, toShelf);
  return {
    typewriter: typewriterOut >= 1 ? hidden : { o: 1 - typewriterOut, x: -230 * typewriterOut },
    carriage: { x: typing.carriageX },
    sheet: sheetLift >= 1 ? hidden : { o: 1 - sheetLift, y: typing.sheetY - 80 * sheetLift },
    reveal: typing.reveal,
    caret: typing.caret,
    caretOn: u0 > 0 && u1 === 0,
    key: typing.key,
    stack: stackIn <= 0 || bind >= 1 ? hidden : { o: stackIn * (1 - bind), y: -28 * (1 - stackIn) },
    book: bookShown <= 0 ? hidden : { o: bookShown, x: bookX, y: BOOK_TO_SLOT.y * toShelf, s: lerp(1, 0.42, toShelf) },
    // Mühür kitabın içinde çizilir; kitapla birlikte hareket eder.
    publishStamp: stampIn <= 0 ? hidden : { o: stampIn, s: lerp(1.3, 1, stampIn) },
    readers: readersIn.map(value => (value <= 0 || readersOut >= 1 ? hidden : { o: value * (1 - readersOut), x: -SIDE_SHIFT + 24 * (1 - value) })),
    receipt: receiptIn <= 0 || receiptOut >= 1 ? hidden : { o: receiptIn * (1 - receiptOut), x: SIDE_SHIFT - 24 * (1 - receiptIn) },
    meter,
    percent: Math.round(meter * 100),
    successStamp: successIn <= 0 ? hidden : { o: successIn, s: lerp(1.3, 1, successIn) },
    shelf: shelfIn <= 0 ? hidden : { o: shelfIn, y: 16 * (1 - shelfIn) },
    spine: spineIn <= 0 ? hidden : { o: spineIn, y: -56 * (1 - spineIn) },
  };
}

export const stateAt = step => sceneAt(holdPoint(step));
