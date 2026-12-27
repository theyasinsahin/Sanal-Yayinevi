import mongoose from 'mongoose';
import { connect, clearDatabase, closeDatabase } from './db.js';
import Notification from '../src/models/notification.js';
import { getNotifications } from '../src/services/scoreService.js';

beforeAll(connect);
afterAll(closeDatabase);
afterEach(clearDatabase);

test('notices of the removed print funding system stay readable and unchanged', async () => {
  const [userId, otherId, bookId, campaignId] = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId());
  await Notification.create([
    { userId, type: 'PRINT_UPDATE', title: 'Basım', message: 'Karar', meta: { campaignId } },
    { userId, type: 'FUNDING_RECEIVED', title: 'Destek', message: 'Geldi', meta: { bookId } },
    { userId, type: 'AUTHOR_CAMPAIGN', title: 'Kampanya', message: 'Açıldı', meta: { bookId, campaignId } },
    { userId, type: 'POINTS_EARNED', title: 'Puan', message: '+5', meta: { bookId } },
    { userId: otherId, type: 'PRINT_UPDATE', title: 'Diğer hesap', message: 'Karar' },
  ]);
  const result = await getNotifications(userId);
  expect(result.map(item => item.type).sort()).toEqual(['AUTHOR_CAMPAIGN', 'FUNDING_RECEIVED', 'POINTS_EARNED', 'PRINT_UPDATE']);
  expect(result.find(item => item.type === 'PRINT_UPDATE').meta).toEqual({ campaignId });
  expect(result.find(item => item.type === 'FUNDING_RECEIVED').meta).toEqual({ bookId });
});
