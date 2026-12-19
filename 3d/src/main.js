import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/* First 12 Weeks 3D — one loop: clear the cot, pick up, carry, change, put down.
 * Separate from the 2D game. No fail state: rough handling gets a coaching line, never a penalty.
 * Handling rules marked src:'pending' still need a public source before release (see REVIEW.md). */

/* Shared with the 2D game: src/content.js is loaded first (window.F12_CONTENT), so cards, sources and
 * region wording come from one place. */
const FC = window.F12_CONTENT;
const CARD = id => FC.CARDS.find(c => c.id === id);
const WORDS = { uk: { nappy: 'nappy', nappies: 'nappies', cot: 'crib' }, us: { nappy: 'diaper', nappies: 'diapers', cot: 'crib' } };
let region = 'uk';
const W = k => WORDS[region][k];
const tx = s => s.replace(/\{(pro|gp|emerg|crisis|vacc)\}/g, (m, k) => FC.TOKENS[k][region === 'us' ? 1 : 0]).replace(/\{nappies\}/g, W('nappies')).replace(/\{nappy\}/g, W('nappy')).replace(/\{cot\}/g, W('cot'));

const COACH = {
  clear:   { t: 'Presents in the {cot}! Soft things near a baby’s head are a hazard. Take them out first.', src: 'NHS; Scottish Government safer sleep guide' },
  cleared: { t: 'A clear, flat {cot}. Nothing soft near baby.', src: 'NHS; Scottish Government safer sleep guide' },
  notClear:{ t: 'The {cot} is not clear yet. Take out the pillow, bumper and toys first.', src: 'NHS' },
  scoop:   { t: 'Scoop slowly: one hand under the head and neck, the other under the bottom.', src: 'pending' },
  carry:   { t: 'Walk slowly and turn gently. Baby stays calm when you do.', src: 'pending' },
  jolt:    { t: 'That was a quick turn. Slow turns keep baby calm.', src: 'pending' },
  mat:     { t: 'Baby is on the changing mat. Keep one hand on baby while you work.', src: 'pending' },
  stepDone:{ t: 'Good. Hand stays on baby.', src: 'pending' },
  changed: { t: 'Fresh {nappy}, dressed and calm. Counting wet {nappies} tells you feeding is going well.', src: 'NHS' },
  down:    { t: 'On their back, in a clear {cot}, in your room. That is safe sleep.', src: 'NHS; Scottish Government safer sleep guide' },
  hands:   { t: 'Your hands are full. Put baby down safely first.', src: '' },
  tickle1: { t: 'Week 1: newborns react little. Eye contact and a soft voice are enough.', src: 'pending' },
  tickle6: { t: 'Around week 6, social smiles can start. A smile back!', src: 'CDC developmental milestones' },
  tickle10:{ t: 'By week 10, cooing and giggles are common. Talk and sing.', src: 'CDC; AAP' },
  tickleNo:{ t: 'Baby is fussy. Comfort first, play later.', src: '' },
};

const STEPS = [
  'Unfasten the {nappy}, one hand on baby',
  'Clean baby’s bottom gently',
  'Slide a fresh {nappy} under and fasten it',
  'Dress baby and fasten the sleepsuit',
];

/* ---------- scene ---------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf2e4d4);
scene.fog = new THREE.Fog(0xf2e4d4, 7, 14);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 30);
camera.rotation.order = 'YXZ';
camera.position.set(0, 1.55, 1.2);
scene.add(camera);

const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const box = (w, h, d, c) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
function add(m, x, y, z, parent = scene) { m.position.set(x, y, z); parent.add(m); return m; }

scene.add(new THREE.HemisphereLight(0xfff8ee, 0xe3cdb4, 2.0));
const sun = new THREE.DirectionalLight(0xffe9c7, 1.2); sun.position.set(-3, 5, 2); scene.add(sun);
const lampLight = new THREE.PointLight(0xffd98a, 0, 6); lampLight.position.set(-1.9, 1.3, -1.2); scene.add(lampLight);

const ROOM = { x: 2.6, z: 2.1 };
const floorM = add(box(ROOM.x * 2, 0.1, ROOM.z * 2, 0xe3cdb4), 0, -0.05, 0);   // floor
const wallMs = [add(box(ROOM.x * 2, 2.8, 0.1, 0xf2e4d4), 0, 1.4, -ROOM.z)];                    // back wall
wallMs.push(add(box(ROOM.x * 2, 2.8, 0.1, 0xf2e4d4), 0, 1.4, ROOM.z));                     // front wall
wallMs.push(add(box(0.1, 2.8, ROOM.z * 2, 0xeedccb), -ROOM.x, 1.4, 0));                    // left wall
wallMs.push(add(box(0.1, 2.8, ROOM.z * 2, 0xeedccb), ROOM.x, 1.4, 0));                     // right wall
add(box(ROOM.x * 2, 0.1, ROOM.z * 2, 0xfaf3e9), 0, 2.85, 0);                  // ceiling
const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.02, 24), mat(0xe9c9b6)); add(rug, 0.1, 0.01, 0.3);

/* ---------- generated textures (Higgsfield image model): wall, floor, rug ---------- */
function applyTex(name, meshes, repX, repY, tint = 0xffffff) {
  const url = (window.__TEXS || {})[name]; if (!url) return;
  const img = new Image(); img.onload = () => {
    meshes.forEach(m => {
      const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
      const r = typeof repX === 'function' ? repX(m) : [repX, repY]; t.repeat.set(r[0], r[1]); t.needsUpdate = true;
      (Array.isArray(m.material) ? m.material : [m.material]).forEach(mm => { mm.map = t; mm.color.set(tint); mm.needsUpdate = true; });
    });
  }; img.src = url;
}
// box faces: only the +y/-y (floor) or the big faces get the pattern; a repeat per mesh keeps scale consistent
applyTex('floor', [floorM], ROOM.x * 2 / 1.6, ROOM.z * 2 / 1.6);
applyTex('wall', wallMs, m => [Math.max(m.geometry.parameters.width, m.geometry.parameters.depth) / 1.6, 2.8 / 1.6], 0, 0xdde6d0);
applyTex('rug', [rug], 1, 1);
// window
add(box(1.5, 1.1, 0.04, 0xd2b89c), 0, 1.55, -ROOM.z + 0.06);
const sky = add(box(1.38, 0.98, 0.04, 0xbfe0f2), 0, 1.55, -ROOM.z + 0.09);
add(box(0.04, 0.98, 0.05, 0xd2b89c), 0, 1.55, -ROOM.z + 0.1);
add(box(1.38, 0.04, 0.05, 0xd2b89c), 0, 1.55, -ROOM.z + 0.1);
add(box(0.5, 1.5, 0.06, 0xb8c9b5), -0.95, 1.5, -ROOM.z + 0.12);
add(box(0.5, 1.5, 0.06, 0xb8c9b5), 0.95, 1.5, -ROOM.z + 0.12);

