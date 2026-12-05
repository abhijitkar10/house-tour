// Procedural furniture. Every builder returns a THREE.Group in metres:
// origin = footprint centre on the floor (y=0), Y up, FRONT faces +Z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { M, boxGeo } from './materials.js';

const PI = Math.PI;
const mat = (m) => (typeof m === 'string' ? M(m) : m);

function put(g, geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, mat(m));
  o.position.set(x, y, z);
  g.add(o);
  return o;
}
// Boxes, rounded boxes and cylinders are placed by their BOTTOM (y0).
const bx = (g, m, w, h, d, x = 0, y0 = 0, z = 0) => put(g, boxGeo(w, h, d), m, x, y0 + h / 2, z);
const rbx = (g, m, w, h, d, r, x = 0, y0 = 0, z = 0) =>
  put(g, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) / 2 - 1e-3)), m, x, y0 + h / 2, z);
const cyl = (g, m, rt, rb, h, x = 0, y0 = 0, z = 0, seg = 20) =>
  put(g, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y0 + h / 2, z);
// Horizontal rod centred at (x,y,z) along 'x' or 'z'.
function rod(g, m, r, len, axis, x, y, z, seg = 12) {
  const o = put(g, new THREE.CylinderGeometry(r, r, len, seg), m, x, y, z);
  if (axis === 'x') o.rotation.z = PI / 2;
  else o.rotation.x = PI / 2;
  return o;
}
const lathe = (g, m, pts, x, y0, z, seg = 32) =>
  put(g, new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m, x, y0, z);
// A real mirror: a planar reflection, which main.js switches on only for the nearest one you're in front of, over a
// plain metal pane that stands in when it's off. geo faces +Z.
function mirror(g, geo, x, y, z) {
  put(g, geo, 'mirror', x, y, z);
  // color is linear: 0.5 leaves the reflection as is (its default hex reads as sRGB, which darkens it and shifts the hue)
  const r = new Reflector(geo, { textureWidth: 768, textureHeight: 768, clipBias: 0.003, multisample: 0, color: new THREE.Color(0.46, 0.46, 0.46) });
  r.position.set(x, y, z + 0.001); r.userData.mirror = true; r.visible = false; g.add(r);
  return r;
}
// Running water: open tubes with a streaky alpha that main.js scrolls downward (WATER.alphaMap.offset.y).
const WATER = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const x = c.getContext('2d');
  for (let y = 0; y < 64; y++) { const v = 90 + Math.floor(Math.random() * 165); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, y, 4, 1); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ color: '#e6f3fa', roughness: 0.1, transparent: true, opacity: 0.7, alphaMap: t, depthWrite: false });
})();
function stream(g, r, len, x, y0, z) {
  const geo = new THREE.CylinderGeometry(r, r, len, 6, 1, true), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 3);
  return put(g, geo, WATER, x, y0 + len / 2, z);
}
const corners = (x, z) => [[-x, -z], [x, -z], [-x, z], [x, z]];
const rng = (seed) => { let s = Math.max(1, Math.floor(seed) % 2147483646); return () => (s = (s * 16807) % 2147483647) / 2147483647; };

// Local material variants (shared M() materials are never mutated).
let _sheer;
const sheer = () => (_sheer ??= new THREE.MeshStandardMaterial({
  color: 0xf4f1ea, roughness: 0.95, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false,
}));
const variants = new Map();
function sided(name, side) {
  const k = name + side;
  if (!variants.has(k)) { const m = M(name).clone(); m.side = side; variants.set(k, m); }
  return variants.get(k);
}

// Glass, emissive and sheer don't cast: shadow maps ignore opacity, so they'd black out the sun.
function done(g) {
  const noCast = new Set([M('glass'), M('lightEmit'), sheer()]);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = !noCast.has(o.material); o.receiveShadow = true; } });
  return g;
}

