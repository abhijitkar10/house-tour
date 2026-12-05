// Shared PBR material library. Geometry UVs are in metres; `tile` = metres per texture repeat.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
let aniso = 8;
export const setAniso = (n) => { aniso = n; };

// name: { tex: Poly Haven id, maps: which maps to use, tile (m), color tint, rough/metal multipliers, extra }
const DEFS = {
  paint:        { tex: 'painted_plaster_wall', maps: ['nor'], tile: 2, color: '#eeeae2', rough: 0.9, normalScale: 0.25 },
  paintAccent:  { tex: 'painted_plaster_wall', maps: ['nor'], tile: 2, color: '#a9a596', rough: 0.9, normalScale: 0.25 },
  ceiling:      { tex: 'white_plaster_02', maps: ['nor'], tile: 1, color: '#f6f5f1', rough: 0.95, normalScale: 0.15 },
  floorTile:    { canvas: vitrifiedTile, tile: 1.6, color: '#ffffff', rough: 0.2 },  // 800 mm glossy vitrified tiles
  floorWood:    { tex: 'laminate_floor_02', maps: ['diff', 'nor', 'rough'], tile: 1.7, color: '#ffffff', rough: 0.8 },
  // Modern tiling: large-format 600 x 1200 matte porcelain (bath walls and floors, kitchen floor) and glossy vertical
  // stack-bond 75 x 300 tiles with a handmade tone shift (kitchen backsplash, shower feature walls).
  porcelainWall:  { canvas: () => slabTile([228, 222, 213], 31), tile: 1.2, rough: 0.5 },
  porcelainFloor: { canvas: () => slabTile([172, 165, 156], 47), tile: 1.2, rough: 0.6 },
  stackWhite:     { canvas: () => stackTile([238, 233, 222], 5), tile: 0.6, rough: 0.12, clearcoat: 1, bump: 0.6 },
  stackSage:      { canvas: () => stackTile([116, 134, 112], 9), tile: 0.6, rough: 0.12, clearcoat: 1, bump: 0.6 },
  quartz:         { color: '#eeebe5', rough: 0.18 },
  matteCharcoal:  { color: '#3b3c3d', rough: 0.6 },
  deck:         { tex: 'wood_floor_deck', maps: ['diff', 'nor', 'rough'], tile: 1.8, color: '#ffffff', rough: 0.9 },
  grass:        { tex: 'leafy_grass', maps: ['diff', 'nor', 'rough'], tile: 2, color: '#ffffff', rough: 1 },
  oak:          { tex: 'oak_veneer_01', maps: ['diff', 'nor', 'rough'], tile: 1.83, color: '#ffffff', rough: 0.7 },
  walnut:       { tex: 'walnut_veneer', maps: ['diff', 'nor', 'rough'], tile: 1.8, color: '#ffffff', rough: 0.6 },
  whiteLaminate:{ color: '#f1eee8', rough: 0.45 },
  greyLaminate: { color: '#5b5f63', rough: 0.4 },
  granite:      { tex: 'grey_cartago_02', maps: ['diff', 'nor'], tile: 1.7, color: '#4a4a4a', rough: 0.22 },
  marble:       { tex: 'marble_01', maps: ['diff', 'nor'], tile: 1.5, color: '#ffffff', rough: 0.18 },
  fabricGrey:   { tex: 'rough_linen', maps: ['nor', 'rough'], tile: 0.27, color: '#8b8e90', rough: 1 },
  fabricBeige:  { tex: 'rough_linen', maps: ['nor', 'rough'], tile: 0.27, color: '#cdbfa8', rough: 1 },
  // House palette (60-30-10): warm-white walls + ivory floor (60), wood + oatmeal/camel upholstery (30),
  // one earth-tone accent per room + brass (10). Warm walls -> keep the secondary warm (olive, rust, camel).
  fabricOatmeal:{ tex: 'rough_linen', maps: ['nor', 'rough'], tile: 0.27, color: '#c4b294', rough: 1 },
  fabricCamel:  { tex: 'rough_linen', maps: ['nor', 'rough'], tile: 0.27, color: '#a07a55', rough: 1 },
  velvetOchre:  { tex: 'velour_velvet', maps: ['nor', 'rough'], tile: 0.28, color: '#a8741f', rough: 1, sheen: '#e2bd6e' },
  velvetOlive:  { tex: 'velour_velvet', maps: ['nor', 'rough'], tile: 0.28, color: '#5a6235', rough: 1, sheen: '#a9b07a' },
  velvetRust:   { tex: 'velour_velvet', maps: ['nor', 'rough'], tile: 0.28, color: '#87432a', rough: 1, sheen: '#cf8a66' },
  velvetTeal:   { tex: 'velour_velvet', maps: ['nor', 'rough'], tile: 0.28, color: '#2c5a5c', rough: 1, sheen: '#7fa8a6' },
  paintSage:    { tex: 'painted_plaster_wall', maps: ['nor'], tile: 2, color: '#a9b096', rough: 0.9, normalScale: 0.25 },
  paintClay:    { tex: 'painted_plaster_wall', maps: ['nor'], tile: 2, color: '#c29a80', rough: 0.9, normalScale: 0.25 },
  // Living + baths after the inspiration photo: ivory boucle, pale oak, whitewashed ledgestone, charred-wood beam,
  // silver-grey velvet drapes, blue-grey velvet cushions, matte black metal.
  fabricIvory:  { tex: 'wool_boucle', maps: ['nor', 'rough'], tile: 0.2, color: '#e9e1d1', rough: 1 },
  velvetMist:   { tex: 'velour_velvet', maps: ['nor', 'rough'], tile: 0.28, color: '#8c9ba4', rough: 1, sheen: '#cfdae0' },
  velvetSilver: { tex: 'velour_velvet', maps: ['nor', 'rough'], tile: 0.28, color: '#a5a49f', rough: 1, sheen: '#deded8' },
  oakPale:      { tex: 'white_oak_veneer', maps: ['diff', 'nor', 'rough'], tile: 1.8, color: '#f3efe9', rough: 0.75 },
  charredWood:  { tex: 'walnut_veneer', maps: ['diff', 'nor', 'rough'], tile: 1.2, color: '#5c4e45', rough: 0.85 },
  stoneWhite:   { canvas: ledgeStone, tile: 1.2, color: '#ffffff', rough: 0.95, bump: 4 },
  linenWhite:   { tex: 'cotton_jersey', maps: ['nor', 'rough'], tile: 0.26, color: '#f2efe9', rough: 1 },
  duvet:        { tex: 'quatrefoil_jacquard_fabric', maps: ['nor', 'rough'], tile: 0.28, color: '#e4ddd0', rough: 1 },
  velvet:       { tex: 'velour_velvet', maps: ['nor', 'rough'], tile: 0.28, color: '#3f5a4c', rough: 1, sheen: '#9fb8a8' },
  leather:      { tex: 'brown_leather', maps: ['diff', 'nor', 'rough'], tile: 0.4, color: '#ffffff', rough: 0.8 },
  rug:          { tex: 'poly_wool_herringbone', maps: ['diff', 'nor', 'rough'], tile: 0.27, color: '#ffffff', rough: 1 },
  rug2:         { tex: 'hessian_230', maps: ['diff', 'nor', 'rough'], tile: 0.27, color: '#ffffff', rough: 1 },
  steel:        { color: '#b9bdc1', metal: 1, rough: 0.32 },
  chrome:       { color: '#eeeeee', metal: 1, rough: 0.06 },
  blackMetal:   { color: '#1c1c1c', metal: 0.6, rough: 0.45 },
  brass:        { color: '#c9a25a', metal: 1, rough: 0.28 },
  ceramic:      { color: '#f8f8f6', rough: 0.08, clearcoat: 1 },
  glass:        { color: '#dfeaee', rough: 0.03, transparent: 0.16 },
  mirror:       { color: '#ffffff', metal: 1, rough: 0.01 },
  screen:       { color: '#060708', rough: 0.12, clearcoat: 1 },
  plastic:      { color: '#f3f3f1', rough: 0.5 },
  lightEmit:    { color: '#ffffff', emissive: '#fff1d6', emissiveIntensity: 2.2, rough: 1 },
  leaf:         { color: '#3e6a33', rough: 0.6, side: THREE.DoubleSide },
  soil:         { color: '#3a2a1f', rough: 1 },
  terracotta:   { color: '#b2623b', rough: 0.85 },
};

