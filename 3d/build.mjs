import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020' });
const esc = t => t.replace(/<\/script/gi, '<\\/script');
// Shared with the 2D game: content (cards, sources, wording tokens) and the illustrated baby sheets.
const content = readFileSync('../src/content.js', 'utf8');
const imgs = Object.fromEntries(['light', 'tan', 'brown', 'deep'].map(k => [k, 'data:image/webp;base64,' + readFileSync(`../assets/baby/${k}-some.webp`).toString('base64')]));
const models = Object.fromEntries(['crib','table','chair','lamp','pillow','bumper','baby'].map(k => [k, readFileSync(`models/${k}.glb`).toString('base64')]));
const texs = Object.fromEntries(['wall','floor','rug'].map(k => [k, 'data:image/webp;base64,' + readFileSync(`textures/${k}.webp`).toString('base64')]));
const html = readFileSync('src/template.html', 'utf8')
  .replace('/*CONTENT*/', () => esc(content))
  .replace('/*BABYIMGS*/', () => 'window.__BABY_IMGS=' + JSON.stringify(imgs) + ';')
  .replace('/*MODELS*/', () => 'window.__MODELS=' + JSON.stringify(models) + ';')
  .replace('/*TEXS*/', () => 'window.__TEXS=' + JSON.stringify(texs) + ';')
  .replace('/*BUNDLE*/', () => esc(r.outputFiles[0].text));
writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' kB');
