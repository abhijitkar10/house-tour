// Walkthrough of Tower 1 Flat A: builds the flat from plan.js and drives a first-person camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { M, boxGeo, setAniso } from './materials.js';
import { F, WATER } from './furniture.js';
import * as P from './plan.js';
import { buildCity } from './city.js';

const { PX, ORIGIN, H, DOOR_H } = P;
const wx = (px) => (px - ORIGIN[0]) * PX;
const wz = (py) => (py - ORIGIN[1]) * PX;
const rw = (r) => [wx(r[0]), wz(r[1]), wx(r[2]), wz(r[3])];
const FLOOR_Y = -48.8;                        // ground level, below the flat
const $ = (id) => document.getElementById(id);

// ---------- renderer / scene ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.72;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;           // static scene: redraw shadows only when something is added
setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcdd6de, 250, 3200);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 6000);

const manager = THREE.DefaultLoadingManager;
manager.onProgress = (_u, done, total) => {
  $('load-bar').style.width = `${Math.round((done / total) * 100)}%`;
  $('load-count').textContent = `${done} of ${total} files`;
};
let ready = false;
manager.onLoad = () => { // loaded: the overlay turns into the choice of scroll tour or walking
  renderer.shadowMap.needsUpdate = true; perf.start = performance.now();
  if (ready) return;
  ready = true;
  $('load-title').textContent = 'How do you want to look around?';
  $('load-count').hidden = true; $('load-bar').parentElement.hidden = true;
  for (const b of $('start').children) b.disabled = false;
  $('start-scroll').focus();
};
const perf = { start: 0, frames: 0, ms: 0, stage: 0 };

new THREE.TextureLoader().load('assets/hdri/sky_6k.jpg', (t) => {
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
});
// Binary assets ship as base64 .txt (see tools/pack_for_web.py); counted by the loading manager.
const loadPacked = (url) => {
  manager.itemStart(url);
  return fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(r.status))).then((s) => {
    const bin = atob(s), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }).finally(() => manager.itemEnd(url));
};

loadPacked('assets/hdri/sky_1k.hdr.txt').then((buf) => {
  const d = new RGBELoader().parse(buf);
  const t = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type);
  Object.assign(t, { colorSpace: THREE.LinearSRGBColorSpace, flipY: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(t).texture;
  t.dispose(); pmrem.dispose();
});
scene.environmentIntensity = 0.45;

// ---------- static building ----------
const colliders = [];                 // XZ boxes the player can't enter
const floorMeshes = [];               // click-to-walk targets
const spinners = [];                  // ceiling fan rotors (userData.speed 0..1)
const gaps = [];                      // door, arch and slider openings: under a lintel

// Things you can switch: wardrobes, doors, curtains, TVs, fans and each room's lights. set(k) takes 0..1 (eased) and
// the loop moves k toward `on`. pickables = their meshes plus the walls, so you can't aim through a wall.
const controls = [], pickables = [];
function control(roots, on, set, say, speed = 2, shadow = false) {
  const c = { roots, on, k: on ? 1 : 0, set, say, speed, shadow };
  set(c.k);
  roots.forEach((r) => { r.userData.control = c; pickables.push(r); });
  controls.push(c);
  return c;
}

// Light switches: one per false-ceiling room, plus one for each light outside those rooms.
const inRect = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
const zones = [];
function zone(at, r) {
  const z = { at, r, lights: [], mat: M('lightEmit').clone() };
  z.c = control([], true, (k) => {
    z.mat.emissiveIntensity = 2.2 * k;
    z.lights.forEach((l) => (l.intensity = l.userData.base * k));
  }, (c) => (c.on ? 'Switch the lights off' : 'Switch the lights on'), 3);
  zones.push(z);
  return z;
}
P.CEILINGS.forEach((r) => zone([(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], r));
// the room's switch, else the nearest stand-alone light within `near` plan px (any: rooms count too)
function zoneAt([x, y], near = Infinity, any = false) {
  const room = zones.find((z) => z.r && inRect(z.r, x, y));
  if (room) return room;
  let best = null;
  for (const z of zones) {
    const d = Math.hypot(z.at[0] - x, z.at[1] - y);
    if ((any || !z.r) && d < near) { near = d; best = z; }
  }
  return best;
}

// A door swings between shut (across its opening) and open (along `dir`); shut, it blocks the opening.
function door(leaf, o, box, alongX) {
  const [hx, hy] = o.hinge, cx = (o.r[0] + o.r[2]) / 2, cy = (o.r[1] + o.r[3]) / 2;
  const shut = alongX ? Math.atan2(0, Math.sign(cx - hx)) : Math.atan2(-Math.sign(cy - hy), 0);
  const open = Math.atan2(-o.dir[1], o.dir[0]), swing = Math.atan2(Math.sin(open - shut), Math.cos(open - shut));
  const c = control([leaf], true, (k) => {
    leaf.rotation.y = shut + swing * k;
    const i = colliders.indexOf(box);
    if (k < 0.02 && i < 0) colliders.push(box);
    else if (k >= 0.02 && i >= 0) colliders.splice(i, 1);
  }, (c) => (!c.on ? 'Open the door' : c.canClose() ? 'Close the door' : 'Step out of the doorway to close it'), 1.4, true);
  c.canClose = () => !(player.x > box.x0 - player.r && player.x < box.x1 + player.r && player.z > box.z0 - player.r && player.z < box.z1 + player.r);
}

function box(x0, y0, z0, x1, y1, z1, mat, { solid = false, shadow = true } = {}) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  if (w < 0.002 || h < 0.002 || d < 0.002) return null;
  const m = new THREE.Mesh(boxGeo(w, h, d), typeof mat === 'string' ? M(mat) : mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  m.castShadow = shadow; m.receiveShadow = true;
  scene.add(m);
  if (solid) colliders.push({ x0, z0, x1, z1 });
  return m;
}
const pbox = (r, y0, y1, mat, opt) => { const [x0, z0, x1, z1] = rw(r); return box(x0, y0, z0, x1, y1, z1, mat, opt); };

// Horizontal plane with world-aligned UVs, so tiles line up across rooms.
function plane([x0, z0, x1, z1], y, mat, walkable = true) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), -pos.getZ(i));
  const m = new THREE.Mesh(g, M(mat));
  m.receiveShadow = true;
  scene.add(m);
  if (walkable) floorMeshes.push(m);
  return m;
}

// floors
const FLAT = [116, 11, 572, 778];
plane(rw(FLAT), 0, 'floorTile');
P.FLOORS.forEach((f) => plane(rw(f.r), 0.004, f.mat));
P.BATHS.forEach((r) => plane(rw(r), 0.004, 'porcelainFloor'));

// walls
P.WALLS.forEach((r) => { const m = pbox(r, 0, H, 'paint', { solid: true }); if (m) pickables.push(m); });

// ceiling slab + slab edge
pbox(FLAT, H, H + 0.25, 'ceiling');
pbox(FLAT, -0.25, -0.001, 'paint', { shadow: false });

// accent walls: a thin paint skin over the wall face
P.ACCENTS.forEach((a) => pbox(a.r, 0, H, a.mat, { shadow: false }));

// false ceilings: gypsum band round the room, centre open to the slab, profile-light loop set into the band
const FC_Y = H - 0.3, FC_BAND = 0.6, PROFILE = 0.035;
// four boxes framing a rectangle, `b` wide, inside its edge
const rectFrame = (x0, z0, x1, z1, b) => [[x0, z0, x1, z0 + b], [x0, z1 - b, x1, z1], [x0, z0 + b, x0 + b, z1 - b], [x1 - b, z0 + b, x1, z1 - b]];
P.CEILINGS.forEach((r, i) => {
  const [x0, z0, x1, z1] = rw(r), m = FC_BAND / 2 - PROFILE / 2;
  rectFrame(x0, z0, x1, z1, FC_BAND).forEach(([a, c, d, e]) => box(a, FC_Y, c, d, H, e, 'ceiling', { shadow: false }));
  rectFrame(x0 + m, z0 + m, x1 - m, z1 - m, PROFILE).forEach(([a, c, d, e]) => box(a, FC_Y - 0.004, c, d, FC_Y + 0.001, e, zones[i].mat, { shadow: false }));
});