// crib / cot (right-back)
const CRIB = { x: 1.55, z: -1.25, w: 1.25, d: 0.7 };
const crib = new THREE.Group(); crib.position.set(CRIB.x, 0, CRIB.z); scene.add(crib);
add(box(CRIB.w, 0.08, CRIB.d, 0xcdb393), 0, 0.42, 0, crib);                    // base frame
const mattress = add(box(CRIB.w - 0.1, 0.1, CRIB.d - 0.1, 0xffffff), 0, 0.5, 0, crib);
for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.06, 1.0, 0.06, 0xcdb393), sx * (CRIB.w / 2), 0.5, sz * (CRIB.d / 2), crib);
for (const sz of [-1, 1]) { add(box(CRIB.w, 0.06, 0.04, 0xd9c3a8), 0, 0.98, sz * (CRIB.d / 2), crib); add(box(CRIB.w, 0.06, 0.04, 0xd9c3a8), 0, 0.62, sz * (CRIB.d / 2), crib); }
for (let i = -5; i <= 5; i++) for (const sz of [-1, 1]) add(box(0.025, 0.36, 0.025, 0xe1cfb7), i * 0.11, 0.8, sz * (CRIB.d / 2), crib);
for (const sx of [-1, 1]) { add(box(0.04, 0.06, CRIB.d, 0xd9c3a8), sx * (CRIB.w / 2), 0.98, 0, crib); }
// the front rail is lowered so you can reach in
crib.children.forEach(m => { if (m.position.z > 0.3 && m.position.y > 0.55) m.visible = m.position.y < 0.6; });

// changing table (left-back)
const TABLE = { x: -1.7, z: -1.2, w: 1.2, d: 0.65, top: 0.95 };
const table = new THREE.Group(); table.position.set(TABLE.x, 0, TABLE.z); scene.add(table);
add(box(TABLE.w, 0.07, TABLE.d, 0xc99f7a), 0, TABLE.top - 0.035, 0, table);
for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.07, TABLE.top - 0.07, 0.07, 0xb98f6a), sx * (TABLE.w / 2 - 0.05), (TABLE.top - 0.07) / 2, sz * (TABLE.d / 2 - 0.05), table);
add(box(TABLE.w - 0.1, 0.05, 0.05, 0xc99f7a), 0, 0.35, 0.28, table);
const changeMat = add(box(0.9, 0.08, 0.5, 0xcfe0ee), 0, TABLE.top + 0.04, 0, table);
add(box(0.9, 0.12, 0.05, 0xcfe0ee), 0, TABLE.top + 0.08, -0.25, table);
add(box(0.22, 0.12, 0.16, 0xffffff), 0.4, 0.55, 0.0, table);                   // nappy stack
// lamp
const lamp = new THREE.Group(); lamp.position.set(-1.95, TABLE.top, -1.3); scene.add(lamp);
add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 8), mat(0xa07e62)), 0, 0.15, 0, lamp);
const shade = add(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0xf4d9a8, side: THREE.DoubleSide, emissive: 0x000000 })), 0, 0.36, 0, lamp);
// armchair + sofa (hazard props for later scenarios)
const sofa = new THREE.Group(); sofa.position.set(-0.4, 0, 1.55); scene.add(sofa);
add(box(1.7, 0.4, 0.7, 0x9cbcd9), 0, 0.2, 0, sofa); add(box(1.7, 0.45, 0.18, 0x8aabcb), 0, 0.55, 0.28, sofa);
for (const sx of [-1, 1]) add(box(0.14, 0.3, 0.7, 0x8aabcb), sx * 0.78, 0.45, 0, sofa);
// mobile
const mob = new THREE.Group(); mob.position.set(CRIB.x, 1.9, CRIB.z); scene.add(mob);
add(box(0.02, 0.5, 0.02, 0xb9977a), 0, 0.25, 0, mob);
for (let i = 0; i < 3; i++) { const a = i * 2.1; add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat([0xe6a77f, 0x9cbcd9, 0xf0cf7a][i])), Math.cos(a) * 0.28, -0.1 - i * 0.04, Math.sin(a) * 0.28, mob); }