const cache = {};

function loadMap(mat, slot, url, srgb, tile) {
  loader.load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / tile, 1 / tile);
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    mat[slot] = t;
    mat.needsUpdate = true;
  }); // on error the material just keeps its flat colour
}

export function M(name) {
  if (cache[name]) return cache[name];
  const d = DEFS[name];
  if (!d) throw new Error('unknown material ' + name);
  const physical = d.clearcoat || d.sheen || d.transparent;
  const mat = new (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
    color: d.color || '#ffffff',
    roughness: d.rough ?? 0.8,
    metalness: d.metal ?? 0,
    side: d.side ?? THREE.FrontSide,
  });
  if (d.emissive) { mat.emissive.set(d.emissive); mat.emissiveIntensity = d.emissiveIntensity; }
  if (d.clearcoat) { mat.clearcoat = d.clearcoat; mat.clearcoatRoughness = 0.05; }
  if (d.sheen) { mat.sheen = 1; mat.sheenRoughness = 0.5; mat.sheenColor.set(d.sheen); }
  if (d.transparent) { mat.transparent = true; mat.opacity = d.transparent; mat.depthWrite = false; mat.envMapIntensity = 1.5; }
  if (d.canvas) {
    const t = new THREE.CanvasTexture(d.canvas());
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / d.tile, 1 / d.tile);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    mat.map = t;
    if (d.bump) { mat.bumpMap = t; mat.bumpScale = d.bump; }
  }
  if (d.tex) {
    const base = `assets/tex/${d.tex}/`;
    if (d.maps.includes('diff')) loadMap(mat, 'map', base + 'diff.jpg', true, d.tile);
    if (d.maps.includes('nor')) {
      loadMap(mat, 'normalMap', base + 'nor.jpg', false, d.tile);
      const s = d.normalScale ?? 1; mat.normalScale.set(s, s);
    }
    if (d.maps.includes('rough')) loadMap(mat, 'roughnessMap', base + 'rough.jpg', false, d.tile);
  }
  mat.name = name;
  return (cache[name] = mat);
}

