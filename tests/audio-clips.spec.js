// Real baby-cry recordings: files are intact, the chosen stretches fit inside them, and a served page plays them.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json' };
const LENGTH = { newborn: 23.09, wanting: 18.44 }; // seconds, from the Commons file pages

function loadAudio() {
  const code = fs.readFileSync(path.join(ROOT, 'src', 'audio.js'), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.F12_AUDIO;
}

test('recordings are real Ogg files with credits, and every stretch fits inside its file', () => {
  const A = loadAudio();
  for (const [key, rel] of Object.entries(A.files)) {
    const file = path.join(ROOT, rel);
    expect(fs.existsSync(file), rel).toBe(true);
    expect(fs.readFileSync(file).slice(0, 4).toString(), rel).toBe('OggS');
    expect(fs.statSync(file).size, rel).toBeLessThan(700 * 1024);
    for (const level of ['early', 'mid', 'late']) {
      const list = A.segments[key][level];
      expect(list.length, `${key} ${level}`).toBeGreaterThan(0);
      for (const [a, b, rms] of list) {
        expect(a, `${key} ${level}`).toBeGreaterThanOrEqual(0);
        expect(b, `${key} ${level}`).toBeLessThanOrEqual(LENGTH[key]);
        expect(b - a, `${key} ${level} length`).toBeGreaterThan(0.5);
        expect(b - a, `${key} ${level} length`).toBeLessThan(3);
        expect(rms, `${key} ${level} rms`).toBeGreaterThan(0.03);
      }
    }
  }
  const readme = fs.readFileSync(path.join(ROOT, 'assets', 'audio', 'README.md'), 'utf8');
  expect(readme).toContain('CC0');
  expect(readme).toContain('Public domain');
  const game = fs.readFileSync(path.join(ROOT, 'src', 'game.js'), 'utf8');
  expect(game).toContain('Sound credits');
});

test('served over http, the recordings load and a hungry cry plays the "wanting" recording', async ({ browser }) => {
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
    await page.getByRole('button', { name: 'Start week 1' }).click();
    await page.getByRole('button', { name: /Start the day/ }).click();
    await page.evaluate(() => { window.__F12.S.flags.sc1 = true; });
    await page.locator('#bSound').click(); // sound on (a user gesture)
    await page.evaluate(() => { const b = window.__F12.S.b; b.asleep = false; b.hunger = 92; });
    await expect.poll(() => page.evaluate(() => window.F12_AUDIO.clips), { timeout: 8000 }).toBe('ready');
    // The first cries may use the fallback while loading; later ones use the recording.
    await page.evaluate(() => { const b = window.__F12.S.b; b.asleep = false; b.hunger = 92; });
    await expect.poll(() => page.evaluate(() => window.F12_AUDIO.last && window.F12_AUDIO.last.src), { timeout: 10000 }).toBe('clip');
    const last = await page.evaluate(() => window.F12_AUDIO.last);
    expect(last.file).toBe('wanting');
    expect(last.level).toBe('late');
  } finally {
    await context.close();
    server.close();
  }
});