// openings
const frameMat = 'blackMetal';
function glazing(x0, z0, x1, z1, y0, y1, kind) {
  const alongX = x1 - x0 >= z1 - z0;
  const len = alongX ? x1 - x0 : z1 - z0;
  const mid = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
  const f = 0.05, t = 0.06;
  // frame piece along the opening at offset a..b (along) and y range
  const piece = (a, b, ya, yb, mat = frameMat, th = t) => alongX
    ? box(x0 + a, ya, mid - th / 2, x0 + b, yb, mid + th / 2, mat, { shadow: mat !== 'glass' })
    : box(mid - th / 2, ya, z0 + a, mid + th / 2, yb, z0 + b, mat, { shadow: mat !== 'glass' });
  if (kind === 'grill') {
    piece(0, len, y1 - f, y1); piece(0, len, y0, y0 + f);
    for (let a = 0.06; a < len - 0.03; a += 0.11) piece(a, a + 0.016, y0, y1, frameMat, 0.016);
    return;
  }
  piece(0, f, y0, y1); piece(len - f, len, y0, y1);       // jambs
  piece(0, len, y1 - f, y1); piece(0, len, y0, y0 + f);   // head, sill rail
  const panes = kind === 'slider' ? 2 : len > 1.3 ? 3 : len > 0.8 ? 2 : 1;
  for (let i = 1; i < panes; i++) { const a = (len / panes) * i; piece(a - 0.025, a + 0.025, y0, y1); }
  if (kind === 'slider') {
    // left half slid open behind the right half: glass only on one half, the other half is walkable
    piece(len / 2, len - f, y0 + f, y1 - f, 'glass', 0.012);
    const [cx0, cz0, cx1, cz1] = alongX ? [x0 + len / 2, z0, x1, z1] : [x0, z0 + len / 2, x1, z1];
    colliders.push({ x0: cx0, z0: cz0, x1: cx1, z1: cz1 });
    piece(len / 2 - 0.03, len - f, y0 + f, y1 - f, 'glass', 0.012).position[alongX ? 'z' : 'x'] += 0.05;
  } else {
    piece(f, len - f, y0 + f, y1 - f, 'glass', 0.012);
  }
}

for (const o of P.OPENINGS) {
  const [x0, z0, x1, z1] = rw(o.r);
  const alongX = x1 - x0 >= z1 - z0;
  const head = o.type === 'slider' ? 2.25 : DOOR_H;
  box(x0, head, z0, x1, H, z1, 'paint');                                   // lintel
  if (['window', 'vent', 'grill'].includes(o.type)) {
    const sill = o.sill ?? { window: 0.9, vent: 1.6, grill: 1.0 }[o.type];
    box(x0, 0, z0, x1, sill, z1, 'paint', { solid: true });
    glazing(x0, z0, x1, z1, sill, head, o.type);
    colliders.push({ x0, z0, x1, z1 });
  } else if (o.type === 'slider') {
    glazing(x0, z0, x1, z1, 0, head, 'slider');
  } else if (o.type === 'door' || o.type === 'main') {
    const len = (alongX ? x1 - x0 : z1 - z0) - 0.03;
    const bath = P.BATHS.some((b) => o.r[0] >= b[0] - 6 && o.r[2] <= b[2] + 6 && o.r[1] >= b[1] - 6 && o.r[3] <= b[3] + 6);
    const leaf = F.doorLeaf({ w: len, h: DOOR_H - 0.01, style: o.type === 'main' ? 'main' : bath ? 'bath' : 'flush' });
    leaf.position.set(wx(o.hinge[0]), 0.005, wz(o.hinge[1]));
    scene.add(leaf);
    if (o.type === 'main') { leaf.rotation.y = Math.atan2(-o.dir[1], o.dir[0]); colliders.push({ x0, z0, x1, z1 }); }
    else door(leaf, o, { x0, z0, x1, z1 }, alongX);
  }
  if (!['window', 'vent', 'grill'].includes(o.type)) gaps.push([x0, z0, x1, z1]);
}

// bathroom wall tiles, floor to ceiling on the inside faces: below each vent's sill and above every opening's head
for (const r of P.BATHS) {
  const [x0, z0, x1, z1] = rw(r);
  const T = 0.012, TH = H;
  const edges = [
    { alongX: true, at: z0, inset: +T, a: x0, b: x1 }, { alongX: true, at: z1, inset: -T, a: x0, b: x1 },
    { alongX: false, at: x0, inset: +T, a: z0, b: z1 }, { alongX: false, at: x1, inset: -T, a: z0, b: z1 },
  ];
  for (const e of edges) {
    const cuts = [];
    for (const o of P.OPENINGS) {
      const [ox0, oz0, ox1, oz1] = rw(o.r);
      const [lo, hi, c0, c1] = e.alongX ? [ox0, ox1, oz0, oz1] : [oz0, oz1, ox0, ox1];
      if (c0 - 0.05 <= e.at && c1 + 0.05 >= e.at && hi > e.a && lo < e.b) {
        const sill = { window: 0.9, vent: 1.6, grill: 1.0 }[o.type] ?? 0;
        cuts.push([Math.max(lo, e.a), Math.min(hi, e.b), o.sill ?? sill, o.type === 'slider' ? 2.25 : DOOR_H]);
      }
    }
    cuts.sort((p, q) => p[0] - q[0]);
    const segs = []; let cur = e.a;
    for (const [lo, hi, sill, head] of cuts) {
      if (lo > cur) segs.push([cur, lo, 0, TH]);
      if (sill > 0) segs.push([lo, hi, 0, sill]);
      segs.push([lo, hi, head, TH]);
      cur = Math.max(cur, hi);
    }
    if (cur < e.b) segs.push([cur, e.b, 0, TH]);
    for (const [lo, hi, ya, yb] of segs) {
      const p = e.at, q = e.at + e.inset;
      if (e.alongX) box(lo, ya, Math.min(p, q), hi, yb, Math.max(p, q), 'porcelainWall', { shadow: false });
      else box(Math.min(p, q), ya, lo, Math.max(p, q), yb, hi, 'porcelainWall', { shadow: false });
    }
  }
}

// balconies + sky garden
for (const o of P.OUTDOOR) {
  const r = rw(o.r);
  const inside = o.r[2] <= FLAT[2];
  plane(r, inside ? 0.004 : -0.02, o.mat);
  if (!inside) box(r[0], -0.27, r[1], r[2], -0.02, r[3], 'paint', { shadow: false });
  const top = o.ceiling * H + (o.ceiling - 1) * 0.25;
  if (!inside) box(r[0], top, r[1], r[2], top + 0.25, r[3], 'ceiling');
  for (const side of o.rails) {
    const [x0, z0, x1, z1] = r;
    const horiz = side === 'top' || side === 'bottom';
    const rail = F.railingGlass({ l: horiz ? x1 - x0 : z1 - z0 });
    if (horiz) rail.position.set((x0 + x1) / 2, 0, side === 'top' ? z0 + 0.03 : z1 - 0.03);
    else { rail.position.set(side === 'left' ? x0 + 0.03 : x1 - 0.03, 0, (z0 + z1) / 2); rail.rotation.y = Math.PI / 2; }
    scene.add(rail);
    const [cx, cz] = [rail.position.x, rail.position.z];
    colliders.push(side === 'top' || side === 'bottom'
      ? { x0, z0: cz - 0.05, x1, z1: cz + 0.05 } : { x0: cx - 0.05, z0, x1: cx + 0.05, z1 });
  }
}