// hazards in the cot (present at the start)
const hazards = [];
function hazard(name, mesh, x, y, z) { mesh.position.set(x, y, z); crib.add(mesh); mesh.userData = { kind: 'hazard', name }; hazards.push(mesh); return mesh; }
hazard('pillow', box(0.34, 0.1, 0.24, 0xf7efe3), -0.35, 0.6, -0.05);
hazard('toy', new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), mat(0xc96f4a)), 0.42, 0.62, 0.12);
hazard('bumper', box(0.5, 0.2, 0.06, 0xe9b9a3), 0.05, 0.62, -0.28);


/* ---------- generated 3D models (Higgsfield Rodin, optimised, see models/README.md) ---------- */
const gltf = new GLTFLoader(); gltf.setMeshoptDecoder(MeshoptDecoder);
function loadModel(name) {
  return new Promise(res => {
    const b64 = (window.__MODELS || {})[name]; if (!b64) return res(null);
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    gltf.parse(bin.buffer, '', g => res(g.scene), () => res(null));
  });
}
/* Scale to s, stand on y=0, centre on x/z. Returns a wrapper group. */
function fit(model, s, sy = 1) {
  const b = new THREE.Box3().setFromObject(model), c = b.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -b.min.y, -c.z);
  const w = new THREE.Group(); w.add(model); w.scale.set(s, s * sy, s);
  w.traverse(o => { if (o.isMesh && o.material) { o.material.roughness = 0.9; o.material.metalness = 0; } });
  return w;
}
const flat = o => o.traverse(m => { if (m.isMesh) m.material.envMapIntensity = 0; });
let lampShadeMats = [];
const hide = list => list.forEach(m => { m.visible = false; });
const ghost = m => { m.material.colorWrite = false; m.material.depthWrite = false; }; // stays as the pick target
(async () => {
  const [cribG, tableG, chairG, lampG, pillowG, bumperG, babyG] = await Promise.all(['crib', 'table', 'chair', 'lamp', 'pillow', 'bumper', 'baby'].map(loadModel));
  if (babyG) setupBaby3D(babyG);
  if (cribG) { const w = fit(cribG, 0.816); crib.add(w); crib.children.forEach(m => { if (m !== mattress && m !== w && !hazards.includes(m)) m.visible = false; }); ghost(mattress); mattress.visible = true; }
  if (tableG) { const w = fit(tableG, 0.625); table.add(w); table.children.forEach(m => { if (m !== changeMat && m !== w) m.visible = false; }); ghost(changeMat); }
  if (chairG) { const w = fit(chairG, 0.5); w.position.set(-0.4, 0, 1.55); w.rotation.y = Math.PI; scene.add(w); sofa.visible = false; }
  if (lampG) { const w = fit(lampG, 0.15); w.position.set(-2.2, TABLE.top, -1.55); scene.add(w); lamp.visible = false; lampShadeMats = []; w.traverse(m => { if (m.isMesh) lampShadeMats.push(m.material); }); lampLight.position.set(-2.1, TABLE.top + 0.3, -1.4); }
  const prox = n => hazards.find(h => h.userData.name === n);
  if (pillowG) { const w = fit(pillowG, 0.2, 0.45); prox('pillow').add(w); w.position.y = -0.05; ghost(prox('pillow')); }
  if (bumperG) { bumperG.traverse(m => { if (m.isMesh) m.material = mat(0xcfd8c4); }); const w = fit(bumperG, 0.28); prox('bumper').add(w); w.position.y = -0.1; ghost(prox('bumper')); }
})();


