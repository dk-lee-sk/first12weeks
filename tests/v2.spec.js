// v0.2 additions: region wording, crib set-up, quick check, parent check-ins.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

test('no unresolved {tokens} in UK or US wording', async ({ page }) => {
  await page.goto(URL);
  const bad = await page.evaluate(() => {
    const { CARDS, SCENARIOS, QUIZ, CHECKINS, COT_ITEMS } = window.F12_CONTENT;
    const out = [];
    for (const r of ['uk', 'us']) {
      window.__F12.S.region = r;
      const all = JSON.stringify([CARDS, SCENARIOS, QUIZ, CHECKINS, COT_ITEMS]);
      const t = window.__F12.tx(all);
      if (/\{\w+\}/.test(t)) out.push(r);
      if (r === 'us' && /\bnappies\b/i.test(t)) out.push('us-nappies');
    }
    return out;
  });
  expect(bad).toEqual([]);
});

test('week 1 offers a crib set-up that teaches safe sleep without scoring', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('button', { name: 'Start week 1' }).click();
  await page.getByRole('button', { name: /set up the crib/ }).click();
  await page.locator('#sheet input[data-id="pillow"]').uncheck();
  await page.getByRole('button', { name: 'Check my crib' }).click();
  await expect(page.locator('#sheet')).toContainText('Almost there');
  await expect(page.locator('#sheet')).toContainText('bumper');
  await page.getByRole('button', { name: /Start the day/ }).click();
  expect(await page.evaluate(() => window.__F12.S.cards.includes('safesleep'))).toBe(true);
});

test('quick check and check-in are kind, optional and unscored', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('button', { name: 'Start week 1' }).click();
  await page.getByRole('button', { name: /Start the day/ }).click();
  await page.evaluate(() => { const S = window.__F12.S; S.cards.push('safesleep', 'feeds', 'nevershake'); S.week = 2; S.min = 1440; S.dayOver = true; window.__F12.endDay(); });
  await page.getByRole('button', { name: /Quick check/ }).click();
  await expect(page.locator('#sheet')).toContainText('Quick check · 1 of 3');
  await page.locator('#sheet .btns .btn').first().click();
  await expect(page.locator('#sheet')).toContainText(/Right|Not quite/);
  await page.evaluate(() => { window.__F12.S.inSummary = false; window.__F12.endDay(); });
  await page.getByRole('button', { name: /On to week 3/ }).click();
  await expect(page.locator('#sheet')).toContainText('Week 2 check-in');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.locator('#sheet')).toContainText('Week 3 of 12');
});

test('US wording swaps nappy for diaper', async ({ page }) => {
  await page.goto(URL);
  await page.evaluate(() => { window.__F12.S.region = 'us'; });
  expect(await page.evaluate(() => window.__F12.tx('Wet nappies and a {emerg} call'))).toBe('Wet diapers and a 911 call');
});