// Pleated plane in XY (for curtains).
function folds(w, h, amp, wave) {
  const geo = new THREE.PlaneGeometry(w, h, Math.max(8, Math.ceil(w / 0.03)), 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, amp * Math.sin((p.getX(i) / wave) * PI * 2));
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------- bedroom
function bed({ w = 1.8, l = 2.05, mat = 'fabricGrey', accent = 'velvet' } = {}) {
  const g = new THREE.Group();
  const hbD = 0.1, z0 = -l / 2 + hbD, fl = l - hbD, fz = z0 + fl / 2;
  bx(g, 'blackMetal', w - 0.1, 0.08, fl - 0.1, 0, 0, fz); // recessed plinth
  rbx(g, mat, w, 0.27, fl, 0.03, 0, 0.08, fz); // upholstered base
  rbx(g, mat, w + 0.12, 1.15, hbD, 0.04, 0, 0, -l / 2 + hbD / 2); // headboard
  const mw = w - 0.04, mtop = 0.57;
  rbx(g, 'linenWhite', mw, 0.22, fl - 0.04, 0.05, 0, 0.35, fz); // mattress
  // duvet from below the pillows to the foot, draping over the sides and foot
  const dz0 = z0 + 0.6, dz1 = l / 2 + 0.005, dl = dz1 - dz0, dzc = (dz0 + dz1) / 2;
  rbx(g, 'duvet', mw + 0.06, 0.06, dl, 0.025, 0, mtop - 0.01, dzc);
  for (const s of [-1, 1]) bx(g, 'duvet', 0.025, 0.22, dl, s * (mw / 2 + 0.0175), mtop - 0.2, dzc);
  bx(g, 'duvet', mw + 0.06, 0.2, 0.025, 0, mtop - 0.19, dz1 - 0.0125);
  rbx(g, 'duvet', mw + 0.06, 0.05, 0.32, 0.02, 0, mtop + 0.04, dz0 + 0.16); // folded-back edge
  const n = w >= 1.2 ? 2 : 1, pw = (mw - 0.12) / n;
  for (let i = 0; i < n; i++) {
    const p = rbx(g, 'linenWhite', pw - 0.04, 0.16, 0.42, 0.07, -mw / 2 + 0.06 + pw * (i + 0.5), mtop - 0.02, z0 + 0.28);
    p.rotation.x = -0.2;
  }
  g.userData.cushions = [];
  if (w >= 1.5) for (const s of [-1, 1]) {
    const c = rbx(g, accent, 0.42, 0.36, 0.12, 0.05, s * 0.24, mtop + 0.04, z0 + 0.52);
    c.rotation.x = -0.3; g.userData.cushions.push(c); // set aside when someone lies down
  }
  // throw across the foot
  bx(g, accent, mw + 0.1, 0.015, 0.5, 0, mtop + 0.05, l / 2 - 0.3);
  for (const s of [-1, 1]) bx(g, accent, 0.015, 0.24, 0.5, s * (mw / 2 + 0.0425), mtop + 0.065 - 0.24, l / 2 - 0.3);
  return done(g);
}

function nightstand({ w = 0.5, d = 0.4, h = 0.5 } = {}) {
  const g = new THREE.Group();
  const legH = 0.1, bh = h - legH, fh = bh / 2 - 0.006;
  for (const [x, z] of corners(w / 2 - 0.04, d / 2 - 0.04)) cyl(g, 'blackMetal', 0.012, 0.012, legH, x, 0, z, 8);
  bx(g, 'walnut', w, bh, d - 0.02, 0, legH, -0.01);
  for (let i = 0; i < 2; i++) {
    const y = legH + 0.004 + i * (fh + 0.008);
    bx(g, 'oak', w - 0.03, fh, 0.02, 0, y, d / 2 - 0.01);
    bx(g, 'brass', 0.12, 0.01, 0.015, 0, y + fh - 0.035, d / 2 + 0.0075);
  }
  return done(g);
}

function tableLamp() {
  const g = new THREE.Group();
  cyl(g, 'ceramic', 0.05, 0.075, 0.04, 0, 0, 0, 24);
  put(g, new THREE.SphereGeometry(0.075, 24, 16), 'ceramic', 0, 0.12, 0);
  cyl(g, 'brass', 0.01, 0.01, 0.12, 0, 0.18, 0, 8);
  cyl(g, 'lightEmit', 0.09, 0.13, 0.18, 0, 0.29, 0, 28);
  return done(g);
}

// Carcass with a hanging bay and a shelf bay per door pair; doors swing out from each pair's outer edges.
// The doors sit in userData.doors so the collider can ignore them; userData.set(k) swings them (1 = open).
function wardrobe({ w = 1.2, h = 2.4, d = 0.6, style = 'oak', glass = false } = {}) {
  const g = new THREE.Group();
  const m = { oak: 'oak', walnut: 'walnut', white: 'whiteLaminate', grey: 'greyLaminate' }[style] || 'oak';
  const t = 0.018, top = h - t, dd = d - 0.04, zc = -0.01;
  const cloth = ['linenWhite', 'velvetMist', 'fabricCamel', 'velvetTeal', 'fabricGrey', 'velvetRust', 'fabricOatmeal', 'velvetOlive'];
  bx(g, 'blackMetal', w - 0.04, 0.08, d - 0.08, 0, 0, -0.04);
  bx(g, m, w, h - 0.08, t, 0, 0.08, -d / 2 + t / 2);
  for (const s of [-1, 1]) bx(g, m, t, h - 0.08, d - 0.02, s * (w / 2 - t / 2), 0.08, zc);
  bx(g, m, w, t, d - 0.02, 0, 0.08, zc);
  bx(g, m, w, t, d - 0.02, 0, top, zc);
  const n = Math.max(1, Math.round(w / 0.5)), dw = w / n, bays = Math.ceil(n / 2), bw = w / bays;
  for (let b = 0; b < bays; b++) {
    const x0 = -w / 2 + bw * b, cx = x0 + bw / 2, iw = bw - 2 * t, r = rng(b * 31 + w * 97 + d * 13);
    if (b > 0) bx(g, m, t, top - 0.08 - t, dd, x0, 0.08 + t, zc);
    bx(g, m, iw, t, dd, cx, top - 0.35, zc);
    if (b % 2 === 0) {
      rod(g, 'chrome', 0.012, iw, 'x', cx, top - 0.43, zc);
      const k = Math.floor(iw / 0.06);
      for (let i = 0; i < k; i++) {
        const len = 0.7 + r() * 0.5;
        bx(g, cloth[Math.floor(r() * cloth.length)], 0.025, len, 0.42, cx - iw / 2 + 0.05 + (i * (iw - 0.1)) / Math.max(1, k - 1), top - 0.45 - len, zc);
      }
    } else {
      for (let sy = 0.45; sy < top - 0.5; sy += 0.38) {
        bx(g, m, iw, t, dd, cx, 0.08 + sy, zc);
        for (const fx of [-0.25, 0.25]) bx(g, cloth[Math.floor(r() * cloth.length)], iw * 0.4, 0.06 + r() * 0.14, 0.32, cx + fx * iw, 0.08 + sy + t, zc);
      }
    }
  }
  const doors = new THREE.Group(); g.add(doors); g.userData.doors = doors;
  for (let i = 0; i < n; i++) {
    const lh = i % 2 === 0 && i !== n - 1, x0 = -w / 2 + dw * i, sx = lh ? 1 : -1;
    const p = new THREE.Group(); p.position.set(lh ? x0 : x0 + dw, 0, d / 2 - 0.01); p.userData.sx = sx; doors.add(p);
    bx(p, m, dw - 0.006, h - 0.1, 0.02, (sx * dw) / 2, 0.09, 0);
    bx(p, 'blackMetal', 0.012, 0.7, 0.02, sx * (dw - 0.04), 0.85, 0.02);
    if (glass && i === 0) mirror(p, new THREE.PlaneGeometry(dw - 0.14, h - 0.5), (sx * dw) / 2 - sx * 0.02, 0.09 + (h - 0.1) / 2, 0.0105); // full-length mirror
  }
  // open is just under 90°, so the leaves clear the side walls
  g.userData.set = (k) => doors.children.forEach((p) => (p.rotation.y = -p.userData.sx * 1.5 * k));
  g.userData.set(1);
  return done(g);
}

function rug({ w = 2, l = 3, mat: m = 'rug' } = {}) {
  const g = new THREE.Group();
  bx(g, m, w, 0.01, l, 0, 0, 0);
  return done(g);
}

function curtains({ w = 2, h = 2.57, mat: m = 'fabricBeige' } = {}) { // rod tucked just under the false-ceiling band
  const g = new THREE.Group();
  rod(g, 'blackMetal', 0.012, w + 0.2, 'x', 0, h, 0.03);
  for (const s of [-1, 1]) put(g, new THREE.SphereGeometry(0.022, 12, 8), 'blackMetal', s * (w / 2 + 0.1), h, 0.03);
  const ch = h - 0.04;
  put(g, folds(w, ch, 0.025, 0.12), sheer(), 0, 0.02 + ch / 2, 0);
  const dw = Math.min(0.5, w * 0.22), half = w / 2 + 0.05;
  const drapes = [-1, 1].map((s) => put(g, folds(dw, ch, 0.04, 0.16), sided(m, THREE.DoubleSide), 0, 0.02 + ch / 2, 0.06));
  g.userData.set = (k) => drapes.forEach((o, i) => { // k = 1 open at the sides, 0 drawn across the rod
    const cw = dw + (half - dw) * (1 - k);
    o.scale.x = cw / dw; o.position.x = (i ? 1 : -1) * (half - cw / 2);
  });
  g.userData.set(1);
  return done(g);
}

// ---------------------------------------------------------------- living / dining
function tvUnit({ w = 1.8, d = 0.4, h = 0.45, mat: m } = {}) {
  const g = new THREE.Group();
  const y0 = 0.22; // floating
  bx(g, m || 'walnut', w, h, d - 0.015, 0, y0, -0.0075);
  const n = Math.max(2, Math.round(w / 0.6)), fw = w / n;
  for (let i = 0; i < n; i++) bx(g, m || 'oak', fw - 0.006, h - 0.02, 0.015, -w / 2 + fw * (i + 0.5), y0 + 0.01, d / 2 - 0.0075);
  return done(g);
}

function tv({ w = 1.45 } = {}) {
  const g = new THREE.Group();
  const h = (w * 9) / 16;
  bx(g, 'blackMetal', w, h, 0.03, 0, 0, 0);
  bx(g, 'screen', w - 0.012, h - 0.012, 0.002, 0, 0.006, 0.0155);
  const pic = put(g, new THREE.PlaneGeometry(w - 0.02, h - 0.02), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }), 0, h / 2, 0.0172);
  done(g);
  pic.visible = false; pic.castShadow = false;
  g.userData.picture = pic; // the caller gives it a map and fades opacity
  return g;
}