/* ---------- 3D baby (generated model, lying on its back) ---------- */
const SKIN = { light: [1, 1, 1], tan: [0.9, 0.78, 0.66], brown: [0.64, 0.46, 0.35], deep: [0.44, 0.3, 0.23] };
const SKINC = { light: 0xf0bfae, tan: 0xd9a888, brown: 0xa87656, deep: 0x72492f };
let b3 = null, curSkin = 'light';
function setupBaby3D(model) {
  // find the face surface (model space, before it is rotated) to hang the eyelids and mouth on
  model.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(), faceZ = (x, y) => { rc.set(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1)); const h = rc.intersectObject(model, true)[0]; return h ? h.point.z : 0.3; };
  const eyeY = 0.518, mouthY = 0.383;
  const eyeZ = [-0.117, 0.117].map(x => faceZ(x, eyeY)), mouthZ = faceZ(0, mouthY);
  // model faces +z with the head up (+y). Lie it on its back, head towards -x like the old baby.
  const rot = new THREE.Group(); rot.rotation.order = 'YXZ'; rot.rotation.set(-Math.PI / 2, Math.PI / 2, 0); rot.add(model);
  const box0 = new THREE.Box3().setFromObject(model), c0 = box0.getCenter(new THREE.Vector3());
  model.position.sub(c0);                                   // centre the model on the pivot
  const pivot = new THREE.Group(); pivot.add(rot); pivot.scale.setScalar(0.3);
  pivot.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pivot);
  rot.position.y -= bb.min.y / 0.3 + 0.04 / 0.3;            // back of the baby just under the group origin
  const lids = [-0.117, 0.117].map((x, k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), new THREE.MeshLambertMaterial({ color: SKINC.light })); m.scale.set(1.15, 0.7, 0.5); m.position.set(x, eyeY, eyeZ[k]); m.visible = false; model.add(m); return m; });
  const mouth3 = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 10), new THREE.MeshBasicMaterial({ color: 0x6b2c2c })); mouth3.scale.set(1.3, 0.9, 0.35); mouth3.position.set(0, mouthY - 0.01, mouthZ); mouth3.visible = false; model.add(mouth3);
  baby.add(pivot);
  b3 = { pivot, model, lids, mouth3, tex: null, orig: null };
  // keep the original texture to recolour from
  model.traverse(o => { if (o.isMesh && o.material.emissiveMap) b3.tex = o.material; });
  artM.visible = false;
  paintBaby3D(curSkin); showMood3D(B.mood);
}
function paintBaby3D(skin) {
  curSkin = skin; if (!b3) return;
  if (b3.tex && !b3.orig) { const im = b3.tex.emissiveMap && b3.tex.emissiveMap.image; if (im && im.width) b3.orig = im; else { setTimeout(() => paintBaby3D(curSkin), 300); } }
  const f = SKIN[skin] || SKIN.light;
  b3.lids.forEach(l => l.material.color.set(SKINC[skin] || SKINC.light));
  if (b3.tex && b3.orig) {
    const im = b3.orig, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const cx = cv.getContext('2d'); cx.drawImage(im, 0, 0);
    if (skin !== 'light') {
      const d = cx.getImageData(0, 0, cv.width, cv.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) { const r = p[i], g = p[i + 1], b = p[i + 2];
        if (r > g + 8 && r > b + 12 && r > 140) { p[i] = r * f[0]; p[i + 1] = g * f[1]; p[i + 2] = b * f[2]; } }
      cx.putImageData(d, 0, 0);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = b3.tex.emissiveMap.flipY; t.wrapS = b3.tex.emissiveMap.wrapS; t.wrapT = b3.tex.emissiveMap.wrapT;
    b3.tex.emissiveMap = t; b3.tex.needsUpdate = true;
  }
}
function showMood3D(m) {
  if (!b3) return;
  b3.lids.forEach(l => l.visible = m === 'sleep');
  b3.mouth3.visible = m === 'cry' || m === 'fuss';
  b3.mouth3.scale.set(m === 'cry' ? 1.5 : 1.0, m === 'cry' ? 1.3 : 0.6, 0.35);
}

/* ---------- baby ---------- */
const baby = new THREE.Group(); scene.add(baby);
const bodyM = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.26, 6, 12), mat(0xbcd3e8)); bodyM.rotation.z = Math.PI / 2; bodyM.position.set(0.14, 0, 0); baby.add(bodyM);
const headM = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), mat(0xf6d3bd)); headM.position.set(-0.17, 0.02, 0); baby.add(headM);
const earL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat(0xf1c6ad)); earL.position.set(-0.17, 0.0, 0.11); baby.add(earL);
const earR = earL.clone(); earR.position.z = -0.11; baby.add(earR);
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x3a2e2a });
const eyes = [0.045, -0.045].map(z => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), eyeMat); e.position.set(-0.275, 0.05, z); baby.add(e); return e; });
const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9b4a48 })); mouth.position.set(-0.275, -0.02, 0); mouth.scale.set(0.4, 0.5, 1); baby.add(mouth);
const cheeks = [0.075, -0.075].map(z => { const c = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf19c92, transparent: true, opacity: 0.55 })); c.position.set(-0.265, 0.0, z); baby.add(c); return c; });
const hands = [0.12, -0.12].map(z => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat(0xf1c6ad)); h.position.set(-0.04, 0.08, z); baby.add(h); return h; });
// Illustrated baby from the 2D game (assets/baby sheet, 4x2 expressions, seen from above), lying on the body.
const CELL = { calm: 0, smile: 1, coo: 2, fuss: 5, cry: 6, sleep: 7 };
const sheetTex = new THREE.Texture(); sheetTex.colorSpace = THREE.SRGBColorSpace; sheetTex.repeat.set(0.25, 0.5);
const artM = new THREE.Mesh(new THREE.PlaneGeometry(0.385, 0.58), new THREE.MeshBasicMaterial({ map: sheetTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
artM.rotation.order = 'YXZ'; artM.rotation.set(-Math.PI / 2, Math.PI / 2, 0); artM.position.set(0.0, 0.112, 0); baby.add(artM);
function showCell(m) { const i = CELL[m] ?? 0; sheetTex.offset.set((i % 4) * 0.25, 1 - 0.5 * (Math.floor(i / 4) + 1)); }
function loadSkin(skin) {
  paintBaby3D(skin);
  const img = new Image(); img.onload = () => { sheetTex.image = img; sheetTex.needsUpdate = true; showCell(B.mood); };
  img.src = window.__BABY_IMGS[skin] || window.__BABY_IMGS.light;
}
[headM, earL, earR, ...eyes, mouth, ...cheeks, ...hands].forEach(m => m.visible = false);
bodyM.material.colorWrite = false; bodyM.material.depthWrite = false; // kept as the pick-up target only
baby.userData = { kind: 'baby' };
[bodyM, headM].forEach(m => m.userData = { kind: 'baby' });

const B = { loc: 'crib', mood: 'calm', asleep: false, jolt: 0, step: -1, week: 1, changed: false, wiggle: 0, handsFull: false };
function setMood(m) {
  B.mood = m; showCell(m); showMood3D(m);
  const closed = m === 'sleep';
  eyes.forEach(e => e.scale.set(1, closed ? 0.12 : 1, 1));
  const shapes = { sleep: [0.4, 0.4], calm: [0.4, 0.5], fuss: [0.8, 0.5], cry: [1.5, 1.8], smile: [1.8, 0.5], coo: [0.9, 0.9] };
  const s = shapes[m] || shapes.calm; mouth.scale.set(s[0] > 1.5 && m === 'smile' ? 1.8 : 0.5, s[1], s[0] > 1 ? s[0] : 1);
  cheeks.forEach(c => c.material.opacity = m === 'cry' ? 0.95 : m === 'fuss' ? 0.75 : 0.5);
}
function placeBaby(loc) {
  B.loc = loc; B.handsFull = loc === 'arms';
  if (loc === 'crib') { baby.position.set(CRIB.x - 0.05, 0.6, CRIB.z - 0.06); baby.rotation.set(0, Math.PI / 2 * 0.0, 0); baby.rotation.y = 0; }
  if (loc === 'mat') { baby.position.set(TABLE.x, TABLE.top + 0.04, TABLE.z + 0.04); baby.rotation.set(0, 0, 0); }
}
placeBaby('crib'); setMood('fuss');

/* ---------- arms (parented to the camera) ---------- */
function makeArm(side) {
  const g = new THREE.Group();
  const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.42, 10), mat(0xb8c9b5)); fore.rotation.x = Math.PI / 2; fore.position.z = 0.0; g.add(fore);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 10), mat(0xf4ede2)); cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.22; g.add(cuff);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.08), mat(0xe8b99b)); palm.position.z = -0.29; g.add(palm);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.055), mat(0xe8b99b)); f.position.set(-0.025 + i * 0.017, 0, -0.35); g.add(f); g.userData['f' + i] = f; }
  const th = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.045), mat(0xe8b99b)); th.position.set(side * 0.045, 0, -0.29); th.rotation.y = side * 0.5; g.add(th);
  camera.add(g); return g;
}
const armL = makeArm(-1), armR = makeArm(1);
const rad = d => d * Math.PI / 180;
const POSES = {
  idle:   { l: [[-0.28, -0.36, -0.2], [-22, -10, 0]],  r: [[0.28, -0.36, -0.2], [-22, 10, 0]] },
  reach:  { l: [[-0.2, -0.22, -0.45], [-8, -6, 0]],     r: [[0.2, -0.22, -0.45], [-8, 6, 0]] },
  cradle: { l: [[-0.17, -0.34, -0.4], [-4, -14, 0]],    r: [[0.17, -0.34, -0.4], [-4, 14, 0]] },
  mat:    { l: [[-0.14, -0.3, -0.42], [-10, 0, 0]],     r: [[0.22, -0.26, -0.45], [-12, 8, 0]] },
};
const armT = { pose: 'idle', t: 0 };
function poseArm(arm, p, k, dt) {
  const tp = new THREE.Vector3(...p[0]);
  arm.position.lerp(tp, Math.min(1, dt * k));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(p[1][0]), rad(p[1][1]), rad(p[1][2]), 'YXZ'));
  arm.quaternion.slerp(q, Math.min(1, dt * k));
}