// ---------- the tower around the flat + the city below ----------
function facadeTexture(cols, rows, w, h) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#d9d3c7'; g.fillRect(0, 0, 512, 512);
  const cw = 512 / cols, ch = 512 / rows;
  for (let y = 0; y < rows; y++) {
    g.fillStyle = '#c9c2b4'; g.fillRect(0, y * ch + ch * 0.86, 512, ch * 0.08);
    for (let x = 0; x < cols; x++) {
      g.fillStyle = Math.random() < 0.12 ? '#9fa9b0' : '#47535c';
      g.fillRect(x * cw + cw * 0.18, y * ch + ch * 0.18, cw * 0.64, ch * 0.55);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (w) t.repeat.set(1 / w, 1 / h);
  t.anisotropy = 8;
  return t;
}
const towerMat = new THREE.MeshStandardMaterial({ map: facadeTexture(8, 16, 24, 48), roughness: 0.85 });
const [fx0, fz0, fx1, fz1] = rw(FLAT);
box(fx0, FLOOR_Y, fz0, fx1, -0.25, fz1, towerMat, { shadow: false });
// tower heights from the developer's listing; storey height from the floors below the flat, + 1.2 m parapet
const STOREY = -FLOOR_Y / 16, T1_TOP = FLOOR_Y + 25 * STOREY + 1.2, T2_TOP = FLOOR_Y + 24 * STOREY + 1.2;
box(fx0, H + 0.25, fz0, fx1, T1_TOP, fz1, towerMat);
box(wx(572), H + 0.5, wz(12), wx(630), T1_TOP, wz(150), towerMat);
box(wx(572), 2 * H + 0.5, wz(183), wx(630), T1_TOP, wz(350), towerMat);
// rest of Tower 1: lift core / corridor to the north-west and flat B to the south-west
box(wx(-900), FLOOR_Y, wz(-60), wx(116), T1_TOP, wz(300), towerMat);
box(wx(-700), FLOOR_Y, wz(350), wx(-120), T1_TOP, wz(790), towerMat);
// Tower 2: position approximate (same plot, to the south-west)
box(-62, FLOOR_Y, 34, -36, T2_TOP, 62, towerMat);
// paved compound (driveway + podium) under the towers
box(-60, FLOOR_Y, -40, 40, FLOOR_Y + 0.05, 80, new THREE.MeshStandardMaterial({ color: 0xa9a59c, roughness: 0.95 }), { shadow: false });

const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x7d8770, roughness: 1 }));
ground.position.y = FLOOR_Y;
scene.add(ground);

// The neighbourhood within 1.8 km (see js/city.js); random filler blocks beyond it for the skyline.
manager.itemStart('assets/city/city.json');
fetch('assets/city/city.json').then((r) => r.json())
  .then((d) => buildCity(scene, d, FLOOR_Y, facadeTexture(4, 4)))
  .catch((e) => console.warn('city data', e))
  .finally(() => manager.itemEnd('assets/city/city.json'));

(function filler() {
  const rnd = mulberry32(7);
  const N = 260;
  const mat = new THREE.MeshStandardMaterial({ map: facadeTexture(6, 14), roughness: 0.8 });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  const tints = ['#ffffff', '#efe9df', '#e2e6ea', '#f3ede2', '#d8dcd6'];
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2, r = 1950 + rnd() * 2200;
    p.set(Math.cos(a) * r, FLOOR_Y, Math.sin(a) * r);
    const tall = rnd() < 0.3;
    s.set(18 + rnd() * 28, tall ? 45 + rnd() * 40 : 12 + rnd() * 25, 18 + rnd() * 28);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI);
    mesh.setMatrixAt(i, m.compose(p, q, s));
    mesh.setColorAt(i, col.set(tints[i % tints.length]));
  }
  scene.add(mesh);
})();
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- lights ----------
const centre = new THREE.Vector3(wx(344), 0, wz(394));
const sun = new THREE.DirectionalLight(0xfff0dc, 3.0);
sun.position.copy(centre).add(new THREE.Vector3(-24, 17, 13));   // west-south-west, mid afternoon
sun.target.position.copy(centre);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 80 });
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xe3ebf2, 0x8a7d6c, 0.35));
for (const [px, py, k] of P.LIGHTS) {
  const l = new THREE.PointLight(0xffd7a8, k * 1.5, 9, 2);
  l.position.set(wx(px), FC_Y - 0.3, wz(py));
  l.userData.base = l.intensity;
  (zoneAt([px, py], 40) || zone([px, py])).lights.push(l);
  scene.add(l);
}

// ---------- furniture ----------
const shell = colliders.slice();      // walls, windows, rails: what the third-person camera can't pass