function wallPanel({ w = 1.6, h = 2.4 } = {}) {
  const g = new THREE.Group();
  bx(g, 'blackMetal', w, h, 0.01, 0, 0, -0.01);
  const pitch = 0.045, n = Math.floor(w / pitch), off = -w / 2 + (w - n * pitch) / 2 + pitch / 2;
  const slats = new THREE.InstancedMesh(boxGeo(0.03, h, 0.02), M('walnut'), n);
  const t = new THREE.Matrix4();
  for (let i = 0; i < n; i++) slats.setMatrixAt(i, t.makeTranslation(off + i * pitch, h / 2, 0.005));
  slats.instanceMatrix.needsUpdate = true;
  slats.computeBoundingSphere();
  g.add(slats);
  return done(g);
}

function sofa({ w = 2.2, d = 0.95, seats, mat: m = 'fabricGrey', accent = 'velvet', cushions = true } = {}) {
  const g = new THREE.Group();
  const s = seats ?? (w >= 1.8 ? 3 : w >= 1.3 ? 2 : 1);
  const aw = w < 1.2 ? 0.13 : 0.17, legH = 0.08, iw = w - 2 * aw, cw = iw / s, bd = 0.18, sd = d - bd - 0.02;
  for (const [x, z] of corners(w / 2 - 0.06, d / 2 - 0.06)) cyl(g, 'oak', 0.018, 0.012, legH, x, 0, z, 10);
  bx(g, m, w, 0.22, d, 0, legH, 0);
  for (const sg of [-1, 1]) rbx(g, m, aw, 0.52, d, 0.04, sg * (w / 2 - aw / 2), legH, 0);
  rbx(g, m, iw, 0.72, bd, 0.04, 0, legH, -d / 2 + bd / 2);
  for (let i = 0; i < s; i++) {
    const x = -iw / 2 + cw * (i + 0.5);
    rbx(g, m, cw - 0.01, 0.15, sd, 0.05, x, legH + 0.22, -d / 2 + bd + sd / 2 + 0.01);
    const b = rbx(g, m, cw - 0.01, 0.42, 0.16, 0.06, x, legH + 0.37, -d / 2 + bd + 0.08);
    b.rotation.x = -0.15;
  }
  if (cushions && s >= 2) for (const sg of [-1, 1]) {
    const c = rbx(g, accent, 0.42, 0.4, 0.12, 0.05, sg * (iw / 2 - 0.25), legH + 0.39, -d / 2 + bd + 0.22);
    c.rotation.set(-0.3, 0, sg * 0.1);
  }
  return done(g);
}

const armchair = ({ w = 0.85, d = 0.85, mat: m = 'fabricBeige' } = {}) => sofa({ w, d, seats: 1, mat: m, cushions: false });

function coffeeTable({ w = 1.1, d = 0.6, style } = {}) {
  const g = new THREE.Group();
  const h = 0.4;
  if (style === 'oak') { // layered slabs on chunky turned legs
    for (const [x, z] of corners(w / 2 - 0.1, d / 2 - 0.1)) cyl(g, 'oakPale', 0.045, 0.045, h - 0.1, x, 0, z, 20);
    rbx(g, 'oakPale', w - 0.12, 0.05, d - 0.12, 0.01, 0, h - 0.1, 0);
    rbx(g, 'oakPale', w, 0.05, d, 0.012, 0, h - 0.05, 0);
    return done(g);
  }
  for (const [x, z] of corners(w / 2 - 0.05, d / 2 - 0.05)) bx(g, 'blackMetal', 0.025, h - 0.035, 0.025, x, 0, z);
  bx(g, 'walnut', w - 0.08, 0.02, d - 0.08, 0, 0.12, 0);
  rbx(g, 'marble', w, 0.035, d, 0.012, 0, h - 0.035, 0);
  return done(g);
}

function sideTable({ r = 0.25, h = 0.55, style } = {}) {
  const g = new THREE.Group();
  if (style === 'dark') {
    lathe(g, 'charredWood', [[0, 0], [r * 0.9, 0], [r * 0.62, h * 0.5], [r, h - 0.03], [r, h], [0, h]], 0, 0, 0, 40);
    return done(g);
  }
  cyl(g, 'blackMetal', 0.16, 0.16, 0.015, 0, 0, 0, 32);
  cyl(g, 'blackMetal', 0.018, 0.018, h - 0.045, 0, 0.015, 0, 10);
  cyl(g, 'marble', r, r, 0.03, 0, h - 0.03, 0, 40);
  return done(g);
}

function diningTable({ w = 1.8, d = 0.9 } = {}) {
  const g = new THREE.Group();
  const h = 0.76;
  for (const [x, z] of corners(w / 2 - 0.1, d / 2 - 0.1)) bx(g, 'walnut', 0.07, h - 0.04, 0.07, x, 0, z);
  for (const s of [-1, 1]) {
    bx(g, 'walnut', w - 0.2, 0.08, 0.03, 0, h - 0.12, s * (d / 2 - 0.1));
    bx(g, 'walnut', 0.03, 0.08, d - 0.2, s * (w / 2 - 0.1), h - 0.12, 0);
  }
  rbx(g, 'oak', w, 0.04, d, 0.01, 0, h - 0.04, 0);
  return done(g);
}

function diningChair() {
  const g = new THREE.Group();
  const sh = 0.46;
  for (const x of [-0.19, 0.19]) {
    cyl(g, 'oak', 0.018, 0.014, sh - 0.06, x, 0, 0.19, 10);
    bx(g, 'oak', 0.03, 0.9, 0.03, x, 0, -0.2);
  }
  rbx(g, 'fabricBeige', 0.46, 0.07, 0.46, 0.025, 0, sh - 0.07, 0);
  const back = rbx(g, 'fabricBeige', 0.44, 0.36, 0.05, 0.02, 0, sh + 0.12, -0.225);
  back.rotation.x = -0.08;
  return done(g);
}

function sideboard({ w = 1.6, d = 0.42, h = 0.8 } = {}) {
  const g = new THREE.Group();
  const legH = 0.14, bh = h - legH;
  for (const [x, z] of corners(w / 2 - 0.05, d / 2 - 0.05)) bx(g, 'blackMetal', 0.02, legH, 0.02, x, 0, z);
  bx(g, 'walnut', w, bh, d - 0.02, 0, legH, -0.01);
  const n = Math.max(2, Math.round(w / 0.45)), fw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + fw * (i + 0.5);
    bx(g, 'oak', fw - 0.006, bh - 0.01, 0.015, x, legH + 0.005, d / 2 - 0.0075);
    put(g, new THREE.SphereGeometry(0.012, 10, 8), 'brass', x + (i % 2 ? -1 : 1) * (fw / 2 - 0.05), legH + bh / 2, d / 2 + 0.01);
  }
  bx(g, 'marble', w + 0.02, 0.02, d + 0.01, 0, h, 0.005);
  return done(g);
}

