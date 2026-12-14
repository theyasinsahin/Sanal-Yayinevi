import { FundingCampaign } from '../models/printFunding.js';

// A book is frozen while its support campaign runs, refunds, or is being produced. The printed edition is a fixed
// copy of the text, so the digital book must not drift from what supporters are paying for.
// The same condition already keeps such a book from being withdrawn to draft or deleted.
export const fundingLockFilter = bookId => ({ bookId, $or: [{ activeLock: true }, { state: 'REFUNDING' }, { state: 'SUCCEEDED', productionState: { $nin: ['COMPLETED', 'CANCELLED'] } }] });

export const EDIT_LOCK_MESSAGE = 'Destek kampanyası sürerken kitabın bölümleri ve bilgileri değiştirilemez. Kampanya bittiğinde yeniden düzenleyebilirsiniz.';

export async function isBookEditLocked(bookId) {
  if (!bookId) return false;
  return Boolean(await FundingCampaign.exists(fundingLockFilter(bookId)));
}

export async function assertBookEditable(bookId) {
  if (await isBookEditLocked(bookId)) throw new Error(EDIT_LOCK_MESSAGE);
}