let tvTex;
function tvPicture() { // what the TVs show: dusk over the hills
  const c = document.createElement('canvas'); c.width = 512; c.height = 288;
  const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 288);
  sky.addColorStop(0, '#2b4a6f'); sky.addColorStop(0.55, '#e8a87c'); sky.addColorStop(1, '#f6d6a8');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 288);
  g.fillStyle = '#fff4d6'; g.beginPath(); g.arc(330, 170, 26, 0, Math.PI * 2); g.fill();
  [['#5b6b7a', 190, 0.012], ['#3c4a57', 215, 0.02], ['#25313b', 245, 0.03]].forEach(([col, y, f], i) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, 288);
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, y + Math.sin(x * f + i * 2) * 14);
    g.lineTo(512, 288); g.fill();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function fan(root, rotor) {
  spinners.push(rotor);
  control([root], true, (k) => (rotor.userData.speed = k), (c) => (c.on ? 'Switch the fan off' : 'Switch the fan on'), 0.5);
}
// hook a built item up to its switch
function wire(it, g) {
  const u = g.userData;
  if (u.rotor) fan(g, u.rotor);
  else if (it.b === 'wardrobe') control([g], true, u.set, (c) => (c.on ? 'Close the wardrobe' : 'Open the wardrobe'), 1.5, true);
  else if (it.b === 'curtains') control([g], true, u.set, (c) => (c.on ? 'Draw the curtains' : 'Open the curtains'), 1, true);
  else if (it.b === 'tv') {
    const pic = u.picture;
    pic.material.map = tvTex ??= tvPicture();
    pic.material.color.setScalar(1.6);   // offsets the exposure, so the picture reads as lit
    control([g], false, (k) => { pic.visible = k > 0.01; pic.material.opacity = k; }, (c) => (c.on ? 'Turn the TV off' : 'Turn the TV on'), 4);
  } else if (it.b === 'shower') {
    control([g], false, (k) => (u.rain.visible = k > 0.02), (c) => (c.on ? 'Turn the shower off' : 'Turn the shower on'), 4);
  } else if (u.hob) {
    control([u.hob], false, (k) => (u.flames.visible = k > 0.02), (c) => (c.on ? 'Turn the hob off' : 'Light the hob'), 4);
  } else if (['ceilingLight', 'pendant', 'tableLamp'].includes(it.b)) {
    const z = zoneAt(it.at, 40) || zone(it.at), emit = M('lightEmit');
    g.traverse((o) => { if (o.material === emit) o.material = z.mat; });
    z.c.roots.push(g); u.control = z.c; pickables.push(g);
  }
  const spot = useSpot(it, g);
  if (spot) usable(g, spot);
}
// Things the person can use. For where you aimed (in the thing's own frame) each gives a spot: sit (y: seat top),
// lie (y: mattress top) or wash; where the hips go (the feet, washing); which way to face (0: the thing's front);
// and places to stand before and after, tried in order until one is clear.
function useSpot(it, g) {
  const o = it.o || {};
  if (it.b === 'wc') return () => ({ kind: 'sit', y: 0.49, x: 0, z: -0.08, exits: [[0, 0.6]] });
  if (it.b === 'vanity') return () => ({ kind: 'wash', x: 0, z: 0.48, face: Math.PI, exits: [[0, 0.5]], water: g.userData.water });
  if (it.b === 'sofa' || it.b === 'armchair') {
    const one = it.b === 'armchair', w = o.w ?? (one ? 0.85 : 2.2), d = o.d ?? (one ? 0.85 : 0.95);
    const n = one ? 1 : w >= 1.8 ? 3 : w >= 1.3 ? 2 : 1, aw = w < 1.2 ? 0.13 : 0.17, cw = (w - 2 * aw) / n;
    return (p) => {
      const x = -w / 2 + aw + cw * (Math.max(0, Math.min(n - 1, Math.floor((p.x + w / 2 - aw) / cw))) + 0.5);
      return { kind: 'sit', y: 0.43, x, z: -d / 2 + 0.44, exits: [[x, d / 2 + 0.35]] };
    };
  }
  if (it.b === 'bed') {
    const w = o.w ?? 1.8, l = o.l ?? 2.05, z = -l / 2 + 0.1 + 0.935; // hips, with the head on the pillows
    return (p) => {
      const sd = p.x < 0 ? -1 : 1, x = w >= 1.2 ? (sd * (w - 0.04)) / 4 : 0, e = w / 2 + 0.35;
      return { kind: 'lie', y: 0.6, x, z, exits: [[sd * e, z], [-sd * e, z], [x, l / 2 + 0.4]], aside: g.userData.cushions };
    };
  }
  return null;
}
// a chair model: the seat is the first thing straight down from above its middle, below 0.7 m
function chairSpot(holder) {
  const rc = new THREE.Raycaster(holder.localToWorld(new THREE.Vector3(0, 1.5, 0.03)), new THREE.Vector3(0, -1, 0));
  const y = rc.intersectObject(holder, true).map((h) => h.point.y).find((v) => v < 0.7) ?? 0.45;
  return () => ({ kind: 'sit', y, x: 0, z: -0.06, exits: [[0, 0.6], [0, -0.6], [0.55, 0], [-0.55, 0]] });
}
const SAY = { sit: 'Sit down', lie: 'Lie down', wash: 'Wash your hands' };
function usable(root, spot) {
  root.userData.control = {
    use: (hit) => {
      const s = spot(root.worldToLocal(hit.clone())), v = new THREE.Vector3();
      const w = ([x, z]) => (v.set(x, 0, z), root.localToWorld(v), [v.x, v.z]); // things only turn about y
      const [x, z] = w([s.x, s.z]), [ex, ez] = s.exits.map(w).find(([a, b]) => !blocked(a, b)) ?? w(s.exits[0]);
      return { ...s, x, z, ex, ez, face: root.rotation.y + (s.face || 0) };
    },
    say: () => SAY[spot({ x: 0, y: 0, z: 0 }).kind],
  };
  pickables.push(root);
}
const CEIL_BUILDERS = new Set(['ceilingLight', 'pendant', 'ceilingFan', 'upperCabinets', 'chimney', 'shower']);
const SOLID_B = new Set(['bed', 'nightstand', 'wardrobe', 'tvUnit', 'sofa', 'armchair', 'coffeeTable', 'diningTable', 'sideboard',
  'counterRun', 'fridge', 'washingMachine', 'wc', 'vanity', 'shoeCabinet', 'mandir', 'planterBox']);
const SOLID_G = new Set([
  'planter_box_01', 'planter_box_02', 'potted_plant_01', 'potted_plant_02', 'gallinera_chair']);

function footprint(obj, shrink = 0.04) {
  const doors = obj.userData.doors;   // open wardrobe doors don't count
  if (doors) obj.remove(doors);
  const b = new THREE.Box3().setFromObject(obj);
  if (doors) obj.add(doors);
  colliders.push({ x0: b.min.x + shrink, z0: b.min.z + shrink, x1: b.max.x - shrink, z1: b.max.z - shrink });
}
function put(obj, it) {
  obj.position.set(wx(it.at[0]), obj.position.y + (it.y || 0), wz(it.at[1]));
  obj.rotation.y = ((it.rot || 0) * Math.PI) / 180;
  scene.add(obj);
  obj.updateMatrixWorld(true);
}

const gltf = new GLTFLoader();
const glbCache = {};
const loadGLB = (id) => (glbCache[id] ??= new Promise((res) => {
  const url = `assets/models/${id}/${id}.glb.txt`;
  manager.itemStart(url); // held open until parse ends, so the textures it queues count before onLoad
  const done = (v) => { res(v); manager.itemEnd(url); };
  loadPacked(url).then((buf) => gltf.parse(buf, `assets/models/${id}/`, (g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    done({ scene: g.scene, box: new THREE.Box3().setFromObject(g.scene) });
  }, () => done(null))).catch(() => done(null));
}));

for (const it of P.FURNITURE) {
  if (it.b) {
    if (!F[it.b]) { console.warn('no builder', it.b); continue; }
    const g = F[it.b]({ ...(CEIL_BUILDERS.has(it.b) ? { h: H } : {}), ...(it.o || {}) });
    put(g, it);
    if (SOLID_B.has(it.b)) footprint(g);
    wire(it, g);
  } else {
    loadGLB(it.glb).then((src) => {
      if (!src) return;
      const c = src.box.getCenter(new THREE.Vector3());
      const inner = src.scene.clone(true);
      if (it.tint) inner.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(it.tint)); } });
      const y = it.ceil ? H - src.box.max.y : it.wall ? -c.y : -src.box.min.y;
      inner.position.set(-c.x, y, -c.z);
      const holder = new THREE.Group(); holder.add(inner);
      put(holder, it);
      if (SOLID_G.has(it.glb)) footprint(holder);
      if (it.glb === 'dining_chair_02' || it.glb === 'gallinera_chair') usable(holder, chairSpot(holder));
      if (it.glb === 'ceiling_fan') fan(holder, holder);
      renderer.shadowMap.needsUpdate = true;
    });
  }
}

// Mirrors. Each is a planar reflection, which costs a second render of the scene, so only the nearest one in view
// that you're in front of (within 4.5 m) reflects; the rest show their plain pane. The person is drawn in it even in
// first person, so you can see yourself.
const mirrors = [];
scene.traverse((o) => { if (o.userData.mirror) mirrors.push(o); });
for (const m of mirrors) {
  const draw = m.onBeforeRender;
  m.onBeforeRender = (r, s, c, ...a) => {
    if (s.overrideMaterial) return; // the AO pass's normals-only render: the reflection is already drawn
    const v = person.visible; person.visible = !scrolling; draw(r, s, c, ...a); person.visible = v;
  };
}
const mp = new THREE.Vector3(), mn = new THREE.Vector3(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
function updateMirrors() {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let best = null, bd = 4.5;
  for (const m of mirrors) {
    m.visible = true; // for the frustum test; settled below
    m.getWorldPosition(mp); m.getWorldDirection(mn);
    const dx = camera.position.x - mp.x, dz = camera.position.z - mp.z, d = Math.hypot(dx, dz);
    if (d < bd && dx * mn.x + dz * mn.z > 0.05 * d && frustum.intersectsObject(m)) { best = m; bd = d; }
    m.visible = false;
  }
  if (best) best.visible = true;
}

// ---------- post-processing ----------
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
composer.setPixelRatio(renderer.getPixelRatio());
composer.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1, scale: 1.1 });
ao.blendIntensity = 0.9;
composer.addPass(ao);
composer.addPass(new OutputPass());