function shoeCabinet({ w = 1.0, d = 0.35, h = 0.9, glass = false } = {}) {
  const g = new THREE.Group();
  const legH = 0.12, bh = h - legH - 0.02;
  for (const [x, z] of corners(w / 2 - 0.04, d / 2 - 0.04)) bx(g, 'blackMetal', 0.02, legH, 0.02, x, 0, z);
  bx(g, 'walnut', w, bh, d - 0.02, 0, legH, -0.01);
  const n = Math.max(2, Math.round(w / 0.5)), fw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + fw * (i + 0.5);
    bx(g, 'oak', fw - 0.006, bh - 0.01, 0.015, x, legH + 0.005, d / 2 - 0.0075);
    bx(g, 'blackMetal', fw - 0.006, 0.006, 0.004, x, legH + bh / 2, d / 2 + 0.0005);
  }
  bx(g, 'marble', w + 0.02, 0.02, d + 0.01, 0, h - 0.02, 0.005);
  if (glass) { // a mirror above, for a last look on the way out
    const mw = Math.min(0.6, w * 0.6), mh = 0.9, my = 1.15;
    bx(g, 'blackMetal', mw + 0.03, mh + 0.03, 0.012, 0, my - 0.015, -d / 2 + 0.006);
    mirror(g, new THREE.PlaneGeometry(mw, mh), 0, my + mh / 2, -d / 2 + 0.0125);
  }
  return done(g);
}

// ---------------------------------------------------------------- kitchen / utility
function counterRun({ w = 2.4, d = 0.6, h = 0.86, sinkAt = null, hobAt = null, win = null } = {}) {
  const g = new THREE.Group();
  const T = 0.03, PL = 0.1, SW = 0.56, SD = 0.42, SDEP = 0.2, SZ = 0, ch = h - T;
  bx(g, 'blackMetal', w - 0.02, PL, d - 0.08, 0, 0, -0.04); // recessed plinth
  const innerTop = sinkAt == null ? ch : ch - SDEP - 0.01; // carcass stays below the sink bowl
  bx(g, 'whiteLaminate', w - 0.036, innerTop - PL, d - 0.04, 0, PL, -0.02);
  for (const s of [-1, 1]) bx(g, 'matteCharcoal', 0.018, ch, d - 0.02, s * (w / 2 - 0.009), 0, -0.01);
  // handleless fronts, a drawer over a door per ~0.6 m module, with a recessed finger channel above each
  const n = Math.max(1, Math.round(w / 0.6)), mw = w / n, fz = d / 2 - 0.011, G = 0.035;
  const dTop = ch - G, dy = dTop - 0.16, doorTop = dy - G;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + mw * (i + 0.5);
    bx(g, 'matteCharcoal', mw - 0.004, dTop - dy, 0.018, x, dy, fz);
    bx(g, 'matteCharcoal', mw - 0.004, doorTop - PL, 0.018, x, PL, fz);
  }
  for (const y of [dTop, doorTop]) bx(g, 'blackMetal', w - 0.04, G, 0.02, 0, y, d / 2 - 0.035);
  // granite top (in pieces around the sink cut-out)
  const tz = 0.01, td = d + 0.02;
  if (sinkAt == null) bx(g, 'quartz', w, T, td, 0, ch, tz);
  else {
    const x0 = sinkAt - SW / 2, x1 = sinkAt + SW / 2, z0 = SZ - SD / 2, z1 = SZ + SD / 2, zb = -d / 2, zf = d / 2 + 0.02;
    bx(g, 'quartz', x0 + w / 2, T, td, (-w / 2 + x0) / 2, ch, tz);
    bx(g, 'quartz', w / 2 - x1, T, td, (x1 + w / 2) / 2, ch, tz);
    bx(g, 'quartz', SW, T, z0 - zb, sinkAt, ch, (zb + z0) / 2);
    bx(g, 'quartz', SW, T, zf - z1, sinkAt, ch, (z1 + zf) / 2);
    const by = h - SDEP;
    bx(g, 'steel', SW, 0.01, SD, sinkAt, by, SZ);
    for (const s of [-1, 1]) {
      bx(g, 'steel', 0.01, SDEP, SD, sinkAt + s * (SW / 2 - 0.005), by, SZ);
      bx(g, 'steel', SW, SDEP, 0.01, sinkAt, by, SZ + s * (SD / 2 - 0.005));
    }
    cyl(g, 'chrome', 0.035, 0.035, 0.004, sinkAt, by + 0.01, SZ, 20);
    const tz0 = z0 - 0.05; // tap behind the bowl
    cyl(g, 'blackMetal', 0.022, 0.026, 0.04, sinkAt, h, tz0);
    cyl(g, 'blackMetal', 0.013, 0.013, 0.32, sinkAt, h + 0.04, tz0, 12);
    rod(g, 'blackMetal', 0.012, 0.2, 'z', sinkAt, h + 0.35, tz0 + 0.1);
    cyl(g, 'blackMetal', 0.012, 0.014, 0.05, sinkAt, h + 0.3, tz0 + 0.19, 12);
    bx(g, 'blackMetal', 0.012, 0.012, 0.08, sinkAt + 0.03, h + 0.12, tz0 + 0.03);
  }
  if (hobAt != null) {
    g.userData.hob = bx(g, 'blackMetal', 0.74, 0.008, 0.48, hobAt, h, 0);
    const flames = new THREE.Group(), fire = new THREE.MeshBasicMaterial({ color: '#3f86ff', transparent: true, opacity: 0.9 });
    flames.visible = false; g.add(flames); g.userData.flames = flames;
    for (const [dx, dz, r] of [[-0.2, -0.1, 0.045], [0.2, -0.1, 0.045], [-0.2, 0.12, 0.04], [0.2, 0.12, 0.055]]) {
      cyl(g, 'brass', r, r, 0.015, hobAt + dx, h + 0.008, dz, 20);
      cyl(g, 'blackMetal', r * 0.6, r * 0.6, 0.01, hobAt + dx, h + 0.023, dz, 16);
      for (const [k, y] of [[0.75, 0.03], [0.6, 0.042]]) put(flames, new THREE.TorusGeometry(r * k, 0.006, 6, 28), fire, hobAt + dx, h + y, dz).rotation.x = PI / 2;
      bx(g, 'blackMetal', 0.2, 0.012, 0.012, hobAt + dx, h + 0.035, dz);
      bx(g, 'blackMetal', 0.012, 0.012, 0.2, hobAt + dx, h + 0.035, dz);
    }
    for (const dx of [-0.27, -0.09, 0.09, 0.27]) cyl(g, 'steel', 0.018, 0.018, 0.018, hobAt + dx, h + 0.008, 0.21, 16);
  }
  // backsplash up to the wall cabinets, stopping at the sides of a window behind the run (win: [x0, x1])
  for (const [a, b] of win ? [[-w / 2, win[0]], [win[1], w / 2]] : [[-w / 2, w / 2]])
    if (b > a) bx(g, 'stackWhite', b - a, 1.45 - h, 0.01, (a + b) / 2, h, -d / 2 + 0.005);
  return done(g);
}

