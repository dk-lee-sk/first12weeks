// The illustrated nursery cross-fades by the hour, and the baby sits where the art expects.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

async function startDay(page) {
  await page.goto(URL);
  await page.getByRole('button', { name: 'Start week 1' }).click();
  await page.getByRole('button', { name: /Start the day/ }).click();
  await page.evaluate(() => { window.__F12.S.flags.sc1 = true; }); // keep the practice scene out of the way
}
const opacities = page => page.evaluate(() => ({
  day: +document.getElementById('imgDay').getAttribute('opacity'),
  dusk: +document.getElementById('imgDusk').getAttribute('opacity'),
  slatDay: +document.getElementById('imgDayS').getAttribute('opacity'),
  night: +document.getElementById('night').getAttribute('opacity'),
}));

test('scene pictures exist, are small, and load', async ({ page }) => {
  for (const n of ['day', 'dusk', 'night']) {
    const f = path.join(__dirname, '..', 'assets', 'scene', n + '.webp');
    expect(fs.existsSync(f), n).toBe(true);
    expect(fs.statSync(f).size, n).toBeLessThan(150 * 1024);
  }
  await startDay(page);
  const loaded = await page.evaluate(async () => {
    const out = [];
    for (const id of ['imgDay', 'imgDusk', 'imgNight']) {
      const img = new Image(); img.src = document.getElementById(id).getAttribute('href');
      try { await img.decode(); out.push(img.naturalWidth); } catch (e) { out.push(0); }
    }
    return out;
  });
  expect(loaded).toEqual([960, 960, 960]);
});

test('daytime shows the day picture; night shows the night picture with a light tone over the baby', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { window.__F12.S.min = 300; }); // 12:00
  await expect.poll(() => opacities(page).then(o => o.day)).toBe(1);
  await page.evaluate(() => { window.__F12.S.min = 900; }); // 22:00
  await expect.poll(() => opacities(page).then(o => o.day)).toBe(0);
  const night = await opacities(page);
  expect(night.dusk).toBe(0);
  expect(night.night).toBeCloseTo(0.2, 2);
  await page.evaluate(() => { window.__F12.S.min = 700; }); // 18:40, between dusk and night
  await expect.poll(() => opacities(page).then(o => o.dusk)).toBeGreaterThan(0.1);
  const dusk = await opacities(page);
  expect(dusk.dusk).toBeLessThanOrEqual(1);
  expect(dusk.day).toBe(0);
  // The slat copies track the background layers.
  expect(dusk.slatDay).toBe(dusk.day);
});

test('baby sits on the rug when awake and in the crib when asleep', async ({ page }) => {
  await startDay(page);
  await page.evaluate(() => { const b = window.__F12.S.b; b.asleep = false; b.hunger = 10; b.sleepy = 10; });
  await expect.poll(() => page.locator('#babyPos').getAttribute('transform')).toContain('translate(174 224)');
  await page.evaluate(() => { const b = window.__F12.S.b; b.asleep = true; b.sleepLeft = 400; });
  await expect.poll(() => page.locator('#babyPos').getAttribute('transform')).toContain('translate(331 153) rotate(-90)');
  // Slats are redrawn in front of the sleeping baby.
  await expect(page.locator('#slatStack')).toHaveAttribute('clip-path', 'url(#slatClip)');
  expect(await page.locator('#slatClip rect').count()).toBe(9);
});

test('phone: the scene fits at 390px without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await startDay(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  const box = await page.locator('#scene').boundingBox();
  expect(box.width).toBeLessThanOrEqual(390);
  expect(box.height).toBeGreaterThan(150);
});
