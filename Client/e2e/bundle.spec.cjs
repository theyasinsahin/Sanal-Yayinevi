const { test, expect } = require('@playwright/test');
const { typed, mockServer } = require('./publishing-fixtures.cjs');

const user = typed('User', { id: 'reader', username: 'okur', fullName: 'Test Okur', email: 'reader@example.test', role: 'USER', profilePicture: '' });
const item = (id, title, extra) => typed('RoadmapItem', { id, title, description: 'Yazarın kendi sesinden bölümler dinle; okurken kaldığın yerden devam et.', status: 'PLANNED', votes: 12, voted: false, ...extra });

for (const canVote of [true, false]) test(`the roadmap ${canVote ? 'takes a vote from a Yerli member' : 'shows the package card to everybody else'}`, async ({ page }, testInfo) => {
  let voted = false;
  await mockServer(page, user, {
    RoadmapPage: () => ({ roadmap: typed('Roadmap', { canVote, items: [item('a', 'Sesli kitap', { voted, votes: voted ? 13 : 12 }), item('b', 'Okuma grupları', { status: 'BUILDING', votes: 40 })] }), earlyAccess: [typed('EarlyAccessFeature', { feature: 'yearInReview', name: 'Yılın özeti', description: 'Okuma yılının özeti ve paylaşılabilir kartları.' })] }),
    VoteRoadmapItem: variables => { voted = variables.voted; return { voteRoadmapItem: item('a', 'Sesli kitap', { voted, votes: voted ? 13 : 12 }) }; },
  });
  await page.goto('/yol-haritasi');
  await expect(page.getByRole('heading', { name: 'Sırada ne olsun?' })).toBeVisible();
  if (canVote) {
    await page.getByRole('button', { name: 'Sesli kitap: oy ver' }).click();
    await expect(page.getByRole('button', { name: 'Sesli kitap: oyumu geri al' })).toBeVisible();
    await expect(page.getByText('13 oy')).toBeVisible();
  } else {
    await expect(page.getByRole('complementary', { name: 'Paket gerekiyor' })).toContainText('Betik Yerlisi');
    await expect(page.getByRole('button', { name: /oy ver/ })).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('roadmap.png'), fullPage: true });
});