/* ---------- state, objectives ---------- */
const OBJ = [
  { id: 'clear', t: 'Clear the {cot} (3 items)', done: false },
  { id: 'pick', t: 'Pick baby up', done: false },
  { id: 'carry', t: 'Carry baby to the changing mat', done: false },
  { id: 'change', t: 'Change baby (4 steps)', done: false },
  { id: 'back', t: 'Carry baby back to the {cot}', done: false },
  { id: 'sleep', t: 'Put baby down on their back', done: false },
];
const done = id => { const o = OBJ.find(x => x.id === id); if (o && !o.done) { o.done = true; renderObj(); } };
let finished = false;

/* ---------- HUD ---------- */
const $ = id => document.getElementById(id);
function renderObj() {
  $('obj').innerHTML = OBJ.map((o, i) => '<li class="' + (o.done ? 'done' : (OBJ.findIndex(x => !x.done) === i ? 'now' : '')) + '">' + tx(o.t) + '</li>').join('');
}
let coachTimer = null;
const COACH_CARD = { clear: 'safesleep', cleared: 'sleepspace', notClear: 'safesleep', down: 'safesleep', changed: 'nappies', tickle6: 'smile', tickle10: 'talk' };
function coach(key, extra) {
  const c = COACH[key]; if (!c) return;
  const card = COACH_CARD[key] && CARD(COACH_CARD[key]);
  if (card) c.src = card.s;
  const el = $('coach');
  el.innerHTML = tx(c.t) + (extra || '') + (c.src ? '<small>Source: ' + (c.src === 'pending' ? 'to be confirmed before release' : c.src) + '</small>' : '');
  el.classList.add('on'); clearTimeout(coachTimer); coachTimer = setTimeout(() => el.classList.remove('on'), 6500);
}
let prompt = { text: '', act: null };
function setPrompt(text, act) { prompt = { text, act }; $('prompt').textContent = tx(text); $('act').style.display = act ? 'block' : 'none'; $('act').textContent = act ? tx(text) : ''; $('hint').style.opacity = act ? 1 : 0.5; }

