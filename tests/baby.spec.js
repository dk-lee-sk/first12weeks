// The illustrated baby: 12 looks (4 skin tones x 3 amounts of hair), 8 expressions each, a chooser, and a fallback.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const PAGE = pathToFileURL(path.join(ROOT, 'index.html')).href;
const SKINS = ['light', 'tan', 'brown', 'deep'];
const HAIRS = ['none', 'some', 'full'];
const CELL = { w: 239, h: 360 };

async function startDay(page, url = PAGE, waitUntil = 'load') {
  await page.goto(url, { waitUntil });
  await page.getByRole('button', { name: 'Start week 1' }).click();
  await page.getByRole('button', { name: /Start the day/ }).click();
  await page.evaluate(() => { const S = window.__F12.S; S.flags.sc1 = true; S.paused = true; });
}
// put the baby in a state and read which expression is on screen (the sprite's viewBox)
async function shows(page, state) {
  await page.evaluate(s => {
    const F = window.__F12, b = F.S.b;
    Object.assign(b, { asleep: false, hunger: 5, sleepy: 5, diaper: 0, gas: 0, purple: 0, glow: 0 }, s);
    F.render();
  }, state);
  return page.evaluate(() => {
    const el = document.getElementById('bSpr'); if (!el) return null;
    const [x, y] = el.getAttribute('viewBox').split(' ').map(Number);
    return ['calm', 'smile', 'curious', 'hungry', 'yawn', 'fussy', 'cry', 'sleep'][Math.round(y / 360) * 4 + Math.round(x / 239)];
  });
}

test('all 12 looks exist as sprite sheets of 8 cells and stay small', async ({ page }) => {
  await page.goto(PAGE);
  for (const skin of SKINS) for (const hair of HAIRS) {
    const f = path.join(ROOT, 'assets', 'baby', `${skin}-${hair}.webp`);
    expect(fs.existsSync(f), `${skin}-${hair}`).toBe(true);
    expect(fs.statSync(f).size, `${skin}-${hair}`).toBeLessThan(150 * 1024);
  }
  const dims = await page.evaluate(async (list) => {
    const out = {};
    for (const k of list) { const i = new Image(); i.src = 'assets/baby/' + k + '.webp'; await i.decode(); out[k] = [i.naturalWidth, i.naturalHeight]; }
    return out;
  }, SKINS.flatMap(s => HAIRS.map(h => `${s}-${h}`)));
  for (const [k, d] of Object.entries(dims)) expect(d, k).toEqual([CELL.w * 4, CELL.h * 2]);
});

test('expressions follow what the baby needs', async ({ page }) => {
  await startDay(page);
  await expect.poll(() => page.evaluate(() => document.getElementById('baby').dataset.mode)).toBe('s:light-some');
  expect(await shows(page, {})).toBe('calm');
  expect(await shows(page, { hunger: 55 })).toBe('hungry');       // early hunger cue: rooting
  expect(await shows(page, { sleepy: 55 })).toBe('yawn');         // early tiredness cue: yawning
  expect(await shows(page, { sleepy: 75 })).toBe('fussy');        // getting louder
  expect(await shows(page, { hunger: 95 })).toBe('cry');          // crying
  expect(await shows(page, { asleep: true, sleepLeft: 400 })).toBe('sleep');
  expect(await page.locator('#zzzG').evaluate(el => getComputedStyle(el).display)).not.toBe('none');
  expect(await shows(page, {})).toBe('calm');
  expect(await page.locator('#zzzG').evaluate(el => getComputedStyle(el).display)).toBe('none');
});

