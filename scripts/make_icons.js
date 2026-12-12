// Renders icons/icon.svg to the PNG sizes the installable app needs.
// Run: node scripts/make_icons.js  (needs Playwright, already a dev dependency)
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'icons');
const svg = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8');
const sizes = { 'icon-192.png': 192, 'icon-512.png': 512, 'apple-touch-icon.png': 180 };
(async () => {
  const b = await chromium.launch();
  for (const [name, s] of Object.entries(sizes)) {
    const p = await b.newPage({ viewport: { width: s, height: s } });
    await p.setContent('<style>html,body{margin:0}svg{display:block;width:' + s + 'px;height:' + s + 'px}</style>' + svg);
    await p.screenshot({ path: path.join(root, name) });
    await p.close();
  }
  await b.close();
  console.log('icons written to', root);
})();
