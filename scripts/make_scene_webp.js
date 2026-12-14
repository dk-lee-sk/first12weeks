// Converts the generated nursery PNGs (day, dusk, night) to small 960x640 WebP files for the game.
// Run: node scripts/make_scene_webp.js <folder-with-day.png,dusk.png,night.png>
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const src = process.argv[2];
if (!src) { console.error('usage: node scripts/make_scene_webp.js <folder>'); process.exit(1); }
const out = path.join(__dirname, '..', 'assets', 'scene');
const RECOLOR = require('./recolor');
// The generated room has a blue crib sheet; recolour just the mattress to a soft oat, so it stays neutral and the sage sleepsuit stands out. Night light needs its own rule,
// because the wall behind the slats is also bluish (but much less saturated).
const CRIB = [668, 388, 238, 78]; // x, y, width, height in the 960x640 picture
const SHEET = {
  day: { hue: [160, 260], minS: 0.12, l: [0.3, 0.92], to: { h: 40, s: 1.25, l: 0.04 } },
  dusk: { hue: [150, 270], minS: 0.02, l: [0.25, 0.9], to: { h: 30, s: 1.9, l: 0.01 } },
  night: { hue: [195, 232], minS: 0.33, l: [0.2, 0.85], to: { h: 300, s: 0.22, l: 0.03 } },
};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.addScriptTag({ content: RECOLOR });
  for (const name of ['day', 'dusk', 'night']) {
    const data = 'data:image/png;base64,' + fs.readFileSync(path.join(src, name + '.png')).toString('base64');
    const b64 = await p.evaluate(async ({ s, rule, CRIB }) => {
      const img = new Image(); img.src = s; await img.decode();
      const c = document.createElement('canvas'); c.width = 960; c.height = 640;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 960, 640);
      g.putImageData(window.recolor(g.getImageData(...CRIB), rule), CRIB[0], CRIB[1]);
      const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.82));
      const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (const x of buf) bin += String.fromCharCode(x); return btoa(bin);
    }, { s: data, rule: SHEET[name], CRIB });
    fs.writeFileSync(path.join(out, name + '.webp'), Buffer.from(b64, 'base64'));
  }
  await b.close(); console.log('written to', out);
})();