// Wall cabinets from 1.45 m to the ceiling (h), two stacked rows of handleless pale-oak doors (push to open).
function upperCabinets({ w = 2.4, d = 0.35, h = 2.9 } = {}) {
  const g = new THREE.Group();
  const y0 = 1.45, split = 2.25, fz = d / 2 - 0.011;
  bx(g, 'whiteLaminate', w, h - y0, d - 0.02, 0, y0, -0.01);
  const n = Math.max(1, Math.round(w / 0.5)), dw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + dw * (i + 0.5);
    bx(g, 'oakPale', dw - 0.004, split - y0 - 0.004, 0.018, x, y0 + 0.002, fz);
    bx(g, 'oakPale', dw - 0.004, h - split - 0.006, 0.018, x, split + 0.002, fz);
  }
  bx(g, 'lightEmit', w - 0.04, 0.006, 0.02, 0, y0 - 0.006, d / 2 - 0.06); // under-cabinet LED strip
  return done(g);
}

// Hood built into a box faced like the wall cabinets, flush with them and up to the ceiling (h); steel underside
// with two lights. Wall at z = -0.25.
function chimney({ w = 0.75, h = 2.9 } = {}) {
  const g = new THREE.Group();
  const y0 = 1.6, d = 0.35, z = -0.075;
  bx(g, 'oakPale', w, h - y0, d, 0, y0, z);
  bx(g, 'steel', w - 0.02, 0.012, d - 0.02, 0, y0 - 0.012, z);
  for (const s of [-1, 1]) cyl(g, 'lightEmit', 0.025, 0.025, 0.004, s * w * 0.25, y0 - 0.016, z + 0.05, 16);
  return done(g);
}

function fridge({ w = 0.7, d = 0.7, h = 1.8 } = {}) {
  const g = new THREE.Group();
  const fh = 0.5, fz = d / 2 - 0.02;
  bx(g, 'steel', w, h, d - 0.04, 0, 0, -0.02);
  bx(g, 'steel', w - 0.004, h - fh - 0.036, 0.04, 0, 0.03, fz);
  bx(g, 'steel', w - 0.004, fh - 0.006, 0.04, 0, h - fh, fz);
  bx(g, 'blackMetal', w, 0.006, 0.039, 0, h - fh - 0.006, fz);
  bx(g, 'chrome', 0.02, 0.5, 0.03, w / 2 - 0.06, 0.7, d / 2 + 0.015);
  bx(g, 'chrome', 0.02, 0.25, 0.03, w / 2 - 0.06, h - fh + 0.1, d / 2 + 0.015);
  return done(g);
}

function washingMachine({ w = 0.6, d = 0.58, h = 0.85 } = {}) {
  const g = new THREE.Group();
  rbx(g, 'plastic', w, h, d, 0.02, 0, 0, 0);
  bx(g, 'steel', w - 0.04, 0.1, 0.005, 0, h - 0.12, d / 2);
  rod(g, 'chrome', 0.03, 0.02, 'z', w / 2 - 0.1, h - 0.07, d / 2 + 0.012, 20);
  bx(g, 'lightEmit', 0.08, 0.025, 0.004, -0.05, h - 0.085, d / 2 + 0.003);
  bx(g, 'plastic', 0.18, 0.06, 0.005, -w / 2 + 0.13, h - 0.1, d / 2 + 0.003);
  const y = 0.42;
  put(g, new THREE.TorusGeometry(0.17, 0.025, 12, 40), 'chrome', 0, y, d / 2 + 0.01);
  rod(g, 'blackMetal', 0.16, 0.01, 'z', 0, y, d / 2 - 0.005, 40);
  rod(g, 'glass', 0.16, 0.02, 'z', 0, y, d / 2 + 0.01, 40);
  return done(g);
}

function canvasArt({ w = 1.2, h = 0.9 } = {}) {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w);
  const x = c.getContext('2d'), r = rng(41);
  x.fillStyle = '#ebe6dc'; x.fillRect(0, 0, c.width, c.height);
  const ink = ['46,92,104', '64,118,122', '120,150,140', '38,52,70', '150,170,176', '176,140,82'];
  for (let i = 0; i < 26; i++) { // soft washes
    const cx = r() * c.width, cy = r() * c.height, rad = 60 + r() * 220, k = ink[Math.floor(r() * 5)];
    const gr = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    gr.addColorStop(0, `rgba(${k},0.22)`); gr.addColorStop(1, `rgba(${k},0)`);
    x.fillStyle = gr; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 9000; i++) { // speckles, denser towards the middle band
    const cx = r() * c.width, cy = c.height * (0.5 + (r() - 0.5) * (r() < 0.6 ? 0.6 : 1)), s0 = r() < 0.9 ? 1 + r() * 3 : 4 + r() * 9;
    x.fillStyle = `rgba(${ink[Math.floor(r() * ink.length)]},${0.35 + r() * 0.6})`;
    x.beginPath(); x.arc(cx, cy, s0 / 2, 0, PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  bx(g, 'plastic', w, h, 0.035, 0, 0, 0.0175);
  put(g, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), 0, h / 2, 0.0355);
  return done(g);
}

// ---------------------------------------------------------------- bathroom
function wc() { // wall-hung, squared rimless bowl; wall at z = -0.3. Seat at 0.49 m (comfort height)
  const g = new THREE.Group();
  const back = -0.3, L = 0.06, D = 0.54;
  rbx(g, 'ceramic', 0.36, 0.24, D, 0.06, 0, 0.17 + L, back + D / 2);
  rbx(g, 'plastic', 0.355, 0.022, D - 0.06, 0.01, 0, 0.41 + L, back + D / 2 + 0.02); // slim seat + lid
  bx(g, 'blackMetal', 0.24, 0.16, 0.01, 0, 0.92 + L, back + 0.017); // flush plate (wall tile is 12 mm), two buttons
  for (const s of [-1, 1]) bx(g, 'steel', 0.105, 0.13, 0.004, s * 0.057, 0.935 + L, back + 0.023);
  return done(g);
}

// Floating vanity: fluted pale-oak front, white quartz top, round vessel basin, wall spout, round backlit mirror.
function vanity({ w = 0.8 } = {}) {
  const g = new THREE.Group();
  const d = 0.48, y0 = 0.48, ch = 0.35, back = -d / 2, L = y0 - 0.4; // counter at 0.86 m (comfort height)
  bx(g, 'oakPale', w, ch, d - 0.03, 0, y0, -0.015);
  const n = Math.floor(w / 0.032), sw = w / n; // flutes
  for (let i = 0; i < n; i++) rbx(g, 'oakPale', sw - 0.004, ch - 0.01, 0.018, 0.006, -w / 2 + sw * (i + 0.5), y0 + 0.005, d / 2 - 0.02);
  const top = y0 + ch, ty = top + 0.02;
  bx(g, 'quartz', w + 0.01, 0.02, d, 0, top, 0);
  lathe(g, 'ceramic', [[0, 0], [0.11, 0], [0.18, 0.04], [0.2, 0.13], [0.19, 0.135], [0.17, 0.05], [0.1, 0.025], [0, 0.025]], 0, ty, 0.04);
  bx(g, 'blackMetal', 0.06, 0.2, 0.01, 0, ty + 0.2, back + 0.017); // wall mixer: plate, spout, lever on top
  bx(g, 'blackMetal', 0.022, 0.016, 0.2, 0, ty + 0.21, back + 0.1);
  bx(g, 'blackMetal', 0.012, 0.012, 0.08, 0, ty + 0.36, back + 0.05);
  const my = 1.45 + L, R = 0.32;
  rod(g, 'lightEmit', R + 0.03, 0.01, 'z', 0, my, back + 0.02, 48); // halo behind the mirror
  rod(g, 'mirror', R, 0.012, 'z', 0, my, back + 0.034, 48);
  mirror(g, new THREE.CircleGeometry(R - 0.002, 64), 0, my, back + 0.0405);
  const water = stream(g, 0.005, 0.18, 0, ty + 0.03, back + 0.19); water.visible = false; g.userData.water = water;
  return done(g);
}