test('start screen: choose skin tone and hair, see the preview, and it is remembered', async ({ page }) => {
  await page.goto(PAGE);
  expect(await page.locator('#sheet .sw').count()).toBe(4);
  expect(await page.locator('#sheet .hp').count()).toBe(3);
  await expect(page.locator('#sheet .sw[data-skin="light"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#sheet .hp[data-hair="some"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#sheet .sw[data-skin="deep"]').click();
  await page.locator('#sheet .hp[data-hair="full"]').click();
  await expect(page.locator('#sheet .sw[data-skin="deep"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#sheet .hp[data-hair="full"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#lookPrev image')).toHaveAttribute('href', 'assets/baby/deep-full.webp');
  await page.getByRole('button', { name: 'Start week 1' }).click();
  await page.getByRole('button', { name: /Start the day/ }).click();
  await expect.poll(() => page.evaluate(() => document.getElementById('baby').dataset.mode)).toBe('s:deep-full');
  await page.reload();
  expect(await page.evaluate(() => window.__F12.look)).toEqual({ skin: 'deep', hair: 'full' });
});

test('a saved look that is not valid falls back to the default', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('first12weeks.look', '{"skin":"purple","hair":"lots"}'));
  await page.goto(PAGE);
  expect(await page.evaluate(() => window.__F12.look)).toEqual({ skin: 'light', hair: 'some' });
});

test('Options: change the baby mid-game and the scene updates; labels are named for screen readers', async ({ page }) => {
  await startDay(page);
  await page.locator('#bMenu').click();
  await expect(page.getByRole('button', { name: 'Brown skin tone' })).toBeVisible();
  await page.getByRole('button', { name: 'Brown skin tone' }).click();
  await page.getByRole('button', { name: 'Hardly any' }).click();
  await expect.poll(() => page.evaluate(() => document.getElementById('baby').dataset.mode)).toBe('s:brown-none');
  await page.getByRole('button', { name: 'Done' }).click();
  expect(await page.evaluate(() => window.__F12.look)).toEqual({ skin: 'brown', hair: 'none' });
});

test('phone: the chooser fits at 390px and every option is a comfortable tap target', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(PAGE);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  for (const sel of ['#sheet .sw', '#sheet .hp']) {
    const boxes = await page.locator(sel).evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height, r.right]; }));
    for (const [w, h, right] of boxes) { expect(w).toBeGreaterThanOrEqual(38); expect(h).toBeGreaterThanOrEqual(38); expect(right).toBeLessThanOrEqual(390); }
  }
});

test('while the pictures load, a drawn baby in the chosen colours is shown, then the illustration replaces it', async ({ browser }) => {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json' };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    const send = () => { res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(fs.readFileSync(file)); };
    if (p.startsWith('/assets/baby/')) setTimeout(send, 1500); else send(); // slow connection
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  try {
    await startDay(page, `http://127.0.0.1:${server.address().port}/`, 'domcontentloaded');
    await expect.poll(() => page.evaluate(() => document.getElementById('baby').dataset.mode), { timeout: 1000 }).toMatch(/^v:/);
    expect(await page.locator('#bVec circle').count()).toBeGreaterThan(3);
    await expect.poll(() => page.evaluate(() => document.getElementById('baby').dataset.mode), { timeout: 8000 }).toBe('s:light-some');
    expect(await page.locator('#bVec').count()).toBe(0);
  } finally { await context.close(); server.close(); }
});

test('nothing reads as a boy’s or a girl’s: the sleepsuit is sage, not blue or pink', async ({ page }) => {
  await page.goto(PAGE);
  for (const skin of SKINS) for (const hair of HAIRS) {
    const data = 'data:image/webp;base64,' + fs.readFileSync(path.join(ROOT, 'assets', 'baby', `${skin}-${hair}.webp`)).toString('base64');
    const share = await page.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let solid = 0, blue = 0, pink = 0, sage = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 250) continue;
        solid++;
        const r = d[i], gr = d[i + 1], b = d[i + 2];
        if (b - r > 30 && b - gr > 8) blue++;
        if (r > 190 && b - gr > 25 && r - gr > 50) pink++;
        if (gr - r > 10 && gr - b > 4) sage++;
      }
      return { blue: blue / solid, pink: pink / solid, sage: sage / solid };
    }, data);
    expect(share.blue, `${skin}-${hair} blue`).toBeLessThan(0.01);
    expect(share.pink, `${skin}-${hair} pink`).toBeLessThan(0.01);
    expect(share.sage, `${skin}-${hair} sage`).toBeGreaterThan(0.25);
  }
});
