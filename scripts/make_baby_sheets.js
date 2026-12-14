// Turns the generated baby expression sheets (PNG, white background, 4 columns x 2 rows) into the game's sprites:
// transparent background, every expression cut out and placed at the same size and position, saved as one WebP per look.
//
// Run: node scripts/make_baby_sheets.js <folder with <skin>-<hair>.png files>
//   skin = light | tan | brown | deep      hair = none | some | full
// Output: assets/baby/<skin>-<hair>.webp, a 4 x 2 grid of identical cells. Cell size is printed; keep it in sync
// with BABY in src/game.js. Expression order (left to right, top to bottom):
//   calm, smile, curious, hungry, yawn, fussy, cry, asleep
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const RECOLOR = require('./recolor');
// The sheets are generated with a light-blue sleepsuit; the game shows it in sage green. Skin, hair and eyes don't match this rule.
const SUIT = { hue: [175, 265], minS: 0.1, l: [0.33, 0.95], to: { h: 102, s: 0.5, l: -0.05 } };

const src = process.argv[2];
if (!src) { console.error('usage: node scripts/make_baby_sheets.js <folder>'); process.exit(1); }
const out = path.join(__dirname, '..', 'assets', 'baby');
fs.mkdirSync(out, { recursive: true });
const files = fs.readdirSync(src).filter(f => /^(light|tan|brown|deep)-(none|some|full)\.png$/.test(f));
if (!files.length) { console.error('no <skin>-<hair>.png files in', src); process.exit(1); }

const OUT_CELL_H = 360; // pixel height of one cell in the finished sheet (about 3x the size it is shown at)
const PAD = 6;          // source pixels of margin around the union box

// Runs in the page: load a PNG, remove the white background around the baby, return alpha + per-cell boxes.
const prepare = `
async function prepare(dataUrl) {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, W, H), d = id.data;
  const white = i => Math.min(d[i], d[i + 1], d[i + 2]) >= 238;
  // flood fill the white that touches the sheet edge
  const bg = new Uint8Array(W * H), stack = [];
  const push = (x, y) => { const p = y * W + x; if (!bg[p] && white(p * 4)) { bg[p] = 1; stack.push(p); } };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
  while (stack.length) {
    const p = stack.pop(), x = p % W, y = (p - x) / W;
    if (x > 0) push(x - 1, y); if (x < W - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < H - 1) push(x, y + 1);
  }
  // white gaps enclosed by an arm or leg are background too. Only big ones: eye whites and teeth are much smaller.
  const gapMin = 0.0035 * (W * H / 8), seen = new Uint8Array(W * H);
  for (let p0 = 0; p0 < W * H; p0++) {
    if (bg[p0] || seen[p0] || !white(p0 * 4)) continue;
    const comp = [p0]; seen[p0] = 1;
    for (let i = 0; i < comp.length; i++) {
      const p = comp[i], x = p % W, y = (p - x) / W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
        if (q >= 0 && !bg[q] && !seen[q] && white(q * 4)) { seen[q] = 1; comp.push(q); }
      }
    }
    if (comp.length > gapMin) for (const q of comp) bg[q] = 1;
  }
  // shave one pixel of pale fringe, then soften the edge with a 3x3 average
  const solid = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const p = y * W + x;
    solid[p] = (!bg[p] && !bg[p - 1] && !bg[p + 1] && !bg[p - W] && !bg[p + W]) ? 1 : 0;
  }
  const alpha = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += solid[(y + j) * W + x + i];
    alpha[y * W + x] = Math.round(s / 9 * 255);
  }
  for (let p = 0; p < W * H; p++) d[p * 4 + 3] = alpha[p];
  window.recolor(id, window.SUIT);
  g.putImageData(id, 0, 0);
  window.__sheet = { c, W, H };
  const cw = W / 4, ch = H / 2, boxes = [];
  for (let k = 0; k < 8; k++) {
    const x0 = Math.floor((k % 4) * cw), y0 = Math.floor(Math.floor(k / 4) * ch), x1 = Math.floor(x0 + cw), y1 = Math.floor(y0 + ch);
    let a = 1e9, b = 1e9, e = -1, f = -1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (alpha[y * W + x] > 24) { if (x < a) a = x; if (x > e) e = x; if (y < b) b = y; if (y > f) f = y; }
    boxes.push([a - x0, b - y0, e - x0, f - y0]);
  }
  return { W, H, boxes };
}
`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addScriptTag({ content: RECOLOR + prepare + '\nwindow.prepare = prepare; window.SUIT = ' + JSON.stringify(SUIT) + ';' });
  const info = {};
  let u = [1e9, 1e9, -1, -1];
  for (const f of files) {
    const data = 'data:image/png;base64,' + fs.readFileSync(path.join(src, f)).toString('base64');
    const r = await page.evaluate(d => window.prepare(d), data);
    info[f] = r;
    for (const b of r.boxes) { u = [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])]; }
  }
  const sizes = new Set(files.map(f => info[f].W + 'x' + info[f].H));
  if (sizes.size > 1) console.warn('warning: sheets differ in size', [...sizes]);
  const cx0 = u[0] - PAD, cy0 = u[1] - PAD, cw = u[2] - u[0] + 1 + 2 * PAD, chh = u[3] - u[1] + 1 + 2 * PAD;
  const scale = OUT_CELL_H / chh, ow = Math.round(cw * scale), oh = OUT_CELL_H;
  console.log('union box', u.join(','), '=> cell', ow + 'x' + oh, 'sheet', ow * 4 + 'x' + oh * 2);

  for (const f of files) {
    const data = 'data:image/png;base64,' + fs.readFileSync(path.join(src, f)).toString('base64');
    const b64 = await page.evaluate(async ({ d, cx0, cy0, cw, chh, ow, oh }) => {
      await window.prepare(d);
      const { c, W, H } = window.__sheet;
      const out = document.createElement('canvas'); out.width = ow * 4; out.height = oh * 2;
      const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
      const sw = W / 4, sh = H / 2;
      for (let k = 0; k < 8; k++) {
        const x0 = Math.floor((k % 4) * sw), y0 = Math.floor(Math.floor(k / 4) * sh);
        g.drawImage(c, x0 + cx0, y0 + cy0, cw, chh, (k % 4) * ow, Math.floor(k / 4) * oh, ow, oh);
      }
      const blob = await new Promise(r => out.toBlob(r, 'image/webp', 0.84));
      const buf = new Uint8Array(await blob.arrayBuffer()); let bin = '';
      for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
      return btoa(bin);
    }, { d: data, cx0, cy0, cw, chh, ow, oh });
    const name = f.replace('.png', '.webp');
    fs.writeFileSync(path.join(out, name), Buffer.from(b64, 'base64'));
    console.log(name, (fs.statSync(path.join(out, name)).size / 1024).toFixed(0) + ' KB');
  }
  await browser.close();
})();