// Walls at -Z (back) and -X (left), already tiled. A glossy sage stack-tile feature wall at the back, floor to
// ceiling (h), with a lit niche; frameless glass on the +Z and +X sides; ceiling rain head, hand shower on a rail,
// linear drain.
function shower({ w = 0.9, d = 0.9, h = 2.9 } = {}) {
  const g = new THREE.Group();
  const T = 0.07, zb = -d / 2 + T / 2;                     // feature wall thickness (the niche's depth)
  bx(g, 'porcelainFloor', w, 0.01, d, 0, 0, 0);
  const nx0 = -w / 2 + 0.12, nx1 = nx0 + Math.min(0.45, w - 0.45), ny0 = 1.05, ny1 = 1.35;
  for (const [x0, x1, y0, y1] of [[-w / 2, nx0, 0, h], [nx1, w / 2, 0, h], [nx0, nx1, 0, ny0], [nx0, nx1, ny1, h]])
    bx(g, 'stackSage', x1 - x0, y1 - y0, T, (x0 + x1) / 2, y0, zb);
  bx(g, 'stackSage', nx1 - nx0, ny1 - ny0, 0.005, (nx0 + nx1) / 2, ny0, -d / 2 + 0.03); // niche back (clear of the room tile)
  bx(g, 'lightEmit', nx1 - nx0 - 0.02, 0.008, 0.01, (nx0 + nx1) / 2, ny1 - 0.012, -d / 2 + 0.04);
  bx(g, 'blackMetal', w - 0.12, 0.004, 0.05, 0, 0.01, -d / 2 + T + 0.06); // linear drain
  // frameless glass: floor channels and one stabiliser bar back to the wall
  bx(g, 'glass', w, 2.0, 0.008, 0, 0.02, d / 2 - 0.004);
  bx(g, 'glass', 0.008, 2.0, d, w / 2 - 0.004, 0.02, 0);
  bx(g, 'blackMetal', w, 0.02, 0.02, 0, 0.01, d / 2 - 0.004);
  bx(g, 'blackMetal', 0.02, 0.02, d, w / 2 - 0.004, 0.01, 0);
  rod(g, 'blackMetal', 0.008, d - T, 'z', w / 2 - 0.004, 1.98, T / 2);
  bx(g, 'blackMetal', 0.012, 0.3, 0.02, w / 2 - 0.25, 0.95, d / 2 + 0.012); // door pull
  // rain head from the ceiling, hand shower on a rail beside the niche
  cyl(g, 'blackMetal', 0.01, 0.01, h - 2.2, 0, 2.2, 0, 10);
  bx(g, 'blackMetal', 0.3, 0.012, 0.3, 0, 2.19, 0);
  const rx = Math.min(w / 2 - 0.12, nx1 + 0.15), wz = -d / 2 + T;
  cyl(g, 'blackMetal', 0.011, 0.011, 0.8, rx, 0.95, wz + 0.04, 10);
  rod(g, 'blackMetal', 0.06, 0.01, 'z', rx, 0.85, wz + 0.005, 24);   // mixer
  bx(g, 'blackMetal', 0.012, 0.012, 0.08, rx, 0.845, wz + 0.05);
  cyl(g, 'blackMetal', 0.02, 0.016, 0.24, rx, 1.45, wz + 0.07, 16);  // hand shower
  const rain = new THREE.Group(); rain.visible = false; g.add(rain); g.userData.rain = rain;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) stream(rain, 0.0025, 2.18, -0.12 + i * 0.048, 0.01, -0.12 + j * 0.048);
  return done(g);
}

function geyser() {
  const g = new THREE.Group();
  cyl(g, 'plastic', 0.18, 0.18, 0.5, 0, 1.65, 0, 28);
  bx(g, 'blackMetal', 0.3, 0.04, 0.02, 0, 1.85, -0.17);
  for (const s of [-1, 1]) cyl(g, 'chrome', 0.01, 0.01, 0.3, s * 0.06, 1.35, 0, 8);
  bx(g, 'lightEmit', 0.02, 0.02, 0.005, 0, 1.75, 0.18);
  return done(g);
}

function towelRail({ w = 0.6 } = {}) {
  const g = new THREE.Group();
  const y = 1.2;
  for (const s of [-1, 1]) rod(g, 'chrome', 0.012, 0.1, 'z', (s * w) / 2, y, 0, 10);
  rod(g, 'chrome', 0.012, w, 'x', 0, y, 0.04, 12);
  for (const s of [-1, 1]) bx(g, 'linenWhite', w - 0.12, 0.5, 0.012, 0, y - 0.5, 0.04 + s * 0.015);
  return done(g);
}

// ---------------------------------------------------------------- lights / services
function ceilingLight({ r = 0.25, h = 2.95 } = {}) {
  const g = new THREE.Group();
  cyl(g, 'plastic', r, r, 0.035, 0, h - 0.035, 0, 40);
  cyl(g, 'lightEmit', r - 0.02, r - 0.02, 0.004, 0, h - 0.038, 0, 40);
  return done(g);
}

function pendant({ h = 2.95, drop = 0.9 } = {}) {
  const g = new THREE.Group();
  const sh = 0.2, top = h - 0.02 - drop;
  cyl(g, 'blackMetal', 0.06, 0.06, 0.02, 0, h - 0.02, 0, 24);
  cyl(g, 'blackMetal', 0.003, 0.003, drop, 0, top, 0, 6);
  const geo = new THREE.CylinderGeometry(0.05, 0.22, sh, 32, 1, true);
  put(g, geo, 'blackMetal', 0, top - sh / 2, 0);
  put(g, geo, sided('brass', THREE.BackSide), 0, top - sh / 2, 0).scale.setScalar(0.985);
  put(g, new THREE.SphereGeometry(0.045, 16, 12), 'lightEmit', 0, top - sh / 2 - 0.03, 0);
  return done(g);
}

function ceilingFan({ h = 2.95 } = {}) {
  const g = new THREE.Group();
  cyl(g, 'plastic', 0.07, 0.05, 0.06, 0, h - 0.06, 0, 20);
  cyl(g, 'plastic', 0.012, 0.012, 0.3, 0, h - 0.36, 0, 10);
  const rotor = new THREE.Group();
  rotor.position.y = h - 0.42;
  g.add(rotor);
  cyl(rotor, 'plastic', 0.11, 0.11, 0.12, 0, -0.06, 0, 28);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i * 2 * PI) / 3;
    rotor.add(arm);
    bx(arm, 'chrome', 0.16, 0.012, 0.035, 0.12, -0.03, 0);
    bx(arm, 'oak', 0.46, 0.008, 0.13, 0.39, -0.03, 0).rotation.x = 0.12;
  }
  g.userData.rotor = rotor; // spin rotor.rotation.y in the render loop
  return done(g);
}

