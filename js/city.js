// Real surroundings: buildings, roads, water and greens from OpenStreetMap (© OpenStreetMap contributors, ODbL),
// pre-converted to tour coordinates by tools/fetch_city.py. Heights are mapped levels where OSM has them,
// otherwise footprint-based estimates.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M } from './materials.js';

const pairs = (a, from) => { const p = []; for (let i = from; i + 1 < a.length; i += 2) p.push(new THREE.Vector2(a[i], a[i + 1])); return p; };
const signedArea = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;

// Flat polygons lying on the ground (shape points are (x, -z) so the face points up after rotateX(-90°)).
function flatPolys(polys, y) {
  const gs = polys.map((p) => new THREE.ShapeGeometry(new THREE.Shape(p.map((v) => new THREE.Vector2(v.x, -v.y)))).rotateX(-Math.PI / 2));
  const g = mergeGeometries(gs); g.translate(0, y, 0); return g;
}

// Ribbons along polylines ([width, x0, z0, x1, z1, ...]), mitred at bends.
function ribbons(lines, y, colorOf) {
  const pos = [], col = [], c = new THREE.Color();
  for (const l of lines) {
    const w = l[0] / 2, p = pairs(l, 1);
    if (p.length < 2) continue;
    c.set(colorOf(l[0]));
    const side = p.map((v, i) => {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
      const d = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize();
      return new THREE.Vector2(-d.y, d.x).multiplyScalar(w);
    });
    for (let i = 0; i + 1 < p.length; i++) {
      const L = [p[i].clone().add(side[i]), p[i + 1].clone().add(side[i + 1])];
      const R = [p[i].clone().sub(side[i]), p[i + 1].clone().sub(side[i + 1])];
      for (const v of [R[0], L[0], L[1], R[0], L[1], R[1]]) { pos.push(v.x, y, v.y); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const offsetMat = (m, k) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: k, polygonOffsetUnits: k });

export function buildCity(scene, d, groundY, facadeMap) {
  // buildings: one mesh of walls (facade texture, 1 texel row per floor) + one of flat roofs
  const wp = [], wuv = [], wc = [], rp = [], rc = [];
  const tints = ['#ffffff', '#efe8dc', '#e1e4e6', '#f4ecdf', '#d9dbd3'].map((t) => new THREE.Color(t));
  const roofTint = new THREE.Color('#b8b3a8');
  for (const b of d.buildings) {
    let p = pairs(b, 2);
    if (p.length < 3) continue;
    if (signedArea(p) > 0) p = p.reverse(); // walls face outward
    const h = b[0], y0 = groundY, y1 = groundY + h, t = tints[b[1]];
    let u = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[(i + 1) % p.length], len = a.distanceTo(c);
      const q = [[a, u, 0], [c, u + len, 0], [c, u + len, h], [a, u, h]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [v, uu, hh] = q[k];
        wp.push(v.x, y0 + hh, v.y); wuv.push(uu / 12.8, hh / 12.4); wc.push(t.r, t.g, t.b);
      }
      u += len;
    }
    for (const f of THREE.ShapeUtils.triangulateShape(p, [])) {
      const [A, B, C] = f.map((i) => p[i]);
      const up = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y) > 0; // y of (B-A)x(C-A)
      for (const v of up ? [A, B, C] : [A, C, B]) { rp.push(v.x, y1, v.y); rc.push(roofTint.r * t.r, roofTint.g * t.g, roofTint.b * t.b); }
    }
  }
  const geo = (pos, colr, uv) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };
  scene.add(new THREE.Mesh(geo(wp, wc, wuv), new THREE.MeshStandardMaterial({ map: facadeMap, vertexColors: true, roughness: 0.85 })));
  scene.add(new THREE.Mesh(geo(rp, rc), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));

  // ground cover: greens, water, canals, then roads on top (polygon offset instead of height gaps)
  const water = offsetMat(new THREE.MeshStandardMaterial({ color: '#4a6466', roughness: 0.06 }), -3);
  scene.add(new THREE.Mesh(flatPolys(d.green.map((g) => pairs(g, 0)), groundY), offsetMat(M('grass'), -1)));
  scene.add(new THREE.Mesh(flatPolys(d.water.map((g) => pairs(g, 0)), groundY), water));
  scene.add(new THREE.Mesh(ribbons(d.streams, groundY, () => '#4a6466'), water));
  scene.add(new THREE.Mesh(ribbons(d.roads, groundY, (w) => (w >= 6.5 ? '#3f4144' : '#5a5b5b')),
    offsetMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), -4)));

  // trees: avenue rows along bigger roads, clumps in greens, scattered over open ground; kept off buildings
  const CELL = 4, R = 1800, N = Math.ceil((2 * R) / CELL), busy = new Uint8Array(N * N);
  const cell = (x, z) => { const i = Math.floor((x + R) / CELL), j = Math.floor((z + R) / CELL); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  const mark = (pts, pad) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const v of pts) { x0 = Math.min(x0, v.x); z0 = Math.min(z0, v.y); x1 = Math.max(x1, v.x); z1 = Math.max(z1, v.y); }
    for (let x = x0 - pad; x <= x1 + pad; x += CELL) for (let z = z0 - pad; z <= z1 + pad; z += CELL) { const k = cell(x, z); if (k >= 0) busy[k] = 1; }
  };
  // scanline fill: a long thin canal (Kestopur Khal spans ~23 km) must not block its whole bounding box
  const fill = (p) => {
    const zs = p.map((v) => v.y), j0 = Math.max(0, Math.floor((Math.min(...zs) + R) / CELL)), j1 = Math.min(N - 1, Math.floor((Math.max(...zs) + R) / CELL));
    for (let j = j0; j <= j1; j++) {
      const z = -R + (j + 0.5) * CELL, xs = [];
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        if ((a.y > z) !== (b.y > z)) xs.push(a.x + ((z - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.max(xs[k], -R) - CELL; x <= Math.min(xs[k + 1], R) + CELL; x += CELL) { const c = cell(x, z); if (c >= 0) busy[c] = 1; }
    }
  };
  d.buildings.forEach((b) => mark(pairs(b, 2), 2));
  d.water.forEach((g) => fill(pairs(g, 0)));
  for (const l of [...d.roads, ...d.streams]) {
    const p = pairs(l, 1);
    for (let i = 0; i + 1 < p.length; i++) for (let s = 0, n = Math.ceil(p[i].distanceTo(p[i + 1]) / 2); s <= n; s++) {
      const v = p[i].clone().lerp(p[i + 1], s / n); mark([v], l[0] / 2);
    }
  }
  mark([new THREE.Vector2(-60, -40), new THREE.Vector2(40, 80)], 0); // the compound
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spots = [];
  const plant = (x, z, size) => { const k = cell(x, z); if (k >= 0 && !busy[k] && Math.hypot(x, z) < R) { busy[k] = 1; spots.push([x, z, size]); } };
  for (const l of d.roads) {
    if (l[0] < 6) continue;
    const p = pairs(l, 1);
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i], b = p[i + 1], len = a.distanceTo(b), dir = b.clone().sub(a).normalize(), nrm = new THREE.Vector2(-dir.y, dir.x);
      for (let s = 6; s < len; s += 16) for (const sg of [-1, 1]) {
        const v = a.clone().addScaledVector(dir, s).addScaledVector(nrm, sg * (l[0] / 2 + 3));
        plant(v.x, v.y, 2.5 + rnd() * 1.5);
      }
    }
  }
  for (const g of d.green) {
    const p = pairs(g, 0), box = new THREE.Box2().setFromPoints(p), n = Math.min(60, Math.abs(signedArea(p)) / 180);
    for (let i = 0; i < n; i++) {
      const x = box.min.x + rnd() * (box.max.x - box.min.x), z = box.min.y + rnd() * (box.max.y - box.min.y);
      plant(x, z, 2.5 + rnd() * 2.5);
    }
  }
  for (let i = 0; i < 9000 && spots.length < 6500; i++) {
    const a = rnd() * Math.PI * 2, r = 70 + Math.sqrt(rnd()) * (R - 70);
    if (rnd() < 0.55) plant(Math.cos(a) * r, Math.sin(a) * r, 2.5 + rnd() * 3);
  }
  const greens = ['#3d5a2e', '#4a6634', '#56703a', '#3a5230'].map((t) => new THREE.Color(t));
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  spots.forEach(([x, z, k], i) => {
    trees.setMatrixAt(i, m.compose(v.set(x, groundY + k * 1.1, z), q, s.set(k, k * 0.85, k)));
    trees.setColorAt(i, greens[i % greens.length]);
  });
  scene.add(trees);
}