// ---------- walking: a 1.74 m person, seen in first or third person ----------
const player = { x: 0, z: 0, yaw: 0, pitch: -0.05, eye: 1.63, r: 0.22 };   // eye height of a 1.74 m adult
const WALK = 1.7, RUN = 3.6;                                               // m/s; Shift runs
const vel = { x: 0, z: 0 };
const keys = new Set();
let walkTo = null;

// The person is a circle, so box corners are round: clip a door jamb and you glide into the opening instead of
// stopping dead. Overlaps push out along the nearest point and that part of the velocity is dropped.
const near = (x, z, c) => [x - Math.max(c.x0, Math.min(x, c.x1)), z - Math.max(c.z0, Math.min(z, c.z1))];
const blocked = (x, z) => colliders.some((c) => Math.hypot(...near(x, z, c)) < player.r);
function step(dx, dz) {
  const n = Math.ceil(Math.hypot(dx, dz) / 0.08); // sub-steps shorter than the radius: no tunnelling at a run
  for (let i = 0; i < n; i++) {
    player.x += dx / n; player.z += dz / n;
    for (const c of colliders) {
      const [ex, ez] = near(player.x, player.z, c), d = Math.hypot(ex, ez);
      if (d >= player.r || d < 1e-9) continue;
      const nx = ex / d, nz = ez / d, vn = vel.x * nx + vel.z * nz;
      player.x += nx * (player.r - d); player.z += nz * (player.r - d);
      if (vn < 0) { vel.x -= vn * nx; vel.z -= vn * nz; }
    }
  }
}
// Door magnetism: heading into a doorway (within 1 m of it and inside its width), the wished direction bends toward
// its centre line, so you thread it instead of meeting a jamb head-on. Wide openings are left alone.
function doorAssist(tx, tz) {
  for (const [x0, z0, x1, z1] of gaps) {
    const passZ = x1 - x0 > z1 - z0; // the wall runs along x, so you go through along z
    const half = (passZ ? x1 - x0 : z1 - z0) / 2, lat = passZ ? player.x : player.z, mid = passZ ? (x0 + x1) / 2 : (z0 + z1) / 2;
    const ahead = passZ ? (z0 + z1) / 2 - player.z : (x0 + x1) / 2 - player.x, v = passZ ? tz : tx;
    if (half > 0.6 || Math.abs(ahead) > 1 || v * ahead <= 0 || Math.abs(lat - mid) > half + player.r) continue;
    const pull = Math.max(-1, Math.min(1, (mid - lat) * 5)) * Math.abs(v) * 0.6;
    return passZ ? [tx + pull, tz] : [tx, tz + pull];
  }
  return [tx, tz];
}
// velocity eases toward the wished one, so starts and stops have weight instead of being instant
function move(dt) {
  const k = (c) => keys.has(c);
  const fwd = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
  const side = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0);
  player.yaw += ((k('ArrowLeft') ? 1 : 0) - (k('ArrowRight') ? 1 : 0)) * 2.2 * dt;
  const top = k('ShiftLeft') || k('ShiftRight') ? RUN : WALK, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  let tx = 0, tz = 0;
  if (fwd || side) {
    const n = Math.hypot(fwd, side); // diagonals no faster than straight
    tx = ((-sy * fwd + cy * side) / n) * top; tz = ((-cy * fwd - sy * side) / n) * top;
  } else if (walkTo) {
    const dx = walkTo.x - player.x, dz = walkTo.z - player.z, d = Math.hypot(dx, dz);
    if (d < 0.06) walkTo = null;
    else { const s = Math.min(top, d * 4); tx = (dx / d) * s; tz = (dz / d) * s; } // slows into the stop
  }
  [tx, tz] = doorAssist(tx, tz);
  const a = 1 - Math.exp(-dt * (tx || tz ? 9 : 12));
  vel.x += (tx - vel.x) * a; vel.z += (tz - vel.z) * a;
  if (Math.abs(vel.x) + Math.abs(vel.z) < 1e-3) { vel.x = vel.z = 0; return; }
  const x0 = player.x, z0 = player.z;
  step(vel.x * dt, vel.z * dt);
  if (walkTo) { // give up on a click target that a wall keeps us from
    walkTo.stuck = Math.hypot(player.x - x0, player.z - z0) < dt * 0.3 ? (walkTo.stuck || 0) + dt : 0;
    if (walkTo.stuck > 0.3) walkTo = null;
  }
}
function goTo(room) {
  endUse();
  player.x = wx(room.at[0]); player.z = wz(room.at[1]);
  player.yaw = (-room.look * Math.PI) / 180; player.pitch = -0.05; walkTo = null;
  vel.x = vel.z = 0; walk.face = player.yaw + Math.PI; cam.x = player.x; cam.z = player.z;
  document.querySelectorAll('#rooms button').forEach((b) => b.setAttribute('aria-current', b.dataset.name === room.name ? 'true' : 'false'));
}

// The person. The sun's shadow map is static, so a soft blob under the feet stands in for its shadow.
const person = F.person();
person.traverse((o) => { if (o.isMesh) o.castShadow = false; });
person.add(blobShadow());
scene.add(person);
function blobShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.position.y = 0.013; // just above the rugs
  return m;
}
// a: 0 standing, 1 walking, up to ~2 running; the stride follows the ground actually covered, so feet don't skate
const walk = { ph: 0, a: 0, face: 0 };
function animatePerson(dt, dx, dz) {
  const moved = Math.hypot(dx, dz), speed = moved / Math.max(dt, 1e-4);
  if (speed > 0.2) { // turn toward where the person is going
    const d = Math.atan2(dx, dz) - walk.face;
    walk.face += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 12);
  }
  else if (view === 'first') walk.face = turn(walk.face, player.yaw + Math.PI, Math.min(1, dt * 8));
  walk.a += (Math.min(speed / WALK, 2) - walk.a) * Math.min(1, dt * 10);
  walk.ph += (moved / (1.1 + 0.3 * walk.a)) * Math.PI * 2;
  person.position.set(player.x, 0, player.z);
  person.rotation.y = walk.face;
  person.userData.pose(walk.ph, walk.a);
}

// Using things: walk to the spot's standing place, then ease into the pose; standing up eases back out to it.
let using = null, pending = null, aimHit = null;
function startUse(s) {
  if (Math.hypot(player.x - s.ex, player.z - s.ez) > 0.3) { pending = s; walkTo = { x: s.ex, z: s.ez }; } else begin(s);
}
function begin(s) {
  pending = null; walkTo = null; vel.x = vel.z = 0;
  using = { ...s, t: 0, dir: 1, fx: player.x, fz: player.z, ff: walk.face };
  if (s.water) s.water.visible = true;
  s.aside?.forEach((c) => (c.visible = false));
}
function standUp() {
  if (!using || using.dir < 0) return;
  Object.assign(using, { dir: -1, fx: using.ex, fz: using.ez, ff: using.face });
  if (using.water) using.water.visible = false;
}
function endUse() { // at once, for jumps
  if (!using && !pending) return;
  if (using?.water) using.water.visible = false;
  using?.aside?.forEach((c) => (c.visible = true));
  using = pending = null; person.userData.use(0);
}
function usePerson(dt) {
  const u = using;
  u.t = Math.max(0, Math.min(1, u.t + dt * 2.2 * u.dir));
  const e = ease(u.t);
  player.x = u.fx + (u.x - u.fx) * e; player.z = u.fz + (u.z - u.fz) * e;
  person.position.set(player.x, 0, player.z); person.rotation.y = turn(u.ff, u.face, e);
  person.userData.pose(0, 0); person.userData.use(e, u.kind, u.y);
  if (u.dir < 0 && u.t === 0) { walk.face = u.face; walk.a = 0; u.aside?.forEach((c) => (c.visible = true)); using = null; }
}