function splitAC({ w = 0.9 } = {}) {
  const g = new THREE.Group();
  rbx(g, 'plastic', w, 0.3, 0.22, 0.04, 0, 2.1, 0);
  bx(g, 'blackMetal', w - 0.1, 0.03, 0.02, 0, 2.12, 0.1);
  bx(g, 'lightEmit', 0.04, 0.012, 0.004, w / 2 - 0.12, 2.2, 0.111);
  return done(g);
}

// ---------------------------------------------------------------- doors / outdoors
// Origin at the HINGE, bottom; leaf runs along +X; thickness centred on z=0.
function doorLeaf({ w = 0.9, h = 2.1, t = 0.035, style = 'flush' } = {}) {
  const g = new THREE.Group();
  const m = { flush: 'oak', bath: 'whiteLaminate', main: 'walnut' }[style] || 'oak';
  bx(g, m, w, h, t, w / 2, 0, 0);
  const hx = w - 0.07, hy = 1.0;
  const levers = style === 'main' ? [-1] : [-1, 1];
  for (const s of levers) {
    rod(g, 'chrome', 0.025, 0.01, 'z', hx, hy, s * (t / 2 + 0.005), 20);
    rod(g, 'chrome', 0.008, 0.04, 'z', hx, hy, s * (t / 2 + 0.02), 8);
    bx(g, 'chrome', 0.13, 0.018, 0.018, hx - 0.055, hy - 0.009, s * (t / 2 + 0.045));
  }
  if (style === 'main') {
    bx(g, 'brass', 0.02, 0.9, 0.02, w - 0.1, 0.6, t / 2 + 0.05);
    for (const y of [0.6, 1.5]) bx(g, 'brass', 0.02, 0.02, 0.05, w - 0.1, y, t / 2 + 0.025);
    for (const y of [0.5, 1.05, 1.6]) bx(g, 'brass', w - 0.3, 0.006, 0.002, w / 2 - 0.05, y, t / 2 + 0.001);
  }
  return done(g);
}

function railingGlass({ l = 2, h = 1.1 } = {}) {
  const g = new THREE.Group();
  bx(g, 'steel', l, 0.1, 0.08, 0, 0, 0);
  bx(g, 'glass', l, h - 0.15, 0.012, 0, 0.1, 0);
  rod(g, 'steel', 0.025, l, 'x', 0, h - 0.025, 0, 16);
  return done(g);
}

function planterBox({ w = 1, d = 0.4, h = 0.45 } = {}) {
  const g = new THREE.Group();
  bx(g, 'blackMetal', w, h - 0.04, d, 0, 0, 0);
  for (const s of [-1, 1]) {
    bx(g, 'blackMetal', w, 0.04, 0.02, 0, h - 0.04, s * (d / 2 - 0.01));
    bx(g, 'blackMetal', 0.02, 0.04, d - 0.04, s * (w / 2 - 0.01), h - 0.04, 0);
  }
  bx(g, 'soil', w - 0.04, 0.01, d - 0.04, 0, h - 0.04, 0);
  const r = rng(w * 1000 + d * 100 + 7), n = Math.max(2, Math.round(w / 0.3));
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + ((i + 0.5) * w) / n + (r() - 0.5) * 0.05;
    for (let k = 0; k < 3; k++) {
      const rad = 0.1 + r() * 0.08;
      const b = put(g, new THREE.IcosahedronGeometry(rad, 1), 'leaf', cx + (r() - 0.5) * 0.12, h - 0.03 + rad * 0.8 + k * 0.08, (r() - 0.5) * (d - 0.15));
      b.scale.y = 0.8;
    }
  }
  return done(g);
}

function pottedPlant({ h = 1.2 } = {}) {
  const g = new THREE.Group();
  lathe(g, 'terracotta', [[0, 0], [0.13, 0], [0.17, 0.3], [0.18, 0.32], [0.16, 0.32], [0.155, 0.3], [0, 0.3]], 0, 0, 0);
  cyl(g, 'soil', 0.155, 0.155, 0.01, 0, 0.29, 0, 24);
  const r = rng(h * 1000 + 3);
  for (let i = 0; i < 3; i++) {
    const s = cyl(g, 'walnut', 0.008, 0.012, h * 0.45, (r() - 0.5) * 0.06, 0.3, (r() - 0.5) * 0.06, 6);
    s.rotation.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
  }
  for (let i = 0; i < 7; i++) {
    const a = r() * 2 * PI, rr = r() * 0.15, rad = 0.12 + r() * 0.1;
    put(g, new THREE.IcosahedronGeometry(rad, 1), 'leaf', Math.cos(a) * rr, h * (0.55 + r() * 0.35), Math.sin(a) * rr).scale.y = 0.85;
  }
  return done(g);
}

// Home temple: closed cabinet base, open lit niche, stepped shikhara top with a brass finial.
function mandir({ w = 0.6, d = 0.4, h = 1.2 } = {}) {
  const g = new THREE.Group();
  const baseH = 0.75, roofH = Math.min(0.2, h - baseH - 0.25), nTop = h - roofH, nh = nTop - baseH, post = 0.05;
  bx(g, 'blackMetal', w - 0.04, 0.05, d - 0.04, 0, 0, -0.01);
  bx(g, 'walnut', w, baseH - 0.05, d - 0.02, 0, 0.05, -0.01);
  for (const s of [-1, 1]) {
    bx(g, 'oak', w / 2 - 0.006, baseH - 0.07, 0.015, (s * w) / 4, 0.06, d / 2 - 0.0075);
    put(g, new THREE.SphereGeometry(0.012, 10, 8), 'brass', s * 0.04, 0.45, d / 2 + 0.01);
  }
  // niche
  bx(g, 'oak', w, 0.025, d, 0, baseH, 0);
  bx(g, 'walnut', w - 2 * post, nh, 0.02, 0, baseH, -d / 2 + 0.01);
  for (const s of [-1, 1]) {
    bx(g, 'walnut', post, nh, d, s * (w / 2 - post / 2), baseH, 0);
    cyl(g, 'brass', 0.012, 0.012, nh - 0.05, s * (w / 2 - post - 0.02), baseH + 0.025, d / 2 - 0.03, 10);
  }
  bx(g, 'walnut', w + 0.02, 0.04, d + 0.02, 0, nTop, 0);
  const R = (w - 2 * post) / 2 - 0.01, sy = Math.min(1, (nh - 0.02) / R); // brass arch, squashed to fit the niche
  put(g, new THREE.TorusGeometry(R, 0.008, 8, 32, PI), 'brass', 0, nTop - R * sy + 0.005, d / 2 - 0.01).scale.y = sy;
  bx(g, 'lightEmit', w - 2 * post - 0.04, 0.008, 0.015, 0, nTop - 0.01, d / 2 - 0.06); // LED under the top
  bx(g, 'brass', 0.16, 0.04, 0.1, 0, baseH + 0.025, -d / 2 + 0.1); // pedestal
  // diya with a small flame, and a hanging bell
  cyl(g, 'brass', 0.04, 0.025, 0.015, 0.1, baseH + 0.025, d / 2 - 0.09, 16);
  put(g, new THREE.SphereGeometry(0.008, 8, 6), 'lightEmit', 0.1, baseH + 0.05, d / 2 - 0.09).scale.y = 2;
  cyl(g, 'brass', 0.002, 0.002, 0.12, -w / 2 + post + 0.06, nTop - 0.12, d / 2 - 0.08, 4);
  cyl(g, 'brass', 0.012, 0.035, 0.05, -w / 2 + post + 0.06, nTop - 0.17, d / 2 - 0.08, 16);
  // stepped shikhara
  let y = nTop + 0.04;
  const step = (roofH - 0.04) / 4;
  for (const f of [0.85, 0.6, 0.38]) { bx(g, 'walnut', w * f, step, d * f, 0, y, 0); y += step; }
  cyl(g, 'brass', 0, 0.035, step * 0.7, 0, y, 0, 16);
  put(g, new THREE.SphereGeometry(0.015, 10, 8), 'brass', 0, y + step * 0.7, 0);
  return done(g);
}