/* ---------- interaction ---------- */
const ray = new THREE.Raycaster(); ray.far = 2.6;
function look() {
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const cands = [bodyM, headM, ...hazards.filter(h => h.visible), crib.children[1], changeMat];
  const hit = ray.intersectObjects(cands, false)[0];
  if (!hit) return null;
  const o = hit.object;
  if (o === bodyM || o === headM) return 'baby';
  if (o.userData.kind === 'hazard') return o;
  if (o === mattress) return 'crib';
  if (o === changeMat) return 'mat';
  return null;
}
function nearZone(zone) {
  const p = camera.position;
  if (zone === 'crib') return Math.hypot(p.x - CRIB.x, p.z - (CRIB.z + 0.55)) < 1.3 && p.z < CRIB.z + 1.6;
  if (zone === 'mat') return Math.hypot(p.x - TABLE.x, p.z - (TABLE.z + 0.55)) < 1.3;
  return false;
}
function lookingAtZone(zone) {
  const t = look(); if (zone === 'crib') return t === 'crib' || (t && t.userData && t.userData.kind === 'hazard') || (nearZone('crib') && camera.rotation.x < -0.15);
  if (zone === 'mat') return t === 'mat' || (nearZone('mat') && camera.rotation.x < -0.15);
  return false;
}
let busyUntil = 0;
function primary() {
  if (finished || performance.now() < busyUntil) return;
  const t = look();
  // 1. hazards
  if (t && t.userData && t.userData.kind === 'hazard') {
    if (B.handsFull) { coach('hands'); return; }
    t.visible = false; armT.pose = 'reach'; armT.t = 0.5; busyUntil = performance.now() + 350;
    if (hazards.every(h => !h.visible)) { done('clear'); coach('cleared'); } else coach('clear');
    updatePrompt(); return;
  }
  // 2. pick up
  if (t === 'baby' && !B.handsFull) {
    if (hazards.some(h => h.visible)) { coach('notClear'); return; }
    placeBaby('arms'); armT.pose = 'cradle'; setMood('calm'); B.jolt = 0; busyUntil = performance.now() + 500; done('pick'); coach('scoop'); updatePrompt(); return;
  }
  // 3. put down
  if (B.handsFull) {
    if (lookingAtZone('crib')) {
      if (hazards.some(h => h.visible)) { coach('notClear'); return; }
      if (!B.changed) { coach('carry'); }
      placeBaby('crib'); armT.pose = 'idle'; setMood('sleep'); done('back'); done('sleep'); coach('down'); busyUntil = performance.now() + 500;
      finish(); return;
    }
    if (lookingAtZone('mat') && !B.changed) {
      placeBaby('mat'); armT.pose = 'mat'; B.step = 0; done('carry'); coach('mat'); busyUntil = performance.now() + 500; updatePrompt(); return;
    }
    return;
  }
  // 4. change steps
  if (B.loc === 'mat' && B.step >= 0 && B.step < STEPS.length && (t === 'baby' || t === 'mat' || nearZone('mat'))) {
    armT.t = 0.6; B.wiggle = 0.6; B.step++; busyUntil = performance.now() + 450;
    if (B.step >= STEPS.length) { B.changed = true; done('change'); setMood('calm'); coach('changed'); } else coach('stepDone');
    updatePrompt(); return;
  }
  // 5. pick up from mat after change
  if (B.loc === 'mat' && B.changed && (t === 'baby' || nearZone('mat'))) {
    placeBaby('arms'); armT.pose = 'cradle'; busyUntil = performance.now() + 500; updatePrompt(); return;
  }
}
function tickle() {
  if (B.loc === 'crib' || B.mood === 'sleep') return;
  if (B.mood === 'fuss' || B.mood === 'cry') { coach('tickleNo'); return; }
  B.wiggle = 0.9; armT.t = 0.9;
  const wk = B.week;
  if (wk >= 10) { setMood('coo'); coach('tickle10'); } else if (wk >= 6) { setMood('smile'); coach('tickle6'); } else { setMood('calm'); coach('tickle1'); }
  setTimeout(() => { if (B.mood === 'smile' || B.mood === 'coo') setMood('calm'); }, 1800);
}
function updatePrompt() {
  const t = look();
  if (finished) { setPrompt('', null); return; }
  if (t && t.userData && t.userData.kind === 'hazard') return setPrompt('Take out the ' + t.userData.name, primary);
  if (B.handsFull) {
    if (B.changed) return lookingAtZone('crib') ? setPrompt('Put baby down on their back', primary) : setPrompt('Carry baby to the {cot}', null);
    return lookingAtZone('mat') ? setPrompt('Lay baby on the changing mat', primary) : setPrompt('Carry baby to the changing mat', null);
  }
  if (B.loc === 'mat' && B.step >= 0 && B.step < STEPS.length) return setPrompt(STEPS[B.step], primary);
  if (B.loc === 'mat' && B.changed) return setPrompt('Pick baby up', primary);
  if (t === 'baby') return setPrompt(hazards.some(h => h.visible) ? 'Clear the {cot} first' : 'Pick baby up', primary);
  return setPrompt(hazards.some(h => h.visible) ? 'Look at the pillow, toy and bumper in the {cot}' : 'Look at baby', null);
}

