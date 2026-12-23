import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ImageUpload from '../../ImageUpload';
import PrintedCoverField from '.';

jest.mock('../../../config/integrations', () => ({ IMAGE_UPLOAD_ENABLED: true }));
jest.mock('../../ImageUpload', () => jest.fn(() => null));
const upload = () => ImageUpload.mock.calls[ImageUpload.mock.calls.length - 1][0];

test('an uploaded picture and a pasted address both become the cover', () => {
  const change = jest.fn(), busy = jest.fn();
  render(<PrintedCoverField value="" onChange={change} onLoadingChange={busy} />);
  act(() => upload().onLoadingChange(true));
  expect(busy).toHaveBeenCalledWith(true);
  expect(screen.getByRole('textbox')).toBeDisabled();
  act(() => { upload().onLoadingChange(false); upload().onUploadSuccess('https://res.cloudinary.com/x/image/upload/kapak.jpg'); });
  expect(change).toHaveBeenLastCalledWith('https://res.cloudinary.com/x/image/upload/kapak.jpg');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'https://example.test/a.jpg' } });
  expect(change).toHaveBeenLastCalledWith('https://example.test/a.jpg');
  act(() => upload().onError('Görsel yüklenemedi.'));
  expect(screen.getByRole('alert')).toHaveTextContent('Görsel yüklenemedi.');
});
