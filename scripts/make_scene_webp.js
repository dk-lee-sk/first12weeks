// Converts the generated nursery PNGs (day, dusk, night) to small 960x640 WebP files for the game.
// Run: node scripts/make_scene_webp.js <folder-with-day.png,dusk.png,night.png>
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const src = process.argv[2];
if (!src) { console.error('usage: node scripts/make_scene_webp.js <folder>'); process.exit(1); }
const out = path.join(__dirname, '..', 'assets', 'scene');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  for (const name of ['day', 'dusk', 'night']) {
    const data = 'data:image/png;base64,' + fs.readFileSync(path.join(src, name + '.png')).toString('base64');
    const b64 = await p.evaluate(async (s) => {
      const img = new Image(); img.src = s; await img.decode();
      const c = document.createElement('canvas'); c.width = 960; c.height = 640;
      c.getContext('2d').drawImage(img, 0, 0, 960, 640);
      const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.82));
      const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (const x of buf) bin += String.fromCharCode(x); return btoa(bin);
    }, data);
    fs.writeFileSync(path.join(out, name + '.webp'), Buffer.from(b64, 'base64'));
  }
  await b.close(); console.log('written to', out);
})();