/* ---------- movement ---------- */
const keys = {}; let yaw = 0, pitch = -0.1, yawVel = 0, moveStick = { x: 0, y: 0 }, locked = false;
const settings = { bob: false, snap: false };
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); primary(); } if (e.code === 'KeyT') tickle(); if (settings.snap && (e.code === 'KeyQ' || e.code === 'ArrowLeft')) yaw += Math.PI / 6; if (settings.snap && (e.code === 'ArrowRight')) yaw -= Math.PI / 6; });
addEventListener('keyup', e => keys[e.code] = false);
canvas.addEventListener('click', () => { if (!('ontouchstart' in window) && !locked) canvas.requestPointerLock && canvas.requestPointerLock(); else if (locked) primary(); });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; });
document.addEventListener('mousemove', e => { if (!locked) return; if (!settings.snap) { yaw -= e.movementX * 0.0022; yawVel += -e.movementX * 0.0022 / 0.016 * 0.2; } pitch = Math.max(-1.2, Math.min(1.1, pitch - e.movementY * 0.002)); });
// touch: left half = move stick, right half = look
let touchMove = null, touchLook = null;
canvas.addEventListener('touchstart', e => { for (const t of e.changedTouches) { if (t.clientX < innerWidth * 0.45 && !touchMove) touchMove = { id: t.identifier, x: t.clientX, y: t.clientY }; else if (!touchLook) touchLook = { id: t.identifier, x: t.clientX, y: t.clientY }; } e.preventDefault(); }, { passive: false });
canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) {
  if (touchMove && t.identifier === touchMove.id) { moveStick.x = Math.max(-1, Math.min(1, (t.clientX - touchMove.x) / 50)); moveStick.y = Math.max(-1, Math.min(1, (t.clientY - touchMove.y) / 50)); }
  if (touchLook && t.identifier === touchLook.id) { const dx = t.clientX - touchLook.x, dy = t.clientY - touchLook.y; touchLook.x = t.clientX; touchLook.y = t.clientY; if (!settings.snap) { yaw -= dx * 0.005; yawVel += -dx * 0.005 / 0.016 * 0.2; } pitch = Math.max(-1.2, Math.min(1.1, pitch - dy * 0.004)); }
} e.preventDefault(); }, { passive: false });
canvas.addEventListener('touchend', e => { for (const t of e.changedTouches) { if (touchMove && t.identifier === touchMove.id) { touchMove = null; moveStick.x = moveStick.y = 0; } if (touchLook && t.identifier === touchLook.id) touchLook = null; } });

const OBST = [ // AABBs (x, z, half-w, half-d)
  [CRIB.x, CRIB.z, CRIB.w / 2 + 0.15, CRIB.d / 2 + 0.15], [TABLE.x, TABLE.z, TABLE.w / 2 + 0.15, TABLE.d / 2 + 0.15], [-0.4, 1.55, 0.95, 0.45],
];
function move(dt) {
  const spd = B.handsFull ? 1.25 : 2.1;
  let fx = 0, fz = 0;
  if (keys.KeyW || keys.ArrowUp) fz -= 1; if (keys.KeyS || keys.ArrowDown) fz += 1; if (keys.KeyA) fx -= 1; if (keys.KeyD) fx += 1;
  fx += moveStick.x; fz += moveStick.y;
  const len = Math.hypot(fx, fz); if (len > 1) { fx /= len; fz /= len; }
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const px = camera.position.x + (fx * c + fz * s) * spd * dt, pz = camera.position.z + (-fx * s + fz * c) * spd * dt;
  let nx = Math.max(-ROOM.x + 0.35, Math.min(ROOM.x - 0.35, px)), nz = Math.max(-ROOM.z + 0.35, Math.min(ROOM.z - 0.35, pz));
  for (const [ox, oz, hw, hd] of OBST) { if (Math.abs(nx - ox) < hw && Math.abs(nz - oz) < hd) { const dx = hw - Math.abs(nx - ox), dz = hd - Math.abs(nz - oz); if (dx < dz) nx = ox + Math.sign(nx - ox || 1) * hw; else nz = oz + Math.sign(nz - oz || 1) * hd; } }
  const moving = Math.hypot(nx - camera.position.x, nz - camera.position.z) > 0.0005;
  camera.position.x = nx; camera.position.z = nz;
  const bob = settings.bob && moving ? Math.sin(performance.now() / 180) * 0.015 : 0;
  camera.position.y = 1.55 + bob;
  camera.rotation.y = yaw; camera.rotation.x = pitch;
}