// ---------------------------------------------------------------- people
// A 1.74 m adult, front +Z, feet on y = 0. userData.pose(phase, amount) swings arms and legs (amount 0 = standing).
function person({ h = 1.74, shirt = '#41607e', trousers = '#2d3036', skin = '#b67f5c', hair = '#1b1612' } = {}) {
  const g = new THREE.Group(), body = new THREE.Group();
  body.scale.setScalar(h / 1.74); g.add(body);
  const sm = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const S = sm(shirt, 0.9), T = sm(trousers, 0.85), K = sm(skin, 0.6), shoe = sm('#231c17', 0.5);
  const cap = (p, m, r, len, y) => put(p, new THREE.CapsuleGeometry(r, len, 6, 14), m, 0, y, 0);
  const hips = [], knees = [], shoulders = [], elbows = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.095, 0.9, 0); body.add(hip); hips.push(hip);
    cap(hip, T, 0.07, 0.3, -0.21);                                   // thigh
    const knee = new THREE.Group(); knee.position.y = -0.43; hip.add(knee); knees.push(knee);
    cap(knee, T, 0.055, 0.3, -0.2);                                  // shin
    rbx(knee, shoe, 0.1, 0.08, 0.26, 0.03, 0, -0.47, 0.05);
    const sh = new THREE.Group(); sh.position.set(s * 0.225, 1.43, 0); sh.rotation.z = s * 0.06; body.add(sh); shoulders.push(sh);
    put(sh, new THREE.SphereGeometry(0.055, 14, 10), S);
    cap(sh, S, 0.047, 0.2, -0.14);                                   // upper arm in a sleeve
    const el = new THREE.Group(); el.position.y = -0.29; sh.add(el); elbows.push(el);
    cap(el, K, 0.038, 0.2, -0.13);                                   // forearm
    put(el, new THREE.SphereGeometry(0.045, 12, 10), K, 0, -0.3, 0.005).scale.set(0.8, 1.2, 0.6);
  }
  rbx(body, T, 0.34, 0.2, 0.21, 0.06, 0, 0.84, 0);                   // pelvis
  rbx(body, S, 0.38, 0.5, 0.22, 0.08, 0, 0.98, 0);                   // torso
  cyl(body, K, 0.05, 0.055, 0.1, 0, 1.45, 0, 12);                    // neck
  put(body, new THREE.SphereGeometry(0.1, 24, 18), K, 0, 1.635, 0.01).scale.set(0.95, 1.05, 1.05); // head, top at 1.74
  const hr = put(body, new THREE.SphereGeometry(0.106, 24, 12, 0, PI * 2, 0, PI * 0.52), sm(hair, 0.7), 0, 1.64, -0.005);
  hr.scale.set(0.97, 1.05, 1.07); hr.rotation.x = -0.35;              // hairline up at the front, down at the nape
  for (const s of [-1, 1]) put(body, new THREE.SphereGeometry(0.012, 8, 6), 'blackMetal', s * 0.035, 1.65, 0.108);
  g.userData.pose = (ph, a) => { // a: 0 standing, 1 walking, 2 running (bigger stride, bent arms, lean)
    const w = Math.min(a, 1), r = Math.max(0, Math.min(a, 2) - 1), sw = Math.sin(ph) * (w + 0.5 * r);
    const knee = (c) => w * (0.1 + 0.55 * Math.max(0, c)) + r * (0.25 + 0.8 * Math.max(0, c));
    hips[0].rotation.x = -0.42 * sw; hips[1].rotation.x = 0.42 * sw;
    knees[0].rotation.x = knee(Math.cos(ph)); knees[1].rotation.x = knee(-Math.cos(ph));
    shoulders[0].rotation.x = 0.35 * sw * (1 + 0.5 * r); shoulders[1].rotation.x = -0.35 * sw * (1 + 0.5 * r);
    elbows[0].rotation.x = elbows[1].rotation.x = -0.12 - 0.2 * w - 0.9 * r;
    body.rotation.x = 0.12 * r;
  };
  const eye = new THREE.Object3D(); eye.position.set(0, 1.63, 0.09); body.add(eye); g.userData.eye = eye;
  // After pose(): blend (t, 0..1) into sitting on a seat whose top is at y, lying on a bed whose top is at y, or
  // washing at a basin. Sitting: the thighs rest on the seat, the shins stand upright and the feet land flat on the
  // floor, so the seat height decides the thigh angle (level when the seat is at the knee, 0.47 m less the thigh).
  const lerp = (a, b, k) => a + (b - a) * k;
  g.userData.use = (t, kind, y = 0) => {
    let hip = 0, knee = 0, sh = 0, el = -0.12, lean = 0, by = 0, bz = 0;
    if (kind === 'sit') {
      const hy = y + 0.07, a = Math.asin(Math.max(-0.7, Math.min(0.7, (hy - 0.47) / 0.43)));
      hip = -(PI / 2 - a); knee = PI / 2 - a; sh = -0.45; el = -0.95; lean = -0.06; by = hy - 0.9;
    } else if (kind === 'lie') { lean = -PI / 2; by = y + 0.09; bz = 0.9; el = -0.2; } // pivots at the soles; hips end at the origin
    else if (kind === 'wash') { sh = -0.75; el = -0.85; lean = 0.2; knee = 0.06; }
    for (const j of hips) j.rotation.x = lerp(j.rotation.x, hip, t);
    for (const j of knees) j.rotation.x = lerp(j.rotation.x, knee, t);
    for (const j of shoulders) j.rotation.x = lerp(j.rotation.x, sh, t);
    for (const j of elbows) j.rotation.x = lerp(j.rotation.x, el, t);
    body.rotation.x = lerp(body.rotation.x, lean, t);
    body.position.set(0, by * t, bz * t);
  };
  g.userData.pose(0, 0);
  return done(g);
}

export { WATER };
export const F = {
  person,
  mandir,
  bed, nightstand, tableLamp, wardrobe, rug, curtains,
  tvUnit, tv, wallPanel, canvasArt, sofa, armchair, coffeeTable, sideTable, diningTable, diningChair, sideboard, shoeCabinet,
  counterRun, upperCabinets, chimney, fridge, washingMachine,
  wc, vanity, shower, geyser, towelRail,
  ceilingLight, pendant, ceilingFan, splitAC,
  doorLeaf, railingGlass, planterBox, pottedPlant,
};
