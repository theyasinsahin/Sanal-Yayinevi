import React from 'react';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import CreateBookPage from './index';

jest.mock('../../config/integrations', () => ({ __esModule: true, IMAGE_UPLOAD_ENABLED: true, DOCKER_DEV: false }));
jest.mock('../../components/Layout/MainLayout', () => ({ MainLayout: ({ children }) => <main>{children}</main> }));
jest.mock('../../components/ImageUpload', () => ({ label }) => <label>{label}<input type="file" /></label>);
jest.mock('../../components/Books/Classification/ClassificationFields', () => ({
  __esModule: true,
  default: () => <div>Sınıflandırma</div>,
  emptyClassification: () => ({}),
  classificationError: () => null,
  classificationInput: value => value,
}));

describe('create book manuscript sheet', () => {
  const renderPage = () => render(<MockedProvider mocks={[]}><MemoryRouter><CreateBookPage /></MemoryRouter></MockedProvider>);

  test('draft stamp is a real decorative element ahead of the form fields', () => {
    renderPage();
    const stamp = screen.getByText('Taslak · Yeni elyazması');
    expect(stamp).toHaveAttribute('aria-hidden', 'true');
    expect(stamp.compareDocumentPosition(screen.getByLabelText(/Kitap Başlığı/))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test('paper clip sits outside the clipped cover box and the file input stays inside it', () => {
    renderPage();
    const upload = screen.getByLabelText('Kapak Yükle');
    // eslint-disable-next-line testing-library/no-node-access
    const box = upload.closest('.cover-upload-wrapper');
    // eslint-disable-next-line testing-library/no-node-access
    const sheet = box.parentElement;
    // eslint-disable-next-line testing-library/no-node-access
    const clip = sheet.querySelector(':scope > .cover-clip');
    expect(sheet).toHaveClass('cover-sheet');
    expect(clip).toHaveAttribute('aria-hidden', 'true');
  });
});
