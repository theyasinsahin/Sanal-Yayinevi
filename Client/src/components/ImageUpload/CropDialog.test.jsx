import React from 'react';
import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CropDialog from './CropDialog';
import ImageUpload from './index';

jest.mock('@mui/icons-material', () => ({ AddPhotoAlternate: () => null }));
const file = new File(['image'], 'cover.jpg', { type: 'image/jpeg' });
beforeEach(() => { URL.createObjectURL = jest.fn().mockReturnValue('blob:image'); URL.revokeObjectURL = jest.fn(); });

const loaded = (width = 1200, height = 1800) => {
  const image = screen.getByTestId('crop-image');
  Object.defineProperty(image, 'naturalWidth', { value: width, configurable: true });
  Object.defineProperty(image, 'naturalHeight', { value: height, configurable: true });
  fireEvent.load(image);
};

test('confirming returns the centred region at zoom 1', () => {
  const confirm = jest.fn();
  render(<CropDialog file={file} aspectRatio={2 / 3} onConfirm={confirm} onCancel={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Kırp ve yükle' })).toBeDisabled();
  loaded();
  fireEvent.click(screen.getByRole('button', { name: 'Kırp ve yükle' }));
  expect(confirm).toHaveBeenCalledWith({ x: 0, y: 0, width: 1200, height: 1800 });
});

test('zooming and arrow keys move the chosen region', () => {
  const confirm = jest.fn();
  render(<CropDialog file={file} aspectRatio={2 / 3} onConfirm={confirm} onCancel={jest.fn()} />);
  loaded();
  fireEvent.change(screen.getByLabelText('Yakınlaştır'), { target: { value: '2' } });
  fireEvent.keyDown(screen.getByRole('group', { name: 'Kırpma alanı' }), { key: 'ArrowRight' });
  fireEvent.click(screen.getByRole('button', { name: 'Kırp ve yükle' }));
  const region = confirm.mock.calls[0][0];
  expect(region.width).toBe(600);
  expect(region.height).toBe(900);
  expect(region.x).toBeCloseTo(300 + 600 * 0.05);
  expect(region.y).toBe(450);
});

test('dragging the picture moves the region the opposite way', () => {
  const confirm = jest.fn();
  render(<CropDialog file={file} aspectRatio={2 / 3} onConfirm={confirm} onCancel={jest.fn()} />);
  loaded();
  fireEvent.change(screen.getByLabelText('Yakınlaştır'), { target: { value: '2' } });
  const frame = screen.getByRole('group', { name: 'Kırpma alanı' });
  frame.getBoundingClientRect = () => ({ width: 300, height: 450, left: 0, top: 0 });
  // jsdom has no PointerEvent, so the coordinates are attached by hand.
  const pointer = (type, clientX, clientY) => { const event = createEvent[type](frame, { pointerId: 1 }); Object.assign(event, { clientX, clientY }); fireEvent(frame, event); };
  pointer('pointerDown', 100, 100);
  pointer('pointerMove', 70, 80);
  fireEvent.pointerUp(frame, { pointerId: 1 });
  fireEvent.click(screen.getByRole('button', { name: 'Kırp ve yükle' }));
  const region = confirm.mock.calls[0][0];
  // 30 px left on a 300 px frame showing 600 image pixels = 60 image pixels to the right.
  expect(region.x).toBeCloseTo(360);
  expect(region.y).toBeCloseTo(490);
});

test('Escape and the cancel button close it without a region', () => {
  const cancel = jest.fn(), confirm = jest.fn();
  render(<CropDialog file={file} aspectRatio={2 / 3} onConfirm={confirm} onCancel={cancel} />);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(confirm).not.toHaveBeenCalled();
});

describe('inside the uploader', () => {
  const NativeImage = global.Image;
  let draw;
  beforeEach(() => {
    global.Image = class { constructor() { this.naturalWidth = 1200; this.naturalHeight = 1800; } set src(value) { Promise.resolve().then(() => this.onload()); } };
    draw = jest.fn();
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: draw });
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['jpg'], { type: 'image/jpeg' })));
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ secure_url: 'https://res.cloudinary.com/c/image/upload/new.jpg' }) });
  });
  afterEach(() => { global.Image = NativeImage; jest.restoreAllMocks(); });

  test('with chooseCrop nothing uploads until a region is confirmed, then the chosen part is drawn', async () => {
    const success = jest.fn();
    render(<ImageUpload label="Kapak yükle" chooseCrop onUploadSuccess={success} />);
    fireEvent.change(screen.getByLabelText('Kapak yükle'), { target: { files: [file] } });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    loaded();
    fireEvent.change(screen.getByLabelText('Yakınlaştır'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kırp ve yükle' }));
    await waitFor(() => expect(success).toHaveBeenCalledWith('https://res.cloudinary.com/c/image/upload/new.jpg'));
    expect(draw.mock.calls[0].slice(1, 5)).toEqual([300, 450, 600, 900]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('cancelling the crop uploads nothing', () => {
    const success = jest.fn();
    render(<ImageUpload label="Kapak yükle" chooseCrop onUploadSuccess={success} />);
    fireEvent.change(screen.getByLabelText('Kapak yükle'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
  });
});

test('picking another file resets the crop position, zoom and size', () => {
  const confirm = jest.fn();
  const { rerender } = render(<CropDialog file={file} aspectRatio={2 / 3} onConfirm={confirm} onCancel={jest.fn()} />);
  loaded();
  fireEvent.change(screen.getByLabelText('Yakınlaştır'), { target: { value: '2' } });
  fireEvent.keyDown(screen.getByRole('group', { name: 'Kırpma alanı' }), { key: 'ArrowRight' });
  rerender(<CropDialog file={new File(['other'], 'other.jpg', { type: 'image/jpeg' })} aspectRatio={2 / 3} onConfirm={confirm} onCancel={jest.fn()} />);
  expect(screen.getByLabelText('Yakınlaştır')).toHaveValue('1');
  expect(screen.getByRole('button', { name: 'Kırp ve yükle' })).toBeDisabled();
  loaded(1000, 1500);
  fireEvent.click(screen.getByRole('button', { name: 'Kırp ve yükle' }));
  expect(confirm).toHaveBeenCalledWith({ x: 0, y: 0, width: 1000, height: 1500 });
});