// Third person: a follow point that trails a touch, over the right shoulder, pulled in when a wall is in the way
// (exact ray test, so no stepping), dropped under door heads before it reaches them. Scroll zooms.
let view = 'third', camT = 0, camDist = 2.4;
const cam = { x: 0, z: 0, sh: 0.45, cap: 2.45 };
const tgt = new THREE.Vector3(), want = new THREE.Vector3(), eyeV = new THREE.Vector3();
// how far (0..1) along the 2D segment from (ax,az) by (dx,dz) before it enters a shell box grown by pad;
// soft: a box the start is already within pad of (a door jamb as you pass) only counts by what margin is left
function clear(ax, az, dx, dz, pad0, soft = false) {
  let best = 1;
  for (const c of shell) {
    const pad = soft ? Math.min(pad0, Math.hypot(...near(ax, az, c)) - 0.02) : pad0;
    if (pad < 0) continue;
    let t0 = 0, t1 = best;
    if (Math.abs(dx) < 1e-9) { if (ax < c.x0 - pad || ax > c.x1 + pad) continue; }
    else {
      let u = (c.x0 - pad - ax) / dx, v = (c.x1 + pad - ax) / dx;
      if (u > v) { const w = u; u = v; v = w; }
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    }
    if (Math.abs(dz) < 1e-9) { if (az < c.z0 - pad || az > c.z1 + pad) continue; }
    else {
      let u = (c.z0 - pad - az) / dz, v = (c.z1 + pad - az) / dz;
      if (u > v) { const w = u; u = v; v = w; }
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    }
    if (t0 <= t1) best = t0;
  }
  return best;
}
const nearGap = (x, z) => gaps.some(([x0, z0, x1, z1]) => x > x0 - 0.45 && x < x1 + 0.45 && z > z0 - 0.45 && z < z1 + 0.45);
function placeCamera(dt) {
  const head = using ? (person.updateMatrixWorld(true), person.userData.eye.getWorldPosition(eyeV)) : null;
  if (view === 'first') { // a slight step bob, two dips per stride
    if (head) camera.position.copy(head);
    else camera.position.set(player.x, player.eye + 0.012 * Math.sin(walk.ph * 2) * Math.min(walk.a, 1.5), player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
    return;
  }
  const f = 1 - Math.exp(-dt * 16);
  cam.x += (player.x - cam.x) * f; cam.z += (player.z - cam.z) * f;
  const p = Math.max(-1.45, Math.min(0.8, player.pitch - 0.35)), sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  // Over the shoulder, unless straight behind the head does better: when the shoulder line would meet a wall in the
  // next half second of walking (a door jamb ahead), or sees less far back (just through a doorway, where the head
  // line runs back through the opening and the shoulder line hits the wall beside it).
  const bx = sy * Math.cos(p) * camDist, bz = cy * Math.cos(p) * camDist, moving = Math.hypot(vel.x, vel.z) > 0.2;
  const boom = (s) => { // [shoulder offset the walls allow, how far back it sees, that + how clear the way ahead is]
    s *= clear(cam.x, cam.z, cy * s, -sy * s, 0.15);
    const x = cam.x + cy * s, z = cam.z - sy * s, back = clear(x, z, bx, bz, 0.3, true);
    return [s, back, back + (moving ? clear(x, z, vel.x * 0.5, vel.z * 0.5, 0.15) : 1)];
  };
  const out = boom(0.45), mid = boom(0.05), pick = out[2] >= mid[2] - 0.02 ? out : mid;
  cam.sh += (pick[0] - cam.sh) * Math.min(1, dt * 6);
  tgt.set(cam.x + cy * cam.sh, head ? head.y - 0.13 : 1.5, cam.z - sy * cam.sh);
  want.set(-sy * Math.cos(p), Math.sin(p), -cy * Math.cos(p)).multiplyScalar(-camDist).add(tgt);
  const dx = want.x - tgt.x, dz = want.z - tgt.z;
  // soft (a wider margin, and where the shoulder is heading) eases the camera in early, so the hard stop that keeps
  // it out of the wall rarely has to bite
  const hard = clear(tgt.x, tgt.z, dx, dz, 0.12), soft = Math.min(clear(tgt.x, tgt.z, dx, dz, 0.3, true), pick[1]);
  camT = Math.min(hard, camT + (soft - camT) * Math.min(1, dt * (soft < camT ? 9 : 2.5)));
  const c = camera.position.lerpVectors(tgt, want, camT);
  cam.cap += ((nearGap(c.x, c.z) ? 1.95 : 2.45) - cam.cap) * Math.min(1, dt * 10);
  c.y = Math.max(0.3, Math.min(cam.cap, c.y));
  camera.rotation.set(p, player.yaw, 0, 'YXZ'); // always looks where the player looks, even pulled right in
  person.visible = camT * camDist > (person.visible ? 0.55 : 0.8); // a gap between the two, so it doesn't flicker
}
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camDist = Math.max(1.2, Math.min(3.6, camDist + e.deltaY * 0.002));
}, { passive: false });

// Aiming: the switchable thing under the screen centre (or under a click), within reach of the person.
const CENTER = new THREE.Vector2(), aimRay = new THREE.Raycaster();
aimRay.far = 6;
let aimed = null, promptText = '';
function pick(ndc, reach) {
  aimRay.setFromCamera(ndc, camera);
  const hit = aimRay.intersectObjects(pickables, true)[0];
  let o = hit?.object;
  while (o && !o.userData.control) o = o.parent;
  if (!o || Math.hypot(hit.point.x - player.x, hit.point.z - player.z) >= reach) return null;
  aimHit = hit.point;
  return o.userData.control;
}
const toggle = (c) => { if (!(c.on && c.canClose && !c.canClose())) c.on = !c.on; };
function act(c) { // E, a click, or a tap: switch it, use it, or (in use, with nothing switchable aimed) stand up
  if (using && (!c || c.use)) standUp();
  else if (c?.use) startUse(c.use(aimHit));
  else if (c) toggle(c);
}
const zoneHere = () => zoneAt([player.x / PX + ORIGIN[0], player.z / PX + ORIGIN[1]], Infinity, true);
const viewBtn = $('view-btn'), lightsBtn = $('lights-btn');
function setView(v) {
  view = v; camT = 0;
  person.visible = v === 'third';
  viewBtn.textContent = v === 'first' ? 'Third-person view' : 'First-person view';
}
viewBtn.addEventListener('click', () => setView(view === 'first' ? 'third' : 'first'));
lightsBtn.addEventListener('click', () => { const z = zoneHere(); if (z) toggle(z.c); });
function updateAim() {
  aimed = pick(CENTER, using ? 4.5 : 2.6); // seated, the TV across the room is in reach
  if (using && aimed?.use) aimed = null;
  const text = aimed ? aimed.say(aimed) : using?.dir > 0 ? 'Stand up' : '';
  if (text !== promptText) { promptText = text; $('prompt').hidden = !text; $('prompt-text').textContent = text; }
  const label = zoneHere()?.c.on ? 'Lights off' : 'Lights on';
  if (lightsBtn.textContent !== label) lightsBtn.textContent = label;
}

