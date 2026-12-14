// Content integrity: every card is well-formed and sourced, every reference resolves.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadContent() {
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.F12_CONTENT;
}

test('learning cards are complete, unique and sourced', () => {
  const { CARDS } = loadContent();
  const ids = CARDS.map(c => c.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const c of CARDS) {
    expect(c.t, c.id).toBeTruthy();
    expect(c.b.length, c.id).toBeGreaterThan(30);
    expect(c.s, `${c.id} needs a source`).toBeTruthy();
  }
});

test('all 12 weeks exist and reference real cards', () => {
  const { CARDS, WEEKS } = loadContent();
  const ids = new Set(CARDS.map(c => c.id));
  for (let w = 1; w <= 12; w++) {
    expect(WEEKS[w], `week ${w}`).toBeTruthy();
    expect(WEEKS[w].n.length).toBeGreaterThan(0);
    for (const id of WEEKS[w].c) expect(ids.has(id), `week ${w} → ${id}`).toBe(true);
  }
});

test('every learn() call in game.js points to a real card', () => {
  const { CARDS } = loadContent();
  const ids = new Set(CARDS.map(c => c.id));
  const game = fs.readFileSync(path.join(__dirname, '..', 'src', 'game.js'), 'utf8');
  const used = [...game.matchAll(/learn\('([a-z]+)'\)/g)].map(m => m[1]);
  expect(used.length).toBeGreaterThan(10);
  for (const id of used) expect(ids.has(id), id).toBe(true);
});

test('"know when to call" scenarios are sourced, valid and cover all three answers', () => {
  const { CARDS, SCENARIOS } = loadContent();
  const ids = new Set(CARDS.map(c => c.id));
  expect(SCENARIOS.length).toBeGreaterThanOrEqual(6);
  const weeks = SCENARIOS.map(s => s.week);
  expect(new Set(weeks).size, 'one scenario per week at most').toBe(weeks.length);
  expect(new Set(SCENARIOS.map(s => s.id)).size).toBe(SCENARIOS.length);
  for (const s of SCENARIOS) {
    expect(s.week, s.id).toBeGreaterThanOrEqual(1);
    expect(s.week, s.id).toBeLessThanOrEqual(12);
    expect(['watch', 'today', 'now'], s.id).toContain(s.a);
    expect(ids.has(s.card), `${s.id} → card ${s.card}`).toBe(true);
    expect(s.s, `${s.id} needs a source`).toBeTruthy();
    expect(s.q.length, s.id).toBeGreaterThan(30);
    // Safety-critical content must point to a person or service to contact.
    expect(s.why, s.id).toMatch(/doctor|midwife|health visitor|111|999|911|112|A&E|emergency/i);
  }
  // A mix, so "call" is never the only right answer.
  for (const a of ['watch', 'today', 'now']) expect(SCENARIOS.some(s => s.a === a), a).toBe(true);
  // Safety-critical cards end by sending people to a professional or service.
  for (const id of ['urgent', 'jaundice', 'reflux']) {
    const c = CARDS.find(x => x.id === id);
    expect(c.b, id).toMatch(/doctor|midwife|111|999|911|112|A&E/i);
  }
});

test('every cue type has a lesson', () => {
  const { CUES, LESSON } = loadContent();
  expect(Object.keys(LESSON).sort()).toEqual(Object.keys(CUES).sort());
});

test('the baby is never given a gender in any text', () => {
  const root = require('path').join(__dirname, '..');
  for (const f of ['index.html', 'src/content.js', 'src/game.js', 'manifest.webmanifest']) {
    const text = require('fs').readFileSync(require('path').join(root, f), 'utf8');
    const found = text.match(/\b(he|she|his|her|hers|him|himself|herself|boy|girl)\b/gi);
    expect(found, f).toBeNull();
  }
});
