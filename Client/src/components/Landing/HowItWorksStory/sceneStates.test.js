import {
  BOXES, MOTION_SHARE, SIDE_SHIFT, TYPE, TYPED_LINES, VIEW, holdPoint, motionEnd, sceneAt, stateAt, typingAt, wrapTyped,
} from './sceneStates';
import { STEP_POINTS, stepAt } from './storyFrames';

const visible = part => part && part.o > 0.02;

// Bir parçanın sahnedeki kutusu; iç içe parçalar (mühürler) üst parçanın kaymasını da alır.
function boxOf(name, part, parent = {}) {
  const [x1, y1, x2, y2] = BOXES[name];
  const s = part.s ?? 1;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const dx = (part.x ?? 0) + (parent.x ?? 0);
  const dy = (part.y ?? 0) + (parent.y ?? 0);
  return [cx + (x1 - cx) * s + dx, cy + (y1 - cy) * s + dy, cx + (x2 - cx) * s + dx, cy + (y2 - cy) * s + dy];
}
const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

function visibleBoxes(progress) {
  const state = sceneAt(progress);
  const boxes = {};
  ['typewriter', 'stack', 'shelf', 'spine'].forEach(name => { if (visible(state[name])) boxes[name] = boxOf(name, state[name]); });
  if (visible(state.book)) {
    boxes.book = boxOf('book', state.book);
    boxes.bookTitle = boxOf('bookTitle', state.book);
    if (visible(state.publishStamp)) boxes.publishStamp = boxOf('publishStamp', state.publishStamp, state.book);
  }
  state.readers.forEach((reader, index) => { if (visible(reader)) boxes[`readers${index}`] = boxOf(`readers${index}`, reader); });
  if (visible(state.receipt)) {
    boxes.receipt = boxOf('receipt', state.receipt);
    if (visible(state.successStamp)) boxes.successStamp = boxOf('successStamp', state.successStamp, state.receipt);
  }
  return boxes;
}

test('the typed sentence fits the sheet, line by line, at a readable size', () => {
  expect(TYPED_LINES.join(' ')).toBe('Bir sabah, henüz kimse uyanmamışken, yeni bir hikâye başladı.');
  TYPED_LINES.forEach(line => expect(line.length).toBeLessThanOrEqual(TYPE.maxChars));
  expect(TYPE.textX + TYPE.maxChars * TYPE.charWidth).toBeLessThanOrEqual(TYPE.sheet.x + TYPE.sheet.width);
  expect(TYPE.fontSize).toBeGreaterThanOrEqual(18);
  expect(wrapTyped('bir iki üç', 7)).toEqual(['bir iki', 'üç']);
});

test('typing reveals every letter and keeps the strike point fixed', () => {
  expect(typingAt(0).reveal.every(width => width === 0)).toBe(true);
  const done = typingAt(1);
  expect(done.reveal).toEqual(TYPED_LINES.map(line => line.length * TYPE.charWidth));
  // Vuruş noktası sabit: şaryo kayması + yazılan genişlik her an aynı.
  [0.1, 0.3, 0.55, 0.8].forEach(u => {
    const state = typingAt(u);
    const typing = state.reveal[state.line];
    expect(TYPE.textX + state.carriageX + typing).toBeCloseTo(TYPE.strikeX, 0);
  });
});

test('each step rests on a hold where nothing moves, so its text is read on a still picture', () => {
  [0, 1, 2, 3].forEach(step => {
    const start = motionEnd(step) + 0.001;
    const end = STEP_POINTS[step + 1] - 0.001;
    expect(sceneAt(start)).toEqual(sceneAt(end));
    expect(stepAt(holdPoint(step))).toBe(step);
  });
  expect(MOTION_SHARE).toBeLessThan(1);
});

test('every step has its own finished picture', () => {
  const [write, publish, support, print] = [0, 1, 2, 3].map(stateAt);
  expect(write.typewriter.o).toBe(1);
  expect(write.book.o).toBe(0);
  expect(publish.book.o).toBe(1);
  expect(publish.publishStamp.o).toBe(1);
  expect(publish.readers.every(reader => reader.o === 1)).toBe(true);
  expect(publish.typewriter.o).toBe(0);
  expect(support.receipt.o).toBe(1);
  expect(support.percent).toBe(100);
  expect(support.successStamp.o).toBe(1);
  expect(support.readers.every(reader => reader.o === 0)).toBe(true);
  expect(print.shelf.o).toBe(1);
  expect(print.spine.o).toBe(1);
  expect(print.book.o).toBe(0);
  expect(print.receipt.o).toBe(0);
});

test('the support meter only climbs during the support step', () => {
  expect(stateAt(1).percent).toBe(0);
  let last = 0;
  for (let p = STEP_POINTS[2]; p <= STEP_POINTS[3]; p += 0.01) {
    const { percent } = sceneAt(p);
    expect(percent).toBeGreaterThanOrEqual(last);
    last = percent;
  }
  expect(last).toBe(100);
});

test('nothing overlaps and nothing leaves the frame, anywhere along the scroll', () => {
  const frame = [0, VIEW.top, VIEW.width, VIEW.top + VIEW.height];
  const separate = [
    ['publishStamp', 'bookTitle'], ['book', 'readers0'], ['book', 'readers1'], ['book', 'readers2'],
    ['book', 'receipt'], ['successStamp', 'book'], ['receipt', 'readers0'], ['receipt', 'readers1'], ['receipt', 'readers2'],
  ];
  for (let p = 0; p <= 1.0001; p += 0.005) {
    const boxes = visibleBoxes(p);
    Object.entries(boxes).forEach(([name, box]) => {
      const inside = box[0] >= frame[0] - 0.5 && box[1] >= frame[1] - 0.5 && box[2] <= frame[2] + 0.5 && box[3] <= frame[3] + 0.5;
      if (!inside && name !== 'typewriter') throw new Error(`${name} leaves the frame at ${p.toFixed(3)}`);
    });
    separate.forEach(([a, b]) => {
      if (boxes[a] && boxes[b] && overlaps(boxes[a], boxes[b])) throw new Error(`${a} overlaps ${b} at ${p.toFixed(3)}`);
    });
  }
});

test('the book and its neighbour stay centred together', () => {
  const publish = visibleBoxes(holdPoint(1));
  const support = visibleBoxes(holdPoint(2));
  const centre = (left, right) => (left[0] + right[2]) / 2;
  expect(Math.abs(centre(publish.book, publish.readers0) - VIEW.width / 2)).toBeLessThan(12);
  expect(Math.abs(centre(support.receipt, support.book) - VIEW.width / 2)).toBeLessThan(12);
  expect(SIDE_SHIFT).toBeGreaterThan(0);
});