/* ---------- frame loop ---------- */
let last = performance.now(), time = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  move(dt);
  // carry jolt: fast turns while holding baby make them fuss (no penalty)
  yawVel *= Math.pow(0.001, dt);
  if (B.handsFull) {
    B.jolt = Math.max(0, B.jolt + (Math.abs(yawVel) > 1.6 ? dt * 1.2 : -dt * 0.5));
    if (B.jolt > 1 && B.mood !== 'fuss') { setMood('fuss'); coach('jolt'); }
    if (B.jolt < 0.2 && B.mood === 'fuss') { setMood('calm'); coach('carry'); }
  }
  // baby follows the camera while carried
  if (B.handsFull) {
    const target = new THREE.Vector3(0, -0.42, -0.5); camera.localToWorld(target);
    baby.position.lerp(target, Math.min(1, dt * 10));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw + Math.PI / 2 + 0, rad(-8) + Math.sin(time * 2) * 0.03, 'YXZ'));
    baby.quaternion.slerp(q, Math.min(1, dt * 10));
  } else if (B.loc === 'crib') { baby.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)), dt * 6); }
  // breathing / wiggle
  const sc = 1 + Math.sin(time * 2.2) * 0.012 + (B.mood === 'cry' ? Math.sin(time * 14) * 0.015 : 0) + (B.mood === 'fuss' ? Math.sin(time * 6) * 0.01 : 0);
  bodyM.scale.set(1, sc, sc);
  if (B.wiggle > 0) { B.wiggle -= dt; hands.forEach((h, i) => { h.position.y = 0.08 + Math.sin(time * 18 + i * 2) * 0.03; }); } else hands.forEach(h => h.position.y = 0.08);
  if (b3) { const br = 1 + Math.sin(time * (B.mood === 'cry' ? 9 : B.mood === 'sleep' ? 1.6 : 2.4)) * (B.mood === 'cry' ? 0.03 : 0.012); b3.pivot.scale.set(0.3 * br, 0.3 * br, 0.3);
    if (B.mood === 'cry' || B.mood === 'fuss') b3.pivot.rotation.x = Math.sin(time * 11) * 0.04; else b3.pivot.rotation.x = 0; }
  if (B.mood === 'fuss' && !B.handsFull && B.loc !== 'crib') { baby.rotation.y += Math.sin(time * 8) * 0.0015; }
  // arms
  if (armT.t > 0) armT.t -= dt;
  const P = POSES[armT.pose] || POSES.idle;
  const work = armT.t > 0 ? Math.sin(time * 22) * 0.02 : 0;
  poseArm(armL, P.l, 9, dt); poseArm(armR, [[P.r[0][0], P.r[0][1] + work, P.r[0][2] + work], P.r[1]], 9, dt);
  mob.rotation.y += dt * 0.4;
  // night lamp: a soft glow, brighter once baby is asleep
  { const target = B.mood === 'sleep' ? 1.3 : 0.45; lampLight.intensity += (target - lampLight.intensity) * Math.min(1, dt * 2);
    lampShadeMats.forEach(m => { if (m.emissive) { m.emissive.set(0xffc77a); m.emissiveIntensity = lampLight.intensity * 0.25; } }); }
  updatePrompt();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function finish() {
  finished = true; setPrompt('', null);
  const o = $('end'); o.style.display = 'flex';
  o.querySelector('.sheet').innerHTML = tx('<div class="kicker">Loop complete</div><h2>Safe sleep, practised</h2>' +
    '<ul><li>You cleared the {cot}: nothing soft near baby.</li><li>You carried and changed baby with a hand on them.</li><li>You put baby down on their back, in a clear {cot}, in your room.</li></ul>' +
    '<p class="muted">Educational prototype, not medical advice. Handling steps are pending clinical review. Sources: NHS; Scottish Government safer sleep guide.</p>' +
    '<button id="again" class="btn">Play again</button>');
  $('again').onclick = () => location.reload();
}

/* ---------- wiring ---------- */
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
$('act').addEventListener('click', e => { e.stopPropagation(); primary(); });
$('act').addEventListener('touchstart', e => { e.stopPropagation(); }, { passive: true });
$('playBtn').onclick = e => { e.stopPropagation(); tickle(); };
document.querySelectorAll('[data-week]').forEach(b => b.onclick = e => { e.stopPropagation(); B.week = +b.dataset.week; document.querySelectorAll('[data-week]').forEach(x => x.classList.toggle('on', x === b)); });
$('optBob').onchange = e => settings.bob = e.target.checked;
$('optSnap').onchange = e => settings.snap = e.target.checked;
$('optSkin').onchange = e => loadSkin(e.target.value);
$('optRegion').onchange = e => { region = e.target.value; renderObj(); };
$('menuBtn').onclick = e => { e.stopPropagation(); const m = $('menu'); const o = m.classList.toggle('open'); $('menuBtn').setAttribute('aria-expanded', o); };
loadSkin('light'); showCell('calm');
$('start').onclick = () => { $('intro').style.display = 'none'; coach('clear'); };
renderObj(); setPrompt('', null);
window.__F3 = { B, hazards, get finished() { return finished; }, camera, primary, tickle, look, get yaw() { return yaw; }, set yaw(v) { yaw = v; }, set pitch(v) { pitch = v; }, get OBJ() { return OBJ; }, nearZone, CRIB, TABLE, STEPS, setMood, placeBaby, get armPose() { return armT.pose; } };
requestAnimationFrame(frame);
