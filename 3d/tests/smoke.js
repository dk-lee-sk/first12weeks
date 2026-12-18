const { chromium } = require('playwright');
const path = require('path');
const shot = process.env.SHOTS || '/tmp/claude-0/s/988677641620/scratchpad';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await b.newPage({ viewport: { width: 900, height: 600 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await page.click('#start');
  const log = {};
  const aim = async (x, z, yaw, pitch) => page.evaluate(([x, z, yaw, pitch]) => { const F = window.__F3; F.camera.position.set(x, 1.55, z); F.yaw = yaw; F.pitch = pitch; }, [x, z, yaw, pitch]);
  const wait = ms => page.waitForTimeout(ms);
  const state = () => page.evaluate(() => ({ loc: __F3.B.loc, mood: __F3.B.mood, step: __F3.B.step, changed: __F3.B.changed, hz: __F3.hazards.filter(h => h.visible).length, obj: __F3.OBJ.map(o => +o.done).join(''), fin: __F3.finished, look: (() => { const t = __F3.look(); return t && t.userData ? t.userData.name || t.userData.kind : t; })() }));
  await wait(300);
  await page.screenshot({ path: shot + '/f3-1-start.png' });
  // try to pick up baby with hazards present -> coaching, no pickup
  await aim(1.55, -0.3, 0, -0.75); await wait(200);
  log.lookCrib = await state();
  await page.evaluate(() => __F3.primary()); await wait(100);
  // find and clear hazards by aiming at each
  const HZ = [[-0.35, 0.6, -0.05], [0.42, 0.62, 0.12], [0.05, 0.62, -0.28]];
  for (const [hx, hy, hz] of HZ) {
    const aimAt = await page.evaluate(([hx, hy, hz]) => { const F = __F3; const px = F.CRIB.x + hx, pz = F.CRIB.z + hz; const cx = px, cz = px * 0 + F.CRIB.z + 1.0; F.camera.position.set(cx, 1.55, cz); const dx = px - cx, dy = hy - 1.55, dz = pz - cz; F.yaw = Math.atan2(-dx, -dz); F.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return 1; }, [hx, hy, hz]);
    await wait(120);
    await page.evaluate(() => __F3.primary()); await wait(450);
  }
  log.afterClear = await state();
  await page.screenshot({ path: shot + '/f3-2-cleared.png' });
  // pick up baby
  await page.evaluate(() => { const F = __F3; const px = F.CRIB.x - 0.05, py = 0.6, pz = F.CRIB.z - 0.06; F.camera.position.set(px, 1.55, F.CRIB.z + 1.0); const dx = 0, dy = py - 1.55, dz = pz - (F.CRIB.z + 1.0); F.yaw = 0; F.pitch = Math.atan2(dy, Math.abs(dz)); });
  await wait(150);
  log.beforePick = await state();
  await page.evaluate(() => __F3.primary()); await wait(600);
  log.afterPick = await state();
  // carry to mat: aim at changing mat
  await page.evaluate(() => { const F = __F3; F.camera.position.set(F.TABLE.x, 1.55, F.TABLE.z + 0.95); F.yaw = 0; F.pitch = -0.85; });
  await wait(700);
  await page.screenshot({ path: shot + '/f3-3-carry.png' });
  log.matLook = await state();
  await page.evaluate(() => __F3.primary()); await wait(600);
  log.onMat = await state();
  for (let i = 0; i < 4; i++) { await page.evaluate(() => __F3.primary()); await wait(520); }
  log.changed = await state();
  await page.screenshot({ path: shot + '/f3-4-mat.png' });
  // tickle at week 6
  await page.evaluate(() => { __F3.B.week = 6; __F3.tickle(); }); await wait(300);
  log.tickle6 = await page.evaluate(() => __F3.B.mood);
  await page.screenshot({ path: shot + '/f3-5-tickle.png' });
  // pick up, carry back, put down
  await page.evaluate(() => __F3.primary()); await wait(600);
  log.pickedAfter = await state();
  await page.evaluate(() => { const F = __F3; F.camera.position.set(F.CRIB.x, 1.55, F.CRIB.z + 1.0); F.yaw = 0; F.pitch = -0.75; });
  await wait(700);
  await page.evaluate(() => __F3.primary()); await wait(600);
  log.end = await state();
  await page.screenshot({ path: shot + '/f3-6-end.png' });
  log.errors = errors;
  console.log(JSON.stringify(log, null, 1));
  await b.close();
  const ok = log.afterClear.hz === 0 && log.afterPick.loc === 'arms' && log.onMat.loc === 'mat' && log.changed.changed && log.end.fin && log.end.loc === 'crib' && !errors.length;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(2); });