addEventListener('keydown', (e) => {
  if (scrolling) { // the page's own keys scroll it, and take over from Play
    if (!e.target.closest?.('button, input') && /^(Arrow(Up|Down)|Page(Up|Down)|Home|End|Space)$/.test(e.code)) setPlaying(false);
    return;
  }
  if (!$('loading').hidden) return;
  if (e.target.closest?.('input, textarea') || (e.target.closest?.('button') && (e.code === 'Enter' || e.code === 'Space'))) return;
  keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); walkTo = null; pending = null;
  if (e.repeat) return;
  if (using && /^(Key[WASD]|Arrow(Up|Down))$/.test(e.code)) standUp();
  if (e.code === 'KeyE') act(aimed);
  else if (e.code === 'KeyL') { const z = zoneHere(); if (z) toggle(z.c); }
  else if (e.code === 'KeyV') setView(view === 'first' ? 'third' : 'first');
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// Mouse: a click on the view locks the pointer and the mouse steers, as in a game; Esc lets go. While locked a
// click uses what the dot is on. Touch (or a page that can't lock the pointer): drag to look, tap to walk or switch.
const LOOK = 0.0022;
let locked = false, pendingClick = null, drag = null;
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas; pendingClick = null;
  document.body.classList.toggle('locked', locked);
});
function lockFailed() {
  document.body.classList.add('no-lock');
  if (pendingClick) clickAt(pendingClick);
  pendingClick = null;
}
document.addEventListener('pointerlockerror', lockFailed);
document.addEventListener('mousemove', (e) => {
  if (!locked) return;
  player.yaw -= e.movementX * LOOK;
  player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - e.movementY * LOOK));
});
function clickAt(ndc) { // switch what was clicked, else walk to that floor point
  const c = pick(ndc, 4);
  if (c || using) { act(c); return; }
  const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(floorMeshes, false)[0];
  if (hit && hit.distance < 25) walkTo = { x: hit.point.x, z: hit.point.z };
}
canvas.addEventListener('pointerdown', (e) => {
  if (locked) { if (e.button === 0) act(aimed); return; }
  drag = { x: e.clientX, y: e.clientY, moved: 0, type: e.pointerType };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || locked) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
  const k = e.pointerType === 'touch' ? 0.006 : 0.004; // steers the same way as the locked mouse
  player.yaw -= dx * k;
  player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - dy * k));
});
canvas.addEventListener('pointerup', (e) => {
  if (drag && drag.moved < 6) {
    const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (drag.type === 'mouse' && canvas.requestPointerLock) {
      pendingClick = ndc;                       // used only if the lock is refused
      canvas.requestPointerLock()?.catch?.(lockFailed);
    } else clickAt(ndc);
  }
  drag = null;
});

// rooms list + minimap
const list = $('rooms');
for (const room of P.ROOMS) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = room.name; b.dataset.name = room.name;
  b.addEventListener('click', () => (scrolling ? toStop(room.name) : goTo(room)));
  list.append(b);
}
const map = $('map'), mapImg = $('map-img'), me = $('me');
map.addEventListener('click', (e) => {
  const rect = mapImg.getBoundingClientRect();
  const s = mapImg.naturalWidth / rect.width;
  const x = wx((e.clientX - rect.left) * s), z = wz((e.clientY - rect.top) * s);
  if (!blocked(x, z)) { endUse(); player.x = x; player.z = z; walkTo = null; vel.x = vel.z = 0; cam.x = x; cam.z = z; }
});
let mapScale = 0; // measured on load and resize, not every frame
const measureMap = () => { mapScale = mapImg.naturalWidth ? mapImg.getBoundingClientRect().width / mapImg.naturalWidth : 0; };
if (mapImg.complete) measureMap(); else mapImg.addEventListener('load', measureMap);
function updateMap() {
  if (!mapScale) return;
  me.style.transform = `translate(${(player.x / PX + ORIGIN[0]) * mapScale}px, ${(player.z / PX + ORIGIN[1]) * mapScale}px) rotate(${-player.yaw}rad)`;
}

// ---------- scroll tour: scrolling the page walks the camera through the rooms ----------
// Each stop is a short pause (the view pans a little), then a walk to the next stop along a route found on a 10 cm
// grid around everything solid, pulled taut and smoothed. The scroll position maps straight to a place on the route.
const stops = P.STORY.map((s) => ({ ...s, room: P.ROOMS.find((r) => r.name === s.name) }));
const PAUSE = 0.35, SWAY = 0.2, SECTION = 1.5; // share of each stretch spent at the stop, pan (rad), screens per stop
const PACE = 1.1, DWELL = 2.5;                  // when playing: walking speed (m/s), seconds at each stop
const span = stops.length - 1 + PAUSE;          // the last stop gets its pause too
let scrolling = false, legs = null, shown = 0, mid = 0, look = 0, lookMid = 0, shownStop = -1, playing = false, autoY = 0;
const ease = (t) => t * t * (3 - 2 * t);
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

function buildLegs() {
  const G = 0.1, R = 0.24, X0 = wx(110), Z0 = wz(5), nx = Math.ceil((wx(640) - X0) / G), nz = Math.ceil((wz(790) - Z0) / G);
  const free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + (i + 0.5) * G, z = Z0 + (j + 0.5) * G;
    free[j * nx + i] = colliders.every((c) => Math.hypot(...near(x, z, c)) >= R) ? 1 : 0;
  }
  const ok = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && free[j * nx + i] === 1;
  const cell = (x, z) => [Math.floor((x - X0) / G), Math.floor((z - Z0) / G)];
  const at = ([i, j]) => [X0 + (i + 0.5) * G, Z0 + (j + 0.5) * G];
  const snap = ([px, py]) => { // nearest free cell to a plan point
    const [ci, cj] = cell(wx(px), wz(py));
    for (let r = 0; r < 20; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++)
      if (Math.max(Math.abs(di), Math.abs(dj)) === r && ok(ci + di, cj + dj)) return [ci + di, cj + dj];
    return [ci, cj];
  };
  const sight = (a, b) => { // the straight line between two cells stays on free cells
    const [ax, az] = at(a), [bx, bz] = at(b), n = Math.ceil(Math.hypot(bx - ax, bz - az) / (G / 2));
    for (let k = 1; k < n; k++) if (!ok(...cell(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n))) return false;
    return true;
  };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const route = (a, b) => {
    const prev = new Int32Array(nx * nz).fill(-1), start = a[1] * nx + a[0], goal = b[1] * nx + b[0], q = [start];
    prev[start] = start;
    for (let h = 0; h < q.length && prev[goal] < 0; h++) {
      const c = q[h], i = c % nx, j = (c - i) / nx;
      for (const [di, dj] of DIRS) {
        const n = (j + dj) * nx + i + di;
        if (ok(i + di, j + dj) && prev[n] < 0) { prev[n] = c; q.push(n); }
      }
    }
    if (prev[goal] < 0) return [a, b]; // no way through: a straight line rather than nothing
    const cells = [];
    for (let c = goal; c !== start; c = prev[c]) cells.push([c % nx, Math.floor(c / nx)]);
    cells.push(a); cells.reverse();
    const kept = [cells[0]]; // pulled taut: from each kept cell, on to the farthest one still in straight sight
    for (let k = 0; k < cells.length - 1;) {
      let m = k + 1;
      while (m + 1 < cells.length && sight(cells[k], cells[m + 1])) m++;
      kept.push(cells[m]); k = m;
    }
    return kept;
  };
  const cells = stops.map((st) => snap(st.room.at));
  stops.forEach((st, k) => { [st.x, st.z] = at(cells[k]); st.yaw = (-st.room.look * Math.PI) / 180; });
  return stops.slice(1).map((_, k) => Object.assign(new THREE.CatmullRomCurve3(
    route(cells[k], cells[k + 1]).map((c) => { const [x, z] = at(c); return new THREE.Vector3(x, 0, z); }), false, 'centripetal'),
  { arcLengthDivisions: 2000 })); // fine steps, so the speed along it stays even
}

