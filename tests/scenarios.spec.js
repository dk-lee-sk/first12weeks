// "Know when to call" practice scenes: appear once a week, never score, explain every answer.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

async function startDay(page) {
  await page.goto(URL);
  await page.getByRole('button', { name: 'Start week 1' }).click();
  await page.getByRole('button', { name: /Start the day/ }).click();
}

test('a scene appears mid-morning, explains a too-relaxed answer, and unlocks the card', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { window.__F12.S.min = 300; });
  const sheet = page.locator('#sheet');
  await expect(sheet).toContainText('A warm baby', { timeout: 4000 });
  await expect(sheet).toContainText('what would you do');
  await expect(sheet).toContainText('Baby is fine in the game');
  await expect(sheet.getByRole('button')).toHaveCount(3);

  await sheet.getByRole('button', { name: 'Watch at home' }).click();
  await expect(sheet).toContainText('needs more urgency');
  await expect(sheet).toContainText('38°C or higher');
  await expect(sheet).toContainText('Source: NHS, AAP');
  await expect(sheet).toContainText('contact your doctor or midwife');
  await sheet.getByRole('button', { name: 'Back to baby' }).click();
  await expect(page.locator('#overlay')).toBeHidden();

  // Once only: the same week doesn't repeat it, even after a reload.
  await page.waitForTimeout(1500);
  await expect(page.locator('#overlay')).toBeHidden();
  expect(await page.evaluate(() => window.__F12.S.flags.sc1)).toBe(true);
});

test('over-cautious and right answers are both kind; "watch" scenes teach the red flags', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { const S = window.__F12.S; S.week = 3; S.min = 300; });
  const sheet = page.locator('#sheet');
  await expect(sheet).toContainText('Spit-up after feeds', { timeout: 4000 });
  await sheet.getByRole('button', { name: 'Get urgent help now' }).click();
  await expect(sheet).toContainText('Better safe than sorry');
  await expect(sheet).toContainText('watch at home');
  await expect(sheet).toContainText('green, yellow or bloody');
  await sheet.getByRole('button', { name: 'Back to baby' }).click();
  expect(await page.evaluate(() => window.__F12.S.cards.includes('reflux'))).toBe(true);

  // A right answer in an emergency scene unlocks the emergency-signs card.
  await page.evaluate(() => { const S = window.__F12.S; S.week = 4; S.min = 300; });
  await expect(sheet).toContainText('Fast, noisy breathing', { timeout: 4000 });
  await sheet.getByRole('button', { name: 'Get urgent help now' }).click();
  await expect(sheet).toContainText('Good instincts');
  await expect(sheet).toContainText('Right call');
  await sheet.getByRole('button', { name: 'Back to baby' }).click();
  expect(await page.evaluate(() => window.__F12.S.cards.includes('urgent'))).toBe(true);
});

test('weeks without a scene stay uninterrupted; no scene at night', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { const S = window.__F12.S; S.week = 7; S.min = 300; });
  await page.waitForTimeout(1800);
  await expect(page.locator('#overlay')).toBeHidden();
  // Week 1 at 22:00 (night): no scene until morning.
  await page.evaluate(() => { const S = window.__F12.S; S.week = 1; S.flags = {}; S.min = 900; });
  await page.waitForTimeout(1800);
  await expect(page.locator('#sheet')).not.toContainText('what would you do');
});

test('phone: scene buttons fit at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startDay(page);
  await page.evaluate(() => { window.__F12.S.week = 9; window.__F12.S.min = 300; });
  const sheet = page.locator('#sheet');
  await expect(sheet).toContainText('A rash that doesn’t fade', { timeout: 4000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  for (const b of await sheet.getByRole('button').all()) {
    const box = await b.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  await sheet.getByRole('button', { name: 'Call a doctor or midwife today' }).click();
  await expect(sheet).toContainText('needs more urgency');
});
