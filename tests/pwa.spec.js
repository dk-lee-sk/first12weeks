// Installable and offline: manifest, icons, service worker, and a real offline reload over http.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

function pngSize(file) {
  const b = fs.readFileSync(file);
  expect(b.slice(1, 4).toString(), file).toBe('PNG');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

test('manifest and icons are valid', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  expect(m.name).toBe('First 12 Weeks');
  expect(m.display).toBe('standalone');
  expect(m.start_url).toBe('./'); // relative, so it works under /first12weeks/ on GitHub Pages
  expect(m.scope).toBe('./');
  const sizes = m.icons.map(i => i.sizes).sort();
  expect(sizes).toEqual(['192x192', '512x512']);
  for (const i of m.icons) {
    const { w, h } = pngSize(path.join(ROOT, i.src));
    expect(`${w}x${h}`, i.src).toBe(i.sizes);
  }
  expect(pngSize(path.join(ROOT, 'icons', 'apple-touch-icon.png'))).toEqual({ w: 180, h: 180 });
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  expect(html).toContain('rel="manifest"');
  expect(html).toContain('apple-touch-icon');
});

test('service worker precaches only files that exist, and the Pages job publishes them', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const list = sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1];
  const assets = [...list.matchAll(/'([^']+)'/g)].map(m => m[1]);
  expect(assets.length).toBeGreaterThan(8);
  for (const a of assets) if (a !== './') expect(fs.existsSync(path.join(ROOT, a)), a).toBe(true);
  // Every script and stylesheet the page loads must be cached, or it breaks offline.
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="((?:src|icons|assets)\/[^"]+)"/g)) expect(assets, m[1]).toContain(m[1]);
  const pages = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8');
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'src', 'icons', 'assets']) expect(pages, f).toContain(f);
});

test('after one visit over http, the app reloads and plays offline', async ({ browser }) => {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(base);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Wait until the worker controls the page and has filled its cache.
    await expect.poll(() => page.evaluate(async () => {
      const keys = await caches.keys(); if (!keys.length) return 0;
      return (await (await caches.open(keys[0])).keys()).length;
    })).toBeGreaterThanOrEqual(10);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Start week 1' })).toBeVisible();
    await page.getByRole('button', { name: 'Start week 1' }).click();
    await page.getByRole('button', { name: /Start the day/ }).click();
    await expect(page.locator('#wkLabel')).toHaveText('Week 1 of 12');
    await page.locator('.act[data-k="feed"]').click();
    await expect(page.locator('#toasts .toast')).toBeVisible();
  } finally {
    await context.close();
    server.close();
  }
});