const card = $('card'), modeBtn = $('mode-btn'), walkBtn = $('walk-btn'), slider = $('tour-pos'), playBtn = $('play-btn');
$('tour-stops').append(...stops.map((_, k) => new Option('', Math.round((k / span) * 1000))));
const scrollMax = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
$('story').style.height = `${span * SECTION * 100 + 100}vh`;
function showStop(k) {
  const st = stops[k];
  shownStop = k;
  $('card-title').textContent = st.name;
  $('card-meta').textContent = [st.size, `${k + 1} of ${stops.length}`].filter(Boolean).join(' · ');
  $('card-text').textContent = st.text;
  $('card-hint').hidden = k > 0;
  card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', b.dataset.name === st.name ? 'true' : 'false'));
}
function scrollCamera(dt) {
  const max = scrollMax();
  if (playing) { // a steady walking pace, whatever the length of the way to the next stop
    const p = (autoY / max) * span, i = Math.min(stops.length - 1, Math.floor(p)), f = p - i;
    const secs = f < PAUSE || i === stops.length - 1 ? DWELL / PAUSE : legs[i].getLength() / PACE / (1 - PAUSE); // per unit of p
    autoY = Math.min(max, autoY + (max / span / secs) * dt);
    scrollTo(0, autoY);
    if (autoY >= max) setPlaying(false);
  }
  const target = ((playing ? autoY : scrollY) / max) * span, e = 1 - Math.exp(-dt * 7);
  mid += (target - mid) * e; shown += (mid - shown) * e; // eased twice: every start and stop glides, a wheel notch never jolts
  slider.value = Math.round((target / span) * 1000);
  const i = Math.min(stops.length - 1, Math.floor(shown)), f = Math.max(0, shown - i), a = stops[i];
  let x = a.x, z = a.z, yaw = a.yaw - SWAY + 2 * SWAY * ease(Math.min(1, f / PAUSE));
  if (f > PAUSE && i < stops.length - 1) { // walking on: look along the way, turning to the next view on arrival
    const b = stops[i + 1], s = ease(Math.min(1, (f - PAUSE) / (1 - PAUSE))), p = legs[i].getPointAt(s), t = legs[i].getTangentAt(s);
    const along = Math.atan2(-t.x, -t.z);
    yaw = turn(turn(along, a.yaw + SWAY, 1 - ease(Math.min(1, s / 0.3))), b.yaw - SWAY, ease(Math.max(0, (s - 0.65) / 0.35)));
    x = p.x; z = p.z;
  }
  const r = 1 - Math.exp(-dt * 6);
  lookMid = turn(lookMid, yaw, r); look = turn(look, lookMid, r); // eased twice too: smooth turns where the route bends
  camera.position.set(x, 1.6, z);
  camera.rotation.set(-0.06, look, 0, 'YXZ');
  player.x = x; player.z = z; player.yaw = look; // so the plan dot follows, and walking resumes from here
  const k = i < stops.length - 1 && f > PAUSE + (1 - PAUSE) / 2 ? i + 1 : i; // the card turns over halfway along
  if (k !== shownStop) showStop(k);
}
function restart() { scrollTo(0, 0); shown = mid = 0; shownStop = -1; look = lookMid = stops[0].yaw - SWAY; }
function setPlaying(on) {
  playing = on && scrolling;
  if (playing && scrollY >= scrollMax() - 2) restart(); // from the end: start over
  autoY = scrollY;
  playBtn.textContent = playing ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', playing);
}
function setScrolling(on) {
  endUse(); setPlaying(false);
  scrolling = on;
  document.documentElement.classList.toggle('scroll', on);
  modeBtn.setAttribute('aria-pressed', on); walkBtn.setAttribute('aria-pressed', !on);
  keys.clear(); walkTo = null; vel.x = vel.z = 0;
  if (on) {
    if (document.pointerLockElement) document.exitPointerLock();
    for (const c of controls) if (c.canClose && !c.on) { c.on = true; c.k = 1; c.set(1); renderer.shadowMap.needsUpdate = true; }
    legs ??= buildLegs(); // after the doors are open, so the route can use them
    person.visible = false; $('prompt').hidden = true; promptText = '';
    restart();
  } else {
    player.pitch = -0.05; cam.x = player.x; cam.z = player.z; walk.face = player.yaw + Math.PI;
    setView(view);
  }
}
modeBtn.addEventListener('click', () => scrolling || setScrolling(true));
walkBtn.addEventListener('click', () => scrolling && setScrolling(false));
const start = (scroll) => { $('loading').hidden = true; if (scroll) setScrolling(true); };
$('start-scroll').addEventListener('click', () => start(true));
$('start-walk').addEventListener('click', () => start(false));
playBtn.addEventListener('click', () => setPlaying(!playing));
slider.addEventListener('input', () => { setPlaying(false); scrollTo(0, (slider.value / 1000) * scrollMax()); });
for (const ev of ['wheel', 'touchstart']) addEventListener(ev, (e) => e.target !== playBtn && setPlaying(false), { passive: true });
const toStop = (name) => {
  setPlaying(false);
  const k = stops.findIndex((st) => st.name === name);
  scrollTo({ top: (k / span) * (document.documentElement.scrollHeight - innerHeight) + 2, behavior: 'smooth' });
};

// debug/testing hook: tour.at(planX, planY, lookDeg)
window.tour = { at: (x, y, look = 0) => goTo({ name: '', at: [x, y], look }), player, colliders, controls, zones, setView, keys, walk, camera, setScrolling, legs: () => legs,
  sim: (dt) => { tick(dt); return person.visible; }, act: () => act(aimed), aimed: () => aimed?.say(aimed) ?? null,
  using: () => using, mirrors, person };

// ---------- loop ----------
const clock = new THREE.Clock();
goTo(P.ROOMS[0]);
setView('third');
function tick(dt) {
  const x0 = player.x, z0 = player.z;
  if (pending && !walkTo) begin(pending); // arrived (or a wall stopped the walk: slide the rest)
  if (!scrolling && !using) move(dt);
  for (const s of spinners) s.rotation.y += dt * 3.5 * s.userData.speed;
  for (const c of controls) {               // ease each switched thing toward its new state
    const t = c.on ? 1 : 0;
    if (c.k === t) continue;
    c.k = t > c.k ? Math.min(t, c.k + dt * c.speed) : Math.max(t, c.k - dt * c.speed);
    c.set(c.k * c.k * (3 - 2 * c.k));
    if (c.shadow) renderer.shadowMap.needsUpdate = true;
  }
  WATER.alphaMap.offset.y += dt * 4;
  if (scrolling) scrollCamera(dt);
  else {
    if (using) usePerson(dt); else animatePerson(dt, player.x - x0, player.z - z0);
    placeCamera(dt); updateAim();
  }
  updateMirrors();
}
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  tick(dt);
  composer.render();
  updateMap();
  adaptQuality(dt);
  requestAnimationFrame(frame);
}
renderer.shadowMap.needsUpdate = true;
frame();

// Keep it smooth on slower machines: below ~48 fps drop ambient occlusion first, then resolution.
function adaptQuality(dt) {
  if (!perf.start || perf.stage > 1 || document.hidden) return;
  perf.frames++; perf.ms += dt * 1000;
  if (perf.frames < 90) return;
  if (perf.ms / perf.frames > 21) {
    if (perf.stage === 0) ao.enabled = false;
    else { renderer.setPixelRatio(1); composer.setPixelRatio(1); }
    perf.stage++;
  } else perf.stage = 2;
  perf.frames = 0; perf.ms = 0;
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); ao.setSize(innerWidth, innerHeight);
  measureMap();
});
