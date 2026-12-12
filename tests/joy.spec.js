// The positive side: happy moments after care and play, a summary that starts with them, and a smooth glide to the crib.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

async function startDay(page) {
  await page.goto(PAGE);
  await page.getByRole('button', { name: 'Start week 1' }).click();
  await page.getByRole('button', { name: /Start the day/ }).click();
  await page.evaluate(() => { const S = window.__F12.S; S.flags.sc1 = true; S.paused = true; });
}
// run one action even though the clock is paused for the test
const act = (page, k) => page.evaluate(k => { const F = window.__F12; F.S.paused = false; F.act(k); F.S.paused = true; F.render(); }, k);
const expression = page => page.evaluate(() => {
  const [x, y] = document.getElementById('bSpr').getAttribute('viewBox').split(' ').map(Number);
  return ['calm', 'smile', 'curious', 'hungry', 'yawn', 'fussy', 'cry', 'sleep'][Math.round(y / 360) * 4 + Math.round(x / 239)];
});

test('a good feed on an early cue brings a happy moment: smile, heart, note, and it fades', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { Object.assign(window.__F12.S.b, { hunger: 55, sleepy: 5, gas: 0, diaper: null, glow: 0, joyCd: 0 }); window.__F12.render(); });
  expect(await expression(page)).toBe('hungry');
  await act(page, 'feed');
  expect(await page.evaluate(() => window.__F12.S.ws.joy)).toBe(1);
  expect(await expression(page)).toBe('smile');
  await expect(page.locator('#toasts')).toContainText('💛');
  await expect(page.locator('#fx')).toContainText('💛');
  // after a few minutes the glow fades, and the baby shows whatever comes next
  await page.evaluate(() => { for (let i = 0; i < 12; i++) window.__F12.stepMinute(); window.__F12.render(); });
  expect(await expression(page)).not.toBe('smile');
});

test('moments are spaced out, so they stay special, and early smiles are described honestly', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { Object.assign(window.__F12.S.b, { hunger: 55, sleepy: 5, gas: 0, diaper: null, glow: 0, joyCd: 0 }); });
  await act(page, 'feed');
  await expect(page.locator('#toasts')).toContainText('reflex'); // week 1: not yet a social smile
  const before = await page.evaluate(() => window.__F12.S.ws.joy);
  await page.evaluate(() => { Object.assign(window.__F12.S.b, { diaper: 'wet', dAge: 8, glow: 0 }); window.__F12.S.b.joyCd = 6; });
  await act(page, 'change'); // right away: cool-down, no second moment
  expect(await page.evaluate(() => window.__F12.S.ws.joy)).toBe(before);
});

test('tummy time and cuddles are happy moments too', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { Object.assign(window.__F12.S.b, { hunger: 5, sleepy: 5, sincePlay: 60, glow: 0, joyCd: 0 }); window.__F12.render(); });
  await act(page, 'play');
  expect(await page.evaluate(() => window.__F12.S.ws.joy)).toBe(1);
  expect(await page.evaluate(() => window.__F12.S.bestToday.lv)).toBe(2);
  await page.evaluate(() => { Object.assign(window.__F12.S.b, { hunger: 5, sleepy: 5, gas: 0, diaper: null, purple: 0, glow: 0, joyCd: 0 }); });
  await act(page, 'soothe'); // nothing is wrong: just a cuddle
  expect(await page.evaluate(() => window.__F12.S.ws.joy)).toBe(2);
});

test('the day summary starts with the happy moments; a quiet day is met kindly', async ({ page, browser }) => {
  await startDay(page);
  await page.evaluate(() => { window.__F12.S.ws.joy = 3; window.__F12.S.bestToday = { lv: 2, txt: 'Giggles and a real smile, face to face.' }; window.__F12.S.paused = false; window.__F12.S.min = 1440; });
  await page.locator('#bMenu').click();
  await page.getByRole('button', { name: 'Skip to end of this day' }).click();
  await expect(page.locator('.happy')).toContainText('Happy moments today: 3');
  await expect(page.locator('.happy')).toContainText('Giggles and a real smile');
  expect(await page.locator('.happy svg image').count()).toBe(1);

  const ctx2 = await browser.newContext(); // a fresh browser profile, so there is no saved game
  const page2 = await ctx2.newPage();
  await startDay(page2);
  await page2.evaluate(() => { window.__F12.S.paused = false; });
  await page2.locator('#bMenu').click();
  await page2.getByRole('button', { name: 'Skip to end of this day' }).click();
  await expect(page2.locator('.happy')).toContainText('A quiet day');
  await expect(page2.locator('.happy')).toContainText('normal');
  await ctx2.close();
});

test('an older save without happy-moment counters still works', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { const S = window.__F12.S; delete S.ws.joy; delete S.total.joy; delete S.bestToday; Object.assign(S.b, { hunger: 55, sleepy: 5, gas: 0, diaper: null, glow: undefined, joyCd: undefined }); });
  await act(page, 'feed');
  expect(await page.evaluate(() => window.__F12.S.ws.joy)).toBe(1);
  expect(await page.evaluate(() => Number.isFinite(window.__F12.S.b.glow))).toBe(true);
});

test('the baby glides to the crib and back instead of jumping', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { const F = window.__F12; Object.assign(F.S.b, { asleep: false, hunger: 5, sleepy: 5 }); F.render(); });
  expect(await page.locator('#babyPos').evaluate(el => el.getAnimations().length)).toBe(0); // no move on first paint
  await page.evaluate(() => { const F = window.__F12; Object.assign(F.S.b, { asleep: true, sleepLeft: 400 }); F.render(); });
  expect(await page.locator('#babyPos').evaluate(el => el.getAnimations().length)).toBe(1);
  const t = await page.locator('#babyPos').evaluate(el => { const a = el.getAnimations()[0]; return a.effect.getTiming().duration; });
  expect(t).toBeGreaterThan(900);
  // somewhere between the rug and the crib while moving
  await page.waitForTimeout(500);
  const mid = await page.locator('#babyPos').evaluate(el => { const m = new DOMMatrix(getComputedStyle(el).transform); return [m.e, m.f]; });
  expect(mid[0]).toBeGreaterThan(180); expect(mid[0]).toBeLessThan(330);
  await expect.poll(() => page.locator('#babyPos').evaluate(el => el.getAnimations().length), { timeout: 4000 }).toBe(0);
  expect(await page.locator('#babyPos').getAttribute('transform')).toContain('translate(331 153)');
  // and back when it wakes
  await page.evaluate(() => { const F = window.__F12; F.S.b.asleep = false; F.render(); });
  expect(await page.locator('#babyPos').evaluate(el => el.getAnimations().length)).toBe(1);
});

test('with reduced motion the baby moves without animation', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await startDay(page);
  await page.evaluate(() => { const F = window.__F12; Object.assign(F.S.b, { asleep: false, hunger: 5, sleepy: 5 }); F.render(); Object.assign(F.S.b, { asleep: true, sleepLeft: 400 }); F.render(); });
  expect(await page.locator('#babyPos').evaluate(el => el.getAnimations().length)).toBe(0);
  expect(await page.locator('#babyPos').getAttribute('transform')).toContain('translate(331 153)');
  await context.close();
});