// 2 x 2 ivory tiles with faint veining and thin grout; the canvas covers 1.6 m.
function vitrifiedTile() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const x0 = tx * S / 2, y0 = ty * S / 2, n = S / 2;
    const shade = 212 + Math.floor(rnd() * 8);
    g.fillStyle = `rgb(${shade},${shade - 5},${shade - 13})`; g.fillRect(x0, y0, n, n);
    g.save(); g.beginPath(); g.rect(x0, y0, n, n); g.clip();
    for (let v = 0; v < 7; v++) {
      g.strokeStyle = `rgba(150,140,125,${0.05 + rnd() * 0.08})`; g.lineWidth = 0.6 + rnd() * 1.8;
      g.beginPath(); g.moveTo(x0 + rnd() * n, y0);
      g.bezierCurveTo(x0 + rnd() * n, y0 + n * 0.3, x0 + rnd() * n, y0 + n * 0.7, x0 + rnd() * n, y0 + n); g.stroke();
    }
    g.restore();
  }
  g.fillStyle = '#b9ae9c';
  for (let i = 0; i <= 2; i++) { g.fillRect(i * S / 2 - 1, 0, 2, S); g.fillRect(0, i * S / 2 - 1, S, 2); }
  return c;
}

// Large-format porcelain: two 600 x 1200 tiles across a 1.2 m canvas, a soft stone/concrete cloud, thin grout.
function slabTile([r, g0, b], seed) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let t = 0; t < 2; t++) {
    const x0 = (t * S) / 2, k = Math.floor((rnd() - 0.5) * 6);
    g.fillStyle = `rgb(${r + k},${g0 + k},${b + k})`; g.fillRect(x0, 0, S / 2, S);
    g.save(); g.beginPath(); g.rect(x0, 0, S / 2, S); g.clip();
    for (let i = 0; i < 60; i++) { // cloudy body
      const cx = x0 + rnd() * (S / 2), cy = rnd() * S, rad = 60 + rnd() * 220, a = 0.015 + rnd() * 0.025;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad), tone = rnd() < 0.5 ? '255,255,255' : '150,142,132';
      gr.addColorStop(0, `rgba(${tone},${a})`); gr.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = gr; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(80,74,66,${rnd() * 0.12})`; g.fillRect(x0 + rnd() * (S / 2), rnd() * S, 1.5, 1.5); }
    g.restore();
  }
  g.fillStyle = `rgb(${r - 34},${g0 - 34},${b - 34})`; // 2 mm grout
  for (const x of [0, S / 2, S]) g.fillRect(x - 1, 0, 2, S);
  for (const y of [0, S]) g.fillRect(0, y - 1, S, 2);
  return c;
}

// Glossy finger tiles, stacked vertically: 8 x 2 per 0.6 m canvas, each a slightly different tone with soft
// pillowed edges (the canvas is also the bump map, so the darker grout reads as recessed).
function stackTile([r, g0, b], seed) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = `rgb(${r - 70},${g0 - 70},${b - 70})`; g.fillRect(0, 0, S, S);
  const W = S / 8, Hh = S / 2, gap = 4;
  for (let row = 0; row < 2; row++) for (let col = 0; col < 8; col++) {
    const x0 = col * W + gap / 2, y0 = row * Hh + gap / 2, w = W - gap, h = Hh - gap, k = Math.floor((rnd() - 0.5) * 22);
    const base = [r + k, g0 + k, b + k];
    g.fillStyle = `rgb(${base})`; g.fillRect(x0, y0, w, h);
    const sh = g.createLinearGradient(x0, 0, x0 + w, 0); // pillowed edges
    sh.addColorStop(0, 'rgba(0,0,0,0.10)'); sh.addColorStop(0.12, 'rgba(0,0,0,0)'); sh.addColorStop(0.88, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.10)');
    g.fillStyle = sh; g.fillRect(x0, y0, w, h);
    for (let i = 0; i < 6; i++) { // glaze pooling
      const cx = x0 + rnd() * w, cy = y0 + rnd() * h, rad = 10 + rnd() * 40, gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      const tone = rnd() < 0.5 ? '255,255,255' : '0,0,0';
      gr.addColorStop(0, `rgba(${tone},0.06)`); gr.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = gr; g.fillRect(x0, y0, w, h);
    }
  }
  return c;
}

// Whitewashed stacked ledgestone: thin courses of random-length stones, deep dark joints (also the bump map).
function ledgeStone() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  let seed = 23; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#857f76'; g.fillRect(0, 0, S, S);
  const rows = []; let y = 0;
  while (y < S) { const h = 14 + rnd() * rnd() * 90; rows.push(h); y += h; }
  const k = S / y; y = 0; // scale the courses so they tile vertically
  for (const h0 of rows) {
    const h = h0 * k;
    let x = -rnd() * 200;
    while (x < S) {
      const w = 90 + rnd() * 420, v = 206 + Math.floor(rnd() * 40), gap = 2 + rnd() * 5;
      for (const ox of [0, S]) { // wrap the stone across the right edge
        if (x + w - ox <= 0) continue;
        const x0 = x - ox + gap / 2, y0 = y + gap / 2, sh = g.createLinearGradient(0, y0, 0, y0 + h - gap);
        sh.addColorStop(0, `rgb(${v + 12},${v + 9},${v + 3})`); sh.addColorStop(1, `rgb(${v - 22},${v - 26},${v - 32})`);
        g.fillStyle = sh; // lit top edge, shaded underside: reads as relief
        g.fillRect(x0, y0, w - gap, h - gap);
        for (let i = 0; i < (w * h) / 90; i++) { // pitted surface
          const a = rnd() * 0.18, sx = x - ox + gap / 2 + rnd() * (w - gap), sy = y + gap / 2 + rnd() * (h - gap);
          g.fillStyle = rnd() < 0.5 ? `rgba(90,84,76,${a})` : `rgba(255,252,246,${a})`;
          g.fillRect(sx, sy, 1 + rnd() * 4, 1 + rnd() * 3);
        }
      }
      x += w;
    }
    y += h;
  }
  return c;
}

// BoxGeometry with UVs in metres on every face, so tiled textures keep real-world scale.
export function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // face order: +x, -x, +y, -y, +z, -z ; 4 verts each
  const scale = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * scale[f][0], uv.getY(i) * scale[f][1]);
    }
  }
  return g;
}
