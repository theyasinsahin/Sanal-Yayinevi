import { act, fireEvent, screen } from '@testing-library/react';

// Sample data shared by the tests of the publisher screens.
export const settle = async () => { await act(async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); }); };
export const press = async name => { fireEvent.click(screen.getByRole('button', { name })); await settle(); };
export const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
export const choices = { pagesMin: 16, pagesMax: 2000, sizes: [{ code: 'CM_13_5X21', label: '13,5 × 21 cm' }, { code: 'CM_16X24', label: '16 × 24 cm' }], papers: [{ code: 'HAMUR_1', label: '1. hamur' }, { code: 'ENZO', label: 'Enzo' }],
  covers: [{ code: 'KARTON', label: 'Karton kapak' }], innerColors: [{ code: 'BLACK', label: 'Siyah beyaz' }] };
export const template = { id: 't1', type: 'TRADITIONAL', typeLabel: 'Yayınevi masrafı üstlenir', title: 'Klasik', summary: 'Masraf bizden.', royaltyPercent: 10, authorCostPercent: 0 };
export const partner = { id: 'p1', name: 'Çınar Yayınları', shortName: 'Çınar', logoUrl: '', intro: 'Roman basar.', interestThreshold: 200, responseDays: 14, genres: [{ id: 'g1', name: 'Roman' }], dealTemplates: [template],
  thresholdReached: true, openRequestId: null, pricesValidUntil: '2027-06-01T20:59:59Z', pricesExpired: false,
  options: [{ size: 'CM_13_5X21', pagesMin: 100, pagesMax: 300, paper: 'HAMUR_1', cover: 'KARTON', innerColor: 'BLACK', quantities: [500, 1000] }, { size: 'CM_13_5X21', pagesMin: 100, pagesMax: 300, paper: 'ENZO', cover: 'KARTON', innerColor: 'BLACK', quantities: [1000] }] };
export const publishing = { interestCount: 240, wordCount: 60000, blockers: [], sampleLimit: 3, suggestedPages: [{ size: 'CM_13_5X21', pages: 224 }, { size: 'CM_16X24', pages: 164 }], chapters: ['Bir', 'İki', 'Üç', 'Dört'].map((title, index) => ({ id: `c${index + 1}`, title })),
  consent: { version: 'taslak-1', title: 'Dosya aktarımı', body: 'Taslak metin.' }, publishers: [partner] };
export const estimate = { priceTableVersion: 3, priceTableDate: '2026-12-01T10:00:00Z', validUntil: '2027-06-01T20:59:59Z', unitMinor: 9050, totalMinor: 9050000,
  deals: [{ template, authorCostMinor: 0 }, { template: { ...template, id: 't2', type: 'CO_PUBLISHING', typeLabel: 'Ortak yayın', title: 'Ortaklık', authorCostPercent: 40 }, authorCostMinor: 3620000 }] };
export const terms = { royaltyPercent: 12.5, advance: true, printRun: 1500, rightsYears: 3, ebookRights: false, notes: '' };
export const offer = { id: 'o1', status: 'VIEWED', open: true, dealType: 'TRADITIONAL', validUntil: '2027-01-20T10:00:00Z', createdAt: '2026-12-20T10:00:00Z', bookId: 'b1', bookTitle: 'Fener', publisher: partner, terms, contact: null, deal: null, statusHistory: [] };
export const refusal = (code, extensions = {}, message = 'Olmaz.') => Object.assign(new Error(message), { graphQLErrors: [{ message, extensions: { code, ...extensions } }] });
