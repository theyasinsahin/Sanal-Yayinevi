import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import ChapterSchedule, { localInput, scheduleTime } from './index';
import { SCHEDULE_CHAPTER } from '../../graphql/mutations/chapter';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn(), useMutation: jest.fn() }));

let schedule, cancel, onDone, beforeChange;
const future = new Date(Date.now() + 5 * 86400000);
future.setSeconds(0, 0);
beforeEach(() => {
  [schedule, cancel, onDone, beforeChange] = [jest.fn().mockResolvedValue({}), jest.fn().mockResolvedValue({}), jest.fn(), jest.fn().mockResolvedValue()];
  useQuery.mockReturnValue({ data: undefined });
  useMutation.mockImplementation(document => [document === SCHEDULE_CHAPTER ? schedule : cancel]);
});
const show = (values = {}) => render(<MemoryRouter><ChapterSchedule chapter={{ id: 'c1', isHidden: true, ...values }} bookId="b1" onDone={onDone} beforeChange={beforeChange} /></MemoryRouter>);
const settle = async () => { await act(async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); }); };
const press = async name => { fireEvent.click(screen.getByRole('button', { name })); await settle(); };

test('a hidden chapter gets a time on the clock of the author, after its text is stored', async () => {
  show();
  await press('Yayın zamanı seç');
  fireEvent.change(screen.getByLabelText('Tarih ve saat'), { target: { value: localInput(future) } });
  await press('Kaydet');
  expect(beforeChange).toHaveBeenCalledTimes(1);
  expect(schedule).toHaveBeenCalledWith({ variables: { chapterId: 'c1', publishAt: future.toISOString() } });
  expect(onDone).toHaveBeenCalledWith('Yayın zamanı kaydedildi.');
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

test('a time in the past and a refusal keep the window open', async () => {
  show();
  await press('Yayın zamanı seç');
  fireEvent.change(screen.getByLabelText('Tarih ve saat'), { target: { value: '2020-01-01T10:00' } });
  await press('Kaydet');
  expect(screen.getByRole('alert')).toHaveTextContent('İleri bir tarih');
  expect(schedule).not.toHaveBeenCalled();
  schedule.mockRejectedValue(new Error('Yayın zamanı en fazla bir yıl sonrası olabilir.'));
  fireEvent.change(screen.getByLabelText('Tarih ve saat'), { target: { value: localInput(future) } });
  await press('Kaydet');
  expect(screen.getByRole('alert')).toHaveTextContent('en fazla bir yıl');
});

test('a planned chapter shows its time and can be taken off the plan', async () => {
  show({ scheduleState: 'SCHEDULED', publishAt: future.toISOString() });
  expect(screen.getByText(scheduleTime(future))).toBeInTheDocument();
  await press('Planı kaldır');
  expect(cancel).toHaveBeenCalledWith({ variables: { chapterId: 'c1' } });
});

test('a chapter that could not be published says so', () => {
  show({ scheduleState: 'BLOCKED', publishAt: new Date().toISOString() });
  expect(screen.getByRole('alert')).toHaveTextContent('yayınlanamadı');
  expect(screen.getByRole('button', { name: 'Yayın zamanı seç' })).toBeInTheDocument();
});

test('without the package a plan can still be dropped, not made or moved', () => {
  useQuery.mockReturnValue({ data: { me: { id: 'u1', entitlements: [] } } });
  const { unmount } = show({ scheduleState: 'SCHEDULED', publishAt: future.toISOString() });
  expect(screen.getByRole('button', { name: 'Planı kaldır' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Zamanı değiştir' })).not.toBeInTheDocument();
  unmount(); show();
  expect(screen.getByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Yazar');
  expect(screen.queryByRole('button', { name: 'Yayın zamanı seç' })).not.toBeInTheDocument();
});
