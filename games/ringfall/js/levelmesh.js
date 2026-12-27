// levelmesh.js — turns the level grid into 3D geometry, paints every texture in code
// (there are no image files) and adds the set dressing: lamps, doors, ship, planet.
import * as THREE from '../vendor/three.module.min.js';
import { CS, F, DEEP } from './level.js';
import { rng } from './util.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

export const ZONES = [
  { name: 'DOCK 7', wall: 0x9db4be, floor: 0x8a989e, trim: 0x35e0ff, map: '#2f6875' },
  { name: 'SECURITY', wall: 0xb0b3aa, floor: 0x94978d, trim: 0xffe9b8, map: '#6a6c60' },
  { name: 'HYDROPONICS', wall: 0x98b8a0, floor: 0x829688, trim: 0x6dff9c, map: '#2f7a4e' },
  { name: 'REACTOR ANNEX', wall: 0xa29dcc, floor: 0x8582aa, trim: 0xa07bff, map: '#5a4fa0' },
  { name: 'FOUNDRY', wall: 0xb99a82, floor: 0x978070, trim: 0xff7a2e, map: '#8a5636' },
  { name: 'LIFT', wall: 0xd6dadd, floor: 0xb4b8bb, trim: 0xffffff, map: '#8d9296' },
  // Mission 2
  { name: 'OUTER HULL', wall: 0xaab2b8, floor: 0x8d9499, trim: 0xffb347, map: '#56646b' },
  { name: 'AIRLOCK', wall: 0xc2b98f, floor: 0x9c9678, trim: 0xffd84a, map: '#807a52' },
  { name: 'TRANSIT HALL', wall: 0x9fb2c8, floor: 0x8590a0, trim: 0x4aa8ff, map: '#3f5f8a' },
  { name: 'TRAM CONTROL', wall: 0xc0b08a, floor: 0x9a8f74, trim: 0xffc94a, map: '#8a7440' },
  { name: 'CORE RELAY', wall: 0xb898a4, floor: 0x94808a, trim: 0xff4a6a, map: '#8a3f55' },
  // Mission 3
  { name: 'HUB STATION', wall: 0xc9ced2, floor: 0xa4a9ad, trim: 0x9fd8ff, map: '#7f8a92' },
  { name: 'COOLANT GALLERY', wall: 0x8fb0b4, floor: 0x7c9396, trim: 0x4ae0d0, map: '#2f7672' },
  { name: 'CORE LOCK', wall: 0xb8a890, floor: 0x948a78, trim: 0xffb04a, map: '#80683f' },
  { name: 'ANVIL CORE', wall: 0x8e8a94, floor: 0x716e78, trim: 0xff5a2a, map: '#8a3a20' },
  { name: 'STORM VAULT', wall: 0xcfd6c8, floor: 0xa8b0a0, trim: 0x8dffb0, map: '#4f8a60' },
];

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10);            // pipes: scaled to radius and length
const DISC = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);        // lamp lenses: scaled into flat ovals
const glowCache = new Map();
export function glow(hex, k = 2) {
  const key = hex + ':' + k;
  if (!glowCache.has(key)) glowCache.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }));
  return glowCache.get(key);
}
export function box(parent, mat, w, h, d, x, y, z) {
  const m = new THREE.Mesh(BOX, mat);
  m.scale.set(w, h, d); m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// The same, with softened edges: used for machines and guns so they do not look cut from blocks.
const RBOX = new RoundedBoxGeometry(1, 1, 1, 2, 0.13);
export function rbox(parent, mat, w, h, d, x, y, z) {
  const m = new THREE.Mesh(RBOX, mat);
  m.scale.set(w, h, d); m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// ---- textures, all drawn on canvases ---------------------------------------
function cv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function speckle(g, s, n, a, R) {
  for (let i = 0; i < n; i++) {
    const v = (R() * 255) | 0;
    g.fillStyle = `rgba(${v},${v},${v},${a})`;
    g.fillRect(R() * s, R() * s, 1 + R() * 2, 1 + R() * 2);
  }
}
// Turn a grey height picture (white = raised) into a normal map, so flat walls catch the light like panelled metal.
export function normalFromHeight(hc, strength) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = cv(w, h), g = out.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = -(H(x + 1, y) - H(x - 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(out, false);
}
// Plating for machines and guns: pale metal with seams, rivets and wear, tinted by each material's own colour.
let ARMOR = null;
export function armorTex() {
  if (ARMOR) return ARMOR;
  const s = 256, c = cv(s), g = c.getContext('2d'), R = rng(77);
  g.fillStyle = '#d9dcdf'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) { const v = 150 + R() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},0.08)`; g.fillRect(R() * s, R() * s, 2 + R() * 22, 1); }   // brushed grain
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(40,44,48,${0.05 + R() * 0.1})`; g.beginPath(); g.ellipse(R() * s, R() * s, 6 + R() * 26, 4 + R() * 14, R() * 3, 0, 7); g.fill(); }  // grime
  g.strokeStyle = 'rgba(20,24,28,0.75)'; g.lineWidth = 2;
  for (const v of [64, 176]) { g.beginPath(); g.moveTo(0, v); g.lineTo(s, v); g.stroke(); g.beginPath(); g.moveTo(v + 22, 0); g.lineTo(v + 22, s); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
  for (const v of [66.5, 178.5]) { g.beginPath(); g.moveTo(0, v); g.lineTo(s, v); g.stroke(); }
  g.fillStyle = 'rgba(20,24,28,0.7)';
  for (let x = 16; x < s; x += 48) for (const y of [56, 72, 168, 184]) { g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 40; i++) { const x = R() * s, y = R() * s, a = R() * 6.3, l = 3 + R() * 14; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }  // scratches
  ARMOR = tex(c);
  return ARMOR;
}
// Honeycomb for energy shields.
let HEX = null;
export function hexTex() {
  if (HEX) return HEX;
  const w = 256, h = 222, c = cv(w, h), g = c.getContext('2d');
  g.fillStyle = '#04121c'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#bfe9ff'; g.lineWidth = 3; g.shadowColor = '#6cc8ff'; g.shadowBlur = 6;
  const r = 37, dx = r * Math.sqrt(3), dy = r * 1.5;
  for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) {
    const cx = i * dx + (j & 1 ? dx / 2 : 0), cy = j * dy;
    g.beginPath();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.stroke();
  }
  HEX = tex(c);
  return HEX;
}
const grey = (v) => `rgb(${v},${v},${v})`;
const rm = (rough, metal) => `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;   // green = roughness, blue = metalness

let TEX = null;
function makeTextures(R) {
  if (TEX) return TEX;
  const T = TEX = {};
  // Three canvases are painted together for each surface: colour, height (white = raised, turned into a normal map)
  // and roughness/metal. `plate` draws one raised or sunk plate on all three, with its edge shading baked into the
  // colour so the relief still reads on the Fast setting, which has no normal maps.
  const trio = (s, base, rough, metal) => {
    const c = cv(s), g = c.getContext('2d'), hc = cv(s), hg = hc.getContext('2d'), rc = cv(s), rg = rc.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, s, s); hg.fillStyle = grey(128); hg.fillRect(0, 0, s, s); rg.fillStyle = rm(rough, metal); rg.fillRect(0, 0, s, s);
    return { s, g, hg, rg, c, hc, rc };
  };
  // depth > 0 stands proud, depth < 0 is sunk. shade is how much darker (or lighter, if negative) the plate is than its surround.
  const plate = (t, x, y, w, h, depth, shade = 0, rough = null, metal = 0.5) => {
    const { g, hg, rg } = t, e = 3;
    hg.fillStyle = grey(128 + depth * 100); hg.fillRect(x, y, w, h);
    if (shade) { g.fillStyle = shade > 0 ? `rgba(0,0,0,${shade})` : `rgba(255,255,255,${-shade})`; g.fillRect(x, y, w, h); }
    if (rough !== null) { rg.fillStyle = rm(rough, metal); rg.fillRect(x, y, w, h); }
    const up = depth > 0;      // light comes from above: a raised plate is bright on top and dark underneath, a sunk one the reverse
    g.fillStyle = up ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.6)'; g.fillRect(x, y, w, e);
    g.fillStyle = up ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.16)'; g.fillRect(x, y + h - e, w, e);
    g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(x, y, 2, h); g.fillRect(x + w - 2, y, 2, h);
    if (!up) { const gr = g.createLinearGradient(0, y, 0, y + Math.min(h, 26)); gr.addColorStop(0, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, y, w, Math.min(h, 26)); }
  };
  const bolt = (t, x, y, r = 3) => { t.g.fillStyle = 'rgba(8,10,12,0.9)'; t.g.beginPath(); t.g.arc(x, y, r, 0, 7); t.g.fill(); t.g.fillStyle = 'rgba(255,255,255,0.22)'; t.g.beginPath(); t.g.arc(x - 0.6, y - 0.8, r * 0.45, 0, 7); t.g.fill(); t.hg.fillStyle = grey(235); t.hg.beginPath(); t.hg.arc(x, y, r + 1, 0, 7); t.hg.fill(); };
  const wear = (t, n, R) => {   // streaks of grime running down, scuffs and bare-metal chips
    const { s, g, rg } = t;
    for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + R() * 0.05})`; g.fillRect(R() * s, R() * s, 2 + R() * 5, 30 + R() * 150); }
    for (let i = 0; i < n * 2; i++) { const x = R() * s, y = R() * s, l = 4 + R() * 18; g.strokeStyle = `rgba(210,220,228,${0.05 + R() * 0.12})`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (R() - 0.5) * 4); g.stroke(); }
    for (let i = 0; i < n; i++) { const x = R() * s, y = R() * s, r = 8 + R() * 30; rg.fillStyle = `rgba(0,${(90 + R() * 60) | 0},200,0.35)`; rg.beginPath(); rg.ellipse(x, y, r, r * 0.5, R() * 3, 0, 7); rg.fill(); }
  };
  { // wall: one tile is 4 m x 4 m (128 px to the metre). Two bays, each a frame holding sunk, ribbed plates;
    // a heavy base band, a header band with vents, and one small status light.
    const t = trio(512, '#7f868c', 0.62, 0.45), { s, g, hg, rg } = t;
    speckle(g, s, 3200, 0.05, R); speckle(hg, s, 2600, 0.03, R);
    const e = cv(s), eg = e.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, s, s);
    for (let q = 0; q < 2; q++) {
      const x = q * 256;
      // the bay's frame: seams all round
      g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(x, 0, 3, s); g.fillRect(x + 253, 0, 3, s); hg.fillStyle = grey(30); hg.fillRect(x, 0, 4, s); hg.fillRect(x + 252, 0, 4, s);
      // header band (top 0.6 m): a raised rail with a row of vent slots
      plate(t, x + 6, 6, 244, 62, 0.25, -0.03, 0.5, 0.6);
      for (let k = 0; k < 9; k++) plate(t, x + 30 + k * 22, 24, 12, 26, -0.6, 0.5, 0.8, 0.2);
      bolt(t, x + 16, 16); bolt(t, x + 240, 16); bolt(t, x + 16, 58); bolt(t, x + 240, 58);
      // main field (0.6 to 3.0 m)
      if (q === 0) {
        // a tall sunk plate with six raised ribs, like a louvred locker door
        plate(t, x + 22, 84, 212, 290, -0.5, 0.2, 0.7, 0.35);
        for (let k = 0; k < 6; k++) { plate(t, x + 46, 106 + k * 42, 164, 22, 0.35, -0.05, 0.45, 0.65); }
        bolt(t, x + 34, 96); bolt(t, x + 222, 96); bolt(t, x + 34, 362); bolt(t, x + 222, 362);
      } else {
        // two plates: a plain one with stencilled lettering, and a hatch with a handle and hinges
        plate(t, x + 22, 84, 212, 130, -0.4, 0.14, 0.66, 0.4);
        g.fillStyle = 'rgba(225,232,238,0.5)'; g.font = '700 26px "Chakra Petch", "Trebuchet MS", sans-serif'; g.fillText('KH-7', x + 40, 128);
        g.font = '600 12px "Chakra Petch", "Trebuchet MS", sans-serif'; g.fillStyle = 'rgba(225,232,238,0.38)'; g.fillText('SERVICE BAY  04 / 12', x + 40, 148); g.fillText('NO STEP', x + 40, 196);
        for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? 'rgba(20,22,24,0.75)' : 'rgba(232,178,52,0.75)'; g.fillRect(x + 150 + k * 10, 180, 10, 20); }
        plate(t, x + 22, 228, 212, 146, -0.5, 0.22, 0.7, 0.35);
        plate(t, x + 40, 246, 176, 110, 0.3, -0.04, 0.5, 0.6);
        plate(t, x + 180, 284, 22, 34, 0.5, 0.25, 0.35, 0.8);                                   // handle
        for (const y of [252, 330]) plate(t, x + 34, y, 16, 20, 0.5, 0.2, 0.4, 0.8);            // hinges
        bolt(t, x + 50, 256); bolt(t, x + 206, 256); bolt(t, x + 50, 346); bolt(t, x + 206, 346);
      }
      // base band (bottom 1.0 m): a thick raised plinth with a recessed kick strip and tie-down bolts
      plate(t, x + 6, 388, 244, 118, 0.3, 0.08, 0.5, 0.65);
      plate(t, x + 20, 404, 216, 44, -0.4, 0.3, 0.75, 0.3);
      for (let k = 0; k < 5; k++) plate(t, x + 34 + k * 40, 414, 26, 24, 0.25, -0.03, 0.5, 0.6);
      plate(t, x + 6, 478, 244, 28, 0.2, 0.3, 0.4, 0.8);                                         // scuffed kick plate
      for (let k = 0; k < 4; k++) bolt(t, x + 30 + k * 65, 464, 3.4);
    }
    // the status light: one small lamp in the header of the first bay
    g.fillStyle = '#f2f8ff'; g.fillRect(14, 30, 9, 14); eg.fillStyle = '#fff'; eg.fillRect(14, 30, 9, 14);
    hg.fillStyle = grey(60); hg.fillRect(12, 28, 13, 18);
    wear(t, 50, R);
    T.wall = tex(t.c); T.wallN = normalFromHeight(t.hc, 3.0); T.wallR = tex(t.rc, false); T.wallGlow = tex(e);
  }
  { // floor: one tile is 4 m x 4 m: four 2 m deck plates with bevelled seams, tread bars along two edges,
    // a slatted drain in one plate, and worn patches that have gone shiny
    const t = trio(512, '#6a7076', 0.55, 0.5), { s, g, hg, rg } = t;
    for (let i = 0; i < 30; i++) { // polished patches (wrapped so the tile repeats cleanly)
      const x = R() * s, y = R() * s, r = 30 + R() * 80;
      for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
        const gr = rg.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, 'rgba(0,92,170,0.4)'); gr.addColorStop(1, 'rgba(0,92,170,0)');
        rg.fillStyle = gr; rg.beginPath(); rg.arc(x + ox, y + oy, r, 0, 7); rg.fill();
      }
    }
    for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) {
      const x = q * 256, y = r * 256;
      g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + R() * 0.05})`; g.fillRect(x, y, 256, 256);
      g.strokeStyle = 'rgba(4,6,8,0.95)'; g.lineWidth = 5; g.strokeRect(x + 2.5, y + 2.5, 251, 251);
      hg.strokeStyle = grey(18); hg.lineWidth = 7; hg.strokeRect(x + 3, y + 3, 250, 250);
      rg.strokeStyle = rm(0.92, 0.1); rg.lineWidth = 6; rg.strokeRect(x + 3, y + 3, 250, 250);
      g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 1.5; g.strokeRect(x + 8, y + 8, 240, 240);
      hg.strokeStyle = grey(170); hg.lineWidth = 4; hg.strokeRect(x + 9, y + 9, 238, 238);
      for (const [a, b] of [[20, 20], [236, 20], [20, 236], [236, 236]]) bolt(t, x + a, y + b, 3.2);
      if ((r + q) % 2 === 0) { // tread bars along the plate's lower edge
        for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + 36 + k * 13.5, y + 196, 8, 26); hg.fillStyle = grey(200); hg.fillRect(x + 35 + k * 13.5, y + 195, 10, 28); }
      }
      if (r === 1 && q === 1) { // a drain grate
        plate(t, x + 150, y + 40, 72, 110, -0.6, 0.5, 0.8, 0.3);
        for (let k = 0; k < 8; k++) plate(t, x + 156, y + 46 + k * 13, 60, 6, 0.4, -0.12, 0.4, 0.8);
      }
      if (r === 0 && q === 1) { // a hatch outline with a pull ring
        g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 3; g.strokeRect(x + 60, y + 60, 136, 136); hg.strokeStyle = grey(40); hg.lineWidth = 4; hg.strokeRect(x + 60, y + 60, 136, 136);
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.beginPath(); g.arc(x + 128, y + 128, 11, 0, 7); g.stroke(); hg.beginPath(); hg.arc(x + 128, y + 128, 11, 0, 7); hg.stroke();
      }
    }
    speckle(g, s, 3200, 0.06, R); speckle(hg, s, 2600, 0.03, R);
    for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.ellipse(R() * s, R() * s, 14 + R() * 40, 8 + R() * 22, R() * 3, 0, 7); g.fill(); }   // stains
    wear(t, 30, R);
    T.floor = tex(t.c); T.floorN = normalFromHeight(t.hc, 2.0); T.floorR = tex(t.rc, false);
  }
  { // ceiling: one tile is 2 m x 2 m: a sunk panel with ribs across it, framed by the beams built in 3D
    const t = trio(256, '#565c62', 0.8, 0.3), { s, g, hg } = t;
    plate(t, 10, 10, 236, 236, -0.5, 0.25, 0.85, 0.2);
    for (let k = 0; k < 5; k++) plate(t, 26, 30 + k * 42, 204, 16, 0.3, -0.04, 0.6, 0.5);
    for (const [a, b] of [[18, 18], [238, 18], [18, 238], [238, 238]]) bolt(t, a, b, 2.6);
    speckle(g, s, 900, 0.06, R);
    T.ceil = tex(t.c); T.ceilN = normalFromHeight(t.hc, 2.4);
  }
  { // cargo crate: one face is 2 m
    const s = 256, c = cv(s), g = c.getContext('2d'), hc = cv(s), hg = hc.getContext('2d');
    g.fillStyle = '#6f7663'; g.fillRect(0, 0, s, s);                      // drab olive container paint
    hg.fillStyle = grey(120); hg.fillRect(0, 0, s, s);
    speckle(g, s, 1400, 0.07, R);
    g.strokeStyle = '#23261f'; g.lineWidth = 14; g.strokeRect(7, 7, s - 14, s - 14);
    hg.strokeStyle = grey(215); hg.lineWidth = 16; hg.strokeRect(8, 8, s - 16, s - 16);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 6; hg.strokeStyle = grey(50); hg.lineWidth = 7;
    for (let x = 52; x < s - 30; x += 38) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x, s - 22); g.stroke(); hg.beginPath(); hg.moveTo(x, 22); hg.lineTo(x, s - 22); hg.stroke(); }
    g.fillStyle = '#c8632a'; g.fillRect(22, 150, s - 44, 34);
    hg.fillStyle = grey(150); hg.fillRect(22, 150, s - 44, 34);
    g.fillStyle = '#1c1a14'; g.font = 'bold 26px sans-serif'; g.fillText('KH-7  ORE', 60, 177);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + R() * 0.08})`; g.fillRect(R() * s, R() * s, 3 + R() * 6, 20 + R() * 90); }   // grime
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(14, 14, s - 28, 3);
    T.crate = tex(c); T.crateN = normalFromHeight(hc, 2.0);
  }
  { // planter soil with leaves
    const s = 256, c = cv(s), g = c.getContext('2d');
    g.fillStyle = '#2b2a20'; g.fillRect(0, 0, s, s);
    speckle(g, s, 1500, 0.12, R);
    for (let i = 0; i < 150; i++) {
      g.fillStyle = ['#2f8f4a', '#49b862', '#7bdc7a', '#1f6a3a'][(R() * 4) | 0];
      g.beginPath(); g.ellipse(R() * s, R() * s, 6 + R() * 12, 3 + R() * 5, R() * 3.14, 0, 7); g.fill();
    }
    g.strokeStyle = '#11150f'; g.lineWidth = 10; g.strokeRect(0, 0, s, s);
    T.soil = tex(c);
  }
  { // molten slag
    const s = 256, c = cv(s), g = c.getContext('2d');
    g.fillStyle = '#7a1e05'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      const x = R() * s, y = R() * s, r = 10 + R() * 36;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, R() < 0.3 ? 'rgba(255,240,170,0.9)' : 'rgba(255,150,40,0.8)'); gr.addColorStop(1, 'rgba(255,90,10,0)');
      g.fillStyle = gr;
      for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill(); }
    }
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(30,8,2,0.75)'; g.beginPath(); g.ellipse(R() * s, R() * s, 8 + R() * 26, 4 + R() * 9, R() * 3, 0, 7); g.fill(); }
    T.lava = tex(c);
  }
  { // solar panel: dark blue cells
    const s = 256, c = cv(s), g = c.getContext('2d');
    g.fillStyle = '#0c1640'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = `rgba(70,110,255,${0.10 + R() * 0.16})`; g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); }
    g.strokeStyle = 'rgba(190,210,255,0.55)'; g.lineWidth = 2;
    for (let k = 0; k <= 8; k += 4) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32, s); g.moveTo(0, k * 32); g.lineTo(s, k * 32); g.stroke(); }
    T.solar = tex(c);
  }
  { // the far hull of the ring, seen from a long way off: panels and scattered window lights
    const w = 1024, h = 256, c = cv(w, h), g = c.getContext('2d');
    g.fillStyle = '#18242b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const v = 18 + R() * 30;
      g.fillStyle = `rgb(${v},${v + 10},${v + 16})`; g.fillRect(((R() * 32) | 0) * 32, ((R() * 8) | 0) * 32, 32 * (1 + ((R() * 3) | 0)), 32);
    }
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
    for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let i = 0; i < 520; i++) {
      g.fillStyle = ['#ffd9a0', '#9fe8ff', '#ffffff', '#ff9a6a'][(R() * 4) | 0];
      g.globalAlpha = 0.35 + R() * 0.65; g.fillRect(R() * w, R() * h, 2 + R() * 3, 1.5 + R() * 1.5);
    }
    g.globalAlpha = 1;
    T.band = tex(c);
  }
  return T;
}
function signTexture(text, colour) {
  const c = cv(512, 96), g = c.getContext('2d');
  g.fillStyle = 'rgba(6,16,18,0.92)'; g.fillRect(0, 0, 512, 96);
  g.strokeStyle = colour; g.lineWidth = 4; g.strokeRect(5, 5, 502, 86);
  g.fillStyle = colour; g.font = '600 50px "Chakra Petch", "Trebuchet MS", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 51);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const hexCss = (h) => '#' + h.toString(16).padStart(6, '0');


// ---- the grid mesh ----------------------------------------------------------
const SLAB = 1.2;      // thickness of an outdoor hull plate
const BASE = -15;      // how far building walls run down below the hull plates
export function buildWorld(L, scene) {
  const R = rng(7), T = makeTextures(R);
  const root = new THREE.Group(); scene.add(root);
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8, metalness: 0.1, vertexColors: true }, o));
  const mats = {};
  // Rooms are dark gunmetal; a zone keeps only a hint of its own colour in the metal, and shows it in its small lights.
  const tone = (hex, base, k) => new THREE.Color(base).lerp(new THREE.Color(hex), k);
  ZONES.forEach((z0, k) => {
    const zn = { trim: z0.trim, wall: tone(z0.wall, 0x70777d, 0.3), floor: tone(z0.floor, 0x646a70, 0.25) };
    mats['wall' + k] = std({ map: T.wall, emissiveMap: T.wallGlow, emissive: new THREE.Color(zn.trim), emissiveIntensity: 3, color: zn.wall,
      normalMap: T.wallN, roughnessMap: T.wallR, metalnessMap: T.wallR, roughness: 1, metalness: 1, envMapIntensity: 0.6 });
    mats['floor' + k] = std({ map: T.floor, color: zn.floor, normalMap: T.floorN, roughnessMap: T.floorR, metalnessMap: T.floorR, roughness: 1, metalness: 1, envMapIntensity: 0.9 });
    mats['ceil' + k] = std({ map: T.ceil, color: zn.wall, roughness: 0.85, metalness: 0.3, normalMap: T.ceilN, envMapIntensity: 0.4 });
  });
  mats.crate = std({ map: T.crate, roughness: 0.72, normalMap: T.crateN, envMapIntensity: 0.5 });
  mats.plant = std({ map: T.soil, emissive: 0x0c2a12, emissiveIntensity: 1 });
  mats.planter = std({ map: T.wall, color: 0x66786c, normalMap: T.wallN });
  mats.lava = new THREE.MeshBasicMaterial({ map: T.lava, color: new THREE.Color(2.6, 1.5, 0.8) });
  mats.slab = std({ map: T.ceil, color: 0x9aa4ab, roughness: 0.7, metalness: 0.35, normalMap: T.ceilN });
  mats.roof = std({ map: T.ceil, color: 0x7d868c, roughness: 0.85, normalMap: T.ceilN });
  mats.edge = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb347).multiplyScalar(1.5) });

  const B = {};
  const bucket = (n) => B[n] || (B[n] = { p: [], n: [], u: [], c: [], t: [] });
  // Each corner is [x, y, z, u, v, shade]. The tangent (the direction the texture's u runs in) is worked out from the
  // normal: along +x on floors, ceilings and north/south walls, along +z on east/west walls. The surface relief needs it.
  const quad = (b, v, nx, ny, nz) => {
    const tx = nx ? 0 : 1, tz = nx ? 1 : 0, tw = ny ? -ny : nx ? -nx : nz;
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const q = v[k];
      b.p.push(q[0], q[1], q[2]); b.n.push(nx, ny, nz); b.u.push(q[3], q[4]); b.c.push(q[5], q[5], q[5]); b.t.push(tx, 0, tz, tw);
    }
  };
  const open = (x, z) => L.inb(x, z) && !L.solid[L.i(x, z)];
  const runs = [];       // every full-height indoor wall edge: where the pilasters, pipes and braces go
  // [dx, dz, ax, az, bx, bz]: the wall edge A->B (cell-corner offsets) for a neighbour in that direction
  const SIDES = [[1, 0, 1, 0, 1, 1], [-1, 0, 0, 1, 0, 0], [0, 1, 1, 1, 0, 1], [0, -1, 0, 0, 1, 0]];

  for (let z = 0; z < L.h; z++) for (let x = 0; x < L.w; x++) {
    const i = L.i(x, z);
    const X0 = x * CS, X1 = X0 + CS, Z0 = z * CS, Z1 = Z0 + CS;
    if (!open(x, z)) {
      // the roof of a building, seen from the hull outside
      const rh = L.roof[i];
      if (rh > 0) quad(bucket('roof'), [[X0, rh, Z0, X0 * 0.5, Z0 * 0.5, 0.8], [X0, rh, Z1, X0 * 0.5, Z1 * 0.5, 0.8], [X1, rh, Z1, X1 * 0.5, Z1 * 0.5, 0.8], [X1, rh, Z0, X1 * 0.5, Z0 * 0.5, 0.8]], 0, 1, 0);
      continue;
    }
    const f = L.floor[i], h = L.ceil[i], zn = L.zone[i], fg = L.flags[i];
    const sky = !!(fg & F.SKY), isVoid = !!(fg & F.VOID);
    if (!isVoid) {
      // floor, with darker corners where walls meet it
      const high = (a, b) => !open(a, b) || L.floor[L.i(a, b)] > f + 0.4;
      const ao = (sx, sz) => {
        const s1 = high(x + sx, z), s2 = high(x, z + sz), c = high(x + sx, z + sz);
        return s1 && s2 ? 0.42 : 1 - 0.19 * (s1 + s2 + c);
      };
      const fname = fg & F.HAZARD ? 'lava' : fg & F.CRATE ? 'crate' : fg & F.PLANT ? 'plant' : 'floor' + zn;
      const us = fg & (F.CRATE | F.PLANT) ? 1 / CS : 0.25;
      quad(bucket(fname), [
        [X0, f, Z0, X0 * us, Z0 * us, ao(-1, -1)], [X0, f, Z1, X0 * us, Z1 * us, ao(-1, 1)],
        [X1, f, Z1, X1 * us, Z1 * us, ao(1, 1)], [X1, f, Z0, X1 * us, Z0 * us, ao(1, -1)]], 0, 1, 0);
      if (sky) { // underside of the hull plate
        const u = f - SLAB;
        quad(bucket('slab'), [[X0, u, Z0, X0 * 0.5, Z0 * 0.5, 0.5], [X1, u, Z0, X1 * 0.5, Z0 * 0.5, 0.5], [X1, u, Z1, X1 * 0.5, Z1 * 0.5, 0.5], [X0, u, Z1, X0 * 0.5, Z1 * 0.5, 0.5]], 0, -1, 0);
      }
    }
    if (!sky) {
      const low = (a, b) => !open(a, b) || L.ceil[L.i(a, b)] < h - 0.4;
      const ac = (sx, sz) => {
        const s1 = low(x + sx, z), s2 = low(x, z + sz), c = low(x + sx, z + sz);
        return s1 && s2 ? 0.45 : 1 - 0.17 * (s1 + s2 + c);
      };
      quad(bucket('ceil' + zn), [
        [X0, h, Z0, X0 * 0.5, Z0 * 0.5, ac(-1, -1)], [X1, h, Z0, X1 * 0.5, Z0 * 0.5, ac(1, -1)],
        [X1, h, Z1, X1 * 0.5, Z1 * 0.5, ac(1, 1)], [X0, h, Z1, X0 * 0.5, Z1 * 0.5, ac(-1, 1)]], 0, -1, 0);
    }
    // walls toward each neighbour
    for (const [dx, dz, ax, az, bx, bz] of SIDES) {
      const AX = X0 + ax * CS, AZ = Z0 + az * CS, BX = X0 + bx * CS, BZ = Z0 + bz * CS;
      const wall = (y0, y1, name, vs = 0.25, v0 = 0) => {
        if (y1 - y0 < 0.01) return;
        const b = bucket(name), us2 = name === 'crate' ? 1 / CS : 0.25;
        const ua = (AX + AZ) * us2, ub = (BX + BZ) * us2;
        const seg = (a, c, ca, cc) => quad(b, [
          [AX, a, AZ, ua, (a - v0) * vs, ca], [BX, a, BZ, ub, (a - v0) * vs, ca],
          [BX, c, BZ, ub, (c - v0) * vs, cc], [AX, c, AZ, ua, (c - v0) * vs, cc]], -dx, 0, -dz);
        if (y1 - y0 > 2.4) { seg(y0, y0 + 1, 0.5, 0.95); seg(y0 + 1, y1 - 1, 0.95, 0.95); seg(y1 - 1, y1, 0.95, 0.68); }
        else seg(y0, y1, 0.6, 0.9);
      };
      const nx = x + dx, nz = z + dz;
      if (!open(nx, nz)) {
        if (sky) { // outdoors only buildings are drawn; the edge of the map is not
          const rh = L.inb(nx, nz) ? L.roof[L.i(nx, nz)] : 0;
          if (rh > 0) { if (isVoid) wall(BASE, 0, 'slab', 0.5); wall(isVoid ? 0 : f, rh, 'wall' + zn); }
        } else if (L.inb(nx, nz) && (L.flags[L.i(nx, nz)] & F.WINDOW)) { wall(f, f + 1, 'wall' + zn); wall(h - 2.5, h, 'wall' + zn); }
        else { wall(f, h, 'wall' + zn); if (h - f >= 2.6) runs.push([AX, AZ, BX, BZ, -dx, -dz, f, h, zn]); }
        continue;
      }
      const ni = L.i(nx, nz), nf = L.floor[ni], nh = L.ceil[ni], nfg = L.flags[ni];
      if (isVoid) { // looking at the side of a hull plate from open space
        if (!(nfg & F.VOID)) wall(nf - SLAB, nf, 'slab', 0.5);
        continue;
      }
      if (nfg & F.VOID) { // a lit strip along every edge you can fall off
        const w = 0.14, y = f + 0.012;
        const ix = AX - dx * w, iz = AZ - dz * w, jx = BX - dx * w, jz = BZ - dz * w;
        quad(bucket('edge'), [[AX, y, AZ, 0, 0, 1], [BX, y, BZ, 0, 0, 1], [jx, y, jz, 0, 0, 1], [ix, y, iz, 0, 0, 1]], 0, 1, 0);
        continue;
      }
      if (nf > f) {
        if (nfg & F.CRATE) wall(f, Math.min(nf, h), 'crate', 1 / 1.2, f);
        else if (nfg & F.PLANT) wall(f, Math.min(nf, h), 'planter', 0.25, f - 3.2);
        else wall(f, Math.min(nf, h), 'wall' + L.zone[ni]);
      }
      if (sky) { if (!(nfg & F.SKY)) wall(Math.max(nh, f), L.roof[ni] || nh, 'wall' + zn); }
      else if (nh < h) wall(Math.max(nh, f), h, 'wall' + zn);
    }
  }
  for (const name in B) {
    const b = B[name], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    g.setAttribute('tangent', new THREE.Float32BufferAttribute(b.t, 4));
    g.userData.own = true;
    const m = new THREE.Mesh(g, mats[name]);
    m.matrixAutoUpdate = false;
    if (mats[name].isMeshStandardMaterial) { m.castShadow = name !== 'roof'; m.receiveShadow = true; }
    root.add(m);
  }

  // ---- structure: what makes a room read as built rather than tiled ------------
  // Along every full-height indoor wall: a pilaster every 4 m (on the seams of the wall plates), a cornice, two pipe
  // runs under it, a diagonal brace up to the ceiling in tall rooms, and a small zone-coloured lamp on some pilasters.
  // Overhead: beams on a 4 m grid. All of it is five instanced meshes, so it costs a handful of draw calls.
  {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.5, metalness: 0.7, envMapIntensity: 0.7 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x5c646b, roughness: 0.38, metalness: 0.85 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xa8612c, roughness: 0.42, metalness: 0.8 });
    const frames = [], steelPipes = [], copperPipes = [], lights = {}, halos = {};
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();
    const QX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), QZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const put = (list, x, y, z, w, h, d, q) => { M.compose(P.set(x, y, z), q || Q.identity(), S.set(w, h, d)); list.push(M.clone()); };
    for (const [AX, AZ, BX, BZ, nx, nz, f, h, zn] of runs) {
      const alongX = AZ === BZ, tall = h - f, mx = (AX + BX) / 2, mz = (AZ + BZ) / 2;
      const span = (list, off, y, len, thick, deep) => put(list, mx + nx * off, y, mz + nz * off, alongX ? len : deep, thick, alongX ? deep : len);
      const pipe = (list, off, y, r) => put(list, mx + nx * off, y, mz + nz * off, r, CS + 0.5, r, alongX ? QX : QZ);
      if (tall >= 3.4) {
        span(frames, 0.08, h - 0.1, CS, 0.2, 0.16);
        pipe(steelPipes, 0.25, h - 0.38, 0.075); pipe(copperPipes, 0.2, h - 0.58, 0.045);
      } else pipe(copperPipes, 0.11, h - 0.2, 0.045);
      if ((AX + AZ) % 4 !== 0) continue;
      // the pilaster stands at A, the start of this edge
      const post = (y0, y1, wide, deep) => put(frames, AX + nx * deep / 2, (y0 + y1) / 2, AZ + nz * deep / 2, alongX ? wide : deep, y1 - y0, alongX ? deep : wide);
      post(f, h, 0.34, 0.14); post(f, f + 0.5, 0.48, 0.2); post(h - (tall >= 3.4 ? 0.5 : 0.3), h, 0.48, 0.2);
      if (tall >= 4.6) {
        D.set(nx, 1, nz).normalize(); Q.setFromUnitVectors(UP, D);
        M.compose(P.set(AX + nx * 0.52, h - 0.52, AZ + nz * 0.52), Q, S.set(0.1, 1.36, 0.1)); frames.push(M.clone());
        post(h - 1.25, h - 0.85, 0.2, 0.26);
      }
      if (tall >= 3 && ((AX * 7 + AZ * 13) / 2) % 3 === 0) {
        const k = zn, y = f + 2.15;
        put(lights[k] || (lights[k] = []), AX + nx * 0.15, y, AZ + nz * 0.15, alongX ? 0.08 : 0.04, 0.34, alongX ? 0.04 : 0.08);
        post(y - 0.26, y + 0.26, 0.2, 0.17);
        M.compose(P.set(AX + nx * 0.19, y, AZ + nz * 0.19), Q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), D.set(nx, 0, nz)), S.set(2.0, 2.0, 1)); (halos[k] || (halos[k] = [])).push(M.clone());
      }
    }
    for (let z = 0; z < L.h; z++) for (let x = 0; x < L.w; x++) {
      const i = L.i(x, z); if (L.solid[i] || (L.flags[i] & (F.SKY | F.VOID))) continue;
      const h = L.ceil[i], same = (a, b) => open(a, b) && !(L.flags[L.i(a, b)] & F.SKY) && Math.abs(L.ceil[L.i(a, b)] - h) < 0.05;
      if (z % 2 === 0 && same(x, z - 1)) put(frames, (x + 0.5) * CS, h - 0.1, z * CS, CS, 0.2, 0.26);
      if (x % 2 === 0 && same(x - 1, z)) put(frames, x * CS, h - 0.1, (z + 0.5) * CS, 0.26, 0.2, CS);
    }
    const inst = (geo, mat, list, shadow) => {
      if (!list.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((m, k) => im.setMatrixAt(k, m)); im.instanceMatrix.needsUpdate = true;
      im.castShadow = im.receiveShadow = shadow; im.matrixAutoUpdate = false; root.add(im); return im;
    };
    inst(BOX, frameMat, frames, true); inst(CYL, pipeMat, steelPipes, true); inst(CYL, copperMat, copperPipes, true);
    // the wash of colour each small lamp throws on the wall around it: a soft additive disc
    const hc = cv(128), hg = hc.getContext('2d'), gr = hg.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    hg.fillStyle = gr; hg.fillRect(0, 0, 128, 128);
    const haloTex = new THREE.CanvasTexture(hc); haloTex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.PlaneGeometry(1, 1); plane.userData.own = true;
    for (const k in lights) {
      inst(BOX, glow(ZONES[k].trim, 3), lights[k], false);
      const hm = new THREE.MeshBasicMaterial({ map: haloTex, color: new THREE.Color(ZONES[k].trim).multiplyScalar(0.36), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const im = inst(plane, hm, halos[k], false); im.userData.noAO = true; im.userData.tex = haloTex; im.renderOrder = 1;
    }
  }

  // ---- set dressing ---------------------------------------------------------
  const deco = new THREE.Group(); root.add(deco);
  const dark = new THREE.MeshStandardMaterial({ color: 0x23292e, roughness: 0.6, metalness: 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6f7a82, roughness: 0.5, metalness: 0.5 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.5, metalness: 0.2 });
  const pulse = [];  // materials that breathe
  const spin = [];   // things that turn
  let spireMat = null, mood0 = null;
  // One shared light that breathes: the relay spire in Mission 2, the mind's banks in Mission 3. setSpire() recolours it.
  const mood = (hex, k, f) => {
    if (!spireMat) {
      spireMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const p = { m: spireMat, base: new THREE.Color(hex), k, f }; pulse.push(p); spireMat.userData.pulse = p; mood0 = [hex, k, f];
    }
    return spireMat;
  };

  for (const l of L.lamps) {
    if (l.fixture === 'none') continue;
    const top = L.ceil[L.i(Math.floor(l.x / CS), Math.floor(l.z / CS))];
    const gm = glow(l.color, 2.6);
    const lens = (w, d, y) => { const m = new THREE.Mesh(DISC, gm); m.scale.set(w, 0.05, d); m.position.set(l.x, y, l.z); deco.add(m); };
    if (l.fixture === 'hang') {
      // an oval lamp in a dark housing, hung on two rods
      for (const s of [-0.45, 0.45]) box(deco, dark, 0.05, top - l.y - 0.3, 0.05, l.x + s, (top + l.y + 0.3) / 2, l.z);
      rbox(deco, dark, 1.7, 0.2, 0.72, l.x, l.y + 0.26, l.z);
      lens(1.4, 0.48, l.y + 0.15);
    } else if (l.fixture === 'post') {
      const f = L.floorAt(l.x, l.z);
      box(deco, dark, 0.1, l.y - f, 0.1, l.x, (l.y + f) / 2, l.z);
      box(deco, dark, 0.5, 0.08, 0.5, l.x, l.y + 0.12, l.z);
      box(deco, gm, 0.36, 0.12, 0.36, l.x, l.y + 0.02, l.z);
    } else {
      // the same oval lamp on a block that drops it clear of the ceiling beams
      box(deco, dark, 0.6, 0.26, 0.4, l.x, top - 0.13, l.z);
      rbox(deco, dark, 1.5, 0.16, 0.66, l.x, top - 0.3, l.z);
      lens(1.24, 0.44, top - 0.39);
    }
  }

  // legs under the outdoor hull plates, so they do not look like they float
  L.each(0, 0, L.w - 1, L.h - 1, (i, x, z) => {
    if (L.solid[i] || !(L.flags[i] & F.SKY) || (L.flags[i] & F.VOID) || x % 4 || z % 4) return;
    const f = L.floor[i];
    box(deco, dark, 0.5, f - SLAB - BASE, 0.5, (x + 0.5) * CS, (f - SLAB + BASE) / 2, (z + 0.5) * CS);
  });

  // plants on the planter beds
  {
    const cells = [];
    L.each(0, 0, L.w - 1, L.h - 1, (i, x, z) => { if (!L.solid[i] && (L.flags[i] & F.PLANT)) cells.push([x, z, L.floor[i]]); });
    if (cells.length) {
      const per = 7, leaf = new THREE.ConeGeometry(0.2, 0.9, 5);
      const im = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ color: 0x49b862, roughness: 0.8, emissive: 0x0d3a18 }), cells.length * per);
      const o = new THREE.Object3D();
      let n = 0;
      for (const [x, z, f] of cells) for (let k = 0; k < per; k++) {
        const s = 0.6 + R() * 0.9;
        o.position.set((x + 0.12 + R() * 0.76) * CS, f + 0.42 * s, (z + 0.12 + R() * 0.76) * CS);
        o.rotation.set((R() - 0.5) * 0.5, R() * 6.28, (R() - 0.5) * 0.5);
        o.scale.set(s, s, s); o.updateMatrix(); im.setMatrixAt(n++, o.matrix);
      }
      deco.add(im);
    }
  }

  const cyl = (parent, mat, r0, r1, len, x, y, z, seg = 12) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, seg), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  };
  for (const d of L.decor) {
    if (d.kind === 'window') buildWindow(deco, d, dark);
    else if (d.kind === 'ship') buildShip(deco, d);
    else if (d.kind === 'core') {
      const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8f6bff).multiplyScalar(1.5) });
      pulse.push({ m: gm, base: new THREE.Color(0x8f6bff), k: 1.5, f: 2.2 });
      for (let y = 0.9; y < d.h; y += 1.45) box(deco, gm, 4.24, 0.22, 4.24, d.x, y, d.z);
      for (const [ox, oz] of [[-2.06, -2.06], [2.06, -2.06], [-2.06, 2.06], [2.06, 2.06]]) box(deco, dark, 0.3, d.h, 0.3, d.x + ox, d.h / 2, d.z + oz);
    } else if (d.kind === 'crucibles') {
      const hot = glow(0xff7a2e, 2.4);
      box(deco, dark, d.x1 - d.x0 + 4, 0.4, 0.5, (d.x0 + d.x1) / 2, d.y + 2.6, d.z);
      for (let x = d.x0; x <= d.x1; x += 6) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.95, 1.7, 12, 1, true), steel);
        c.material.side = THREE.DoubleSide; c.position.set(x, d.y, d.z); deco.add(c);
        const top = new THREE.Mesh(new THREE.CircleGeometry(1.15, 12), hot);
        top.rotation.x = -Math.PI / 2; top.position.set(x, d.y + 0.55, d.z); deco.add(top);
        box(deco, dark, 0.08, 1.8, 0.08, x, d.y + 1.7, d.z);
      }
    } else if (d.kind === 'lift') {
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.75, 40), glow(0x5ef2d0, 2.2));
      ring.rotation.x = -Math.PI / 2; ring.position.set(d.x, 0.03, d.z - 1); deco.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.45, 40), steel);
      disc.rotation.x = -Math.PI / 2; disc.position.set(d.x, 0.02, d.z - 1); deco.add(disc);
      for (const ox of [-1.9, 1.9]) box(deco, glow(0x5ef2d0, 2), 0.1, 4.4, 0.1, d.x + ox, 2.2, d.z - 4 + 0.08);
    } else if (d.kind === 'padMarks') {
      const ring = new THREE.Mesh(new THREE.RingGeometry(6.6, 6.9, 64), glow(0x35e0ff, 1.3));
      ring.rotation.x = -Math.PI / 2; ring.position.set(d.x, 0.03, d.z); deco.add(ring);
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, m = box(deco, glow(0xffb347, 1.4), 1.2, 0.02, 0.25, d.x + Math.cos(a) * 7.9, 0.03, d.z + Math.sin(a) * 7.9);
        m.rotation.y = -a;
      }
    } else if (d.kind === 'pipe') {
      const len = Math.hypot(d.x1 - d.x0, d.z1 - d.z0);
      const p = cyl(deco, steel, 0.11, 0.11, len, (d.x0 + d.x1) / 2, d.y, (d.z0 + d.z1) / 2, 8);
      if (d.x0 !== d.x1) p.rotation.z = Math.PI / 2; else p.rotation.x = Math.PI / 2;
    } else if (d.kind === 'dish') {
      // antenna dish on a stub mast
      cyl(deco, dark, 0.7, 0.85, 0.5, d.x, 0.25, d.z);
      cyl(deco, steel, 0.16, 0.16, 2.6, d.x, 1.6, d.z, 8);
      const g = new THREE.Group(); g.position.set(d.x, 3.0, d.z); g.rotation.set(-0.7, (d.x * 0.37) % 6.28, 0); deco.add(g);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 8, 0, Math.PI * 2, 0, 0.9), bone);
      bowl.material.side = THREE.DoubleSide; bowl.rotation.x = Math.PI; bowl.position.y = 1.5; g.add(bowl);
      cyl(g, dark, 0.04, 0.04, 1.2, 0, 0.9, 0, 6);
      box(g, glow(0xff5a3c, 2.2), 0.14, 0.14, 0.14, 0, 1.5, 0);
    } else if (d.kind === 'solar') {
      // a boom running north over open space with three pairs of panels
      const pm = new THREE.MeshStandardMaterial({ map: T.solar, roughness: 0.25, metalness: 0.6, emissive: 0x0a1440, emissiveIntensity: 0.6 });
      box(deco, steel, 0.5, 0.5, 15, d.x, 0.9, d.z - 7.3);
      for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
        const p = box(deco, pm, 7.5, 0.08, 3.6, d.x + s * 4.4, 0.95, d.z - 3.4 - k * 4.4); p.rotation.z = s * 0.16;
        box(deco, dark, 7.6, 0.14, 0.1, d.x + s * 4.4, 0.9, d.z - 3.4 - k * 4.4).rotation.z = s * 0.16;
      }
      box(deco, glow(0xff5a3c, 2.2), 0.2, 0.2, 0.2, d.x, 1.3, d.z - 14.6);
    } else if (d.kind === 'girders') {
      // torn beams hanging out over the breach
      for (const [oz, len, ry, rz] of [[-5, 3.4, 0.25, -0.35], [-2, 2.2, -0.2, -0.6], [1.5, 4.0, 0.1, -0.22], [4.5, 2.6, -0.3, -0.5], [6.5, 1.6, 0.4, -0.8]]) {
        const b = box(deco, dark, len, 0.26, 0.26, d.x + d.dir * len * 0.42, -0.45, d.z + oz);
        b.rotation.set(0, ry * d.dir, rz * d.dir);
      }
      for (const oz of [-4, 0.5, 5]) box(deco, glow(0xff7a2e, 1.8), 0.16, 0.05, 0.5, d.x - d.dir * 0.5, 0.03, d.z + oz);
    } else if (d.kind === 'pod') {
      // a maintenance pod that came down hard
      const g = new THREE.Group(); g.position.set(d.x, 0, d.z); g.rotation.set(0.1, 0.5, 0.16); deco.add(g);
      const body = cyl(g, bone, 1.25, 1.25, 3.3, 0, 1.25, 0, 14); body.rotation.z = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), bone);
      nose.rotation.z = -Math.PI / 2; nose.position.set(1.65, 1.25, 0); g.add(nose);
      box(g, new THREE.MeshStandardMaterial({ color: 0xe2543a, roughness: 0.5 }), 0.5, 2.54, 2.54, -0.6, 1.25, 0);
      box(g, glow(0x35e0ff, 0.7), 0.9, 0.5, 1.5, 1.5, 1.75, 0);
      cyl(g, dark, 0.7, 0.9, 0.7, -2.0, 1.25, 0, 10).rotation.z = Math.PI / 2;
      box(g, dark, 0.14, 1.3, 0.14, 0.4, 0.4, 1.3).rotation.x = 0.5; box(g, dark, 0.14, 1.3, 0.14, 0.4, 0.4, -1.3).rotation.x = -0.5;
      box(g, steel, 2.2, 0.08, 1.2, -0.4, 2.4, 1.2).rotation.x = -0.9;   // sprung hatch
    } else if (d.kind === 'tram') {
      const g = new THREE.Group(); g.position.set(d.x, 0, d.z); deco.add(g);
      box(g, bone, 3.2, 2.5, d.len, 0, 1.75, 0);
      box(g, dark, 3.0, 0.5, d.len - 0.6, 0, 0.3, 0);
      box(g, new THREE.MeshStandardMaterial({ color: 0x2f7fd0, roughness: 0.5 }), 3.24, 0.3, d.len + 0.02, 0, 1.0, 0);
      box(g, glow(0x9fd8ff, 1.2), 0.06, 0.9, d.len - 2.2, -1.62, 2.1, 0);                      // window band
      for (const oz of [-d.len / 4, d.len / 4]) box(g, dark, 0.08, 2.0, 1.5, -1.63, 1.5, oz);  // doors
      box(g, dark, 2.6, 0.3, d.len - 1, 0, 3.1, 0);
      for (const s of [-1, 1]) box(g, glow(0xffe2b0, 2), 0.5, 0.2, 0.06, -0.9 * s, 0.9, s * (d.len / 2 + 0.02));
    } else if (d.kind === 'rails') {
      for (const ox of [-1, 1]) box(deco, glow(0x4aa8ff, 1.5), 0.1, 0.04, d.z1 - d.z0, d.x + ox, 0.03, (d.z0 + d.z1) / 2);
    } else if (d.kind === 'desk') {
      box(deco, dark, d.len, 0.95, 1.5, d.x, 0.475, d.z);
      box(deco, steel, d.len + 0.1, 0.08, 1.7, d.x, 0.98, d.z);
      for (let k = 0; k < 3; k++) {
        const s = box(deco, glow(k === 1 ? 0x5ef2d0 : 0xffc94a, 1.4), d.len / 3 - 0.2, 0.55, 0.05, d.x - d.len / 3 + k * d.len / 3, 1.35, d.z - 0.45);
        s.rotation.x = -0.35;
      }
    } else if (d.kind === 'screens') {
      for (let x = d.x0, k = 0; x <= d.x1; x += 2.5, k++) {
        box(deco, dark, 2.2, 1.5, 0.1, x, d.y, d.z);
        box(deco, glow([0xffc94a, 0x5ef2d0, 0xff5a3c][k % 3], 0.9), 1.9, 1.2, 0.04, x, d.y, d.z + 0.06);
      }
    } else if (d.kind === 'spire') {
      // the uplink: a column of light strips with rings turning round it
      mood(0xff3a5c, 2.0, 3.2);
      const p = spireMat.userData.pulse;
      box(deco, dark, 4.3, d.h, 4.3, d.x, d.h / 2, d.z);
      for (const [ox, oz] of [[0, 2.17], [0, -2.17], [2.17, 0], [-2.17, 0]]) {
        for (const s of [-1, 0, 1]) box(deco, spireMat, ox ? 0.06 : 0.22, d.h - 0.6, ox ? 0.22 : 0.06, d.x + ox + (ox ? 0 : s * 1.2), d.h / 2, d.z + oz + (ox ? s * 1.2 : 0));
      }
      for (let k = 0; k < 3; k++) {
        // each ring: a dark hoop carrying a band of light and four emitter blocks, turning slowly and rocking a little
        const r = new THREE.Group(), R0 = 3.3 + k * 0.45;
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(R0, 0.2, 10, 56), dark); hoop.rotation.x = Math.PI / 2; r.add(hoop);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(R0 - 0.21, R0 - 0.21, 0.14, 56, 1, true), spireMat); band.material.side = THREE.DoubleSide; r.add(band);
        for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + k; const e = box(r, steel, 0.7, 0.5, 0.5, Math.cos(a) * R0, 0, Math.sin(a) * R0); e.rotation.y = -a; box(r, spireMat, 0.2, 0.3, 0.3, Math.cos(a) * (R0 - 0.3), 0, Math.sin(a) * (R0 - 0.3)).rotation.y = -a; }
        r.position.set(d.x, 3.2 + k * 2.7, d.z); deco.add(r);
        spin.push({ o: r, ax: 0.5 + k * 0.2, ay: (k % 2 ? -1 : 1) * (0.35 + k * 0.1), ph: k * 2 });
      }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 30, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      beam.position.set(d.x, d.h + 15, d.z); beam.userData.noAO = true; deco.add(beam);
      pulse.push({ m: beam.material, base: p.base, k: 1.2, f: 3.2 });
    } else if (d.kind === 'console') {
      box(deco, dark, 1.5, 1.0, 0.5, d.x, 0.8, d.z);
      box(deco, glow(0x5ef2d0, 1.6), 1.3, 0.5, 0.05, d.x, 1.42, d.z - 0.1).rotation.x = -0.6;
      box(deco, steel, 1.7, 0.08, 0.7, d.x, 0.34, d.z);
    } else if (d.kind === 'tramstop') {
      box(deco, steel, 9, 2.6, 0.5, d.x, 1.75, d.z + 0.3);
      box(deco, new THREE.MeshStandardMaterial({ color: 0x2f7fd0, roughness: 0.5 }), 9.02, 0.3, 0.52, d.x, 1.0, d.z + 0.3);
      for (const ox of [-3.2, -2.1, 2.1, 3.2]) box(deco, glow(0x9fd8ff, 0.5), 0.8, 0.7, 0.04, d.x + ox, 2.1, d.z + 0.04);   // windows
      box(deco, glow(0x5ef2d0, 0.8), 2.2, 2.2, 0.06, d.x, 1.4, d.z + 0.02);                    // open doorway
      for (const ox of [-1.2, 1.2]) box(deco, dark, 0.14, 2.4, 0.14, d.x + ox, 1.4, d.z);
      box(deco, dark, 2.6, 0.14, 0.14, d.x, 2.56, d.z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.5, 40), glow(0x5ef2d0, 2));
      ring.rotation.x = -Math.PI / 2; ring.position.set(d.x, 0.03, d.z - 2.2); deco.add(ring);
    } else if (d.kind === 'tanks') {
      // coolant tanks: a banded cylinder on a skirt, with a lit level gauge and a feed pipe up to the main
      const cool = glow(0x4ae0d0, 1.5);
      for (const [x, z] of d.list) {
        const s = x < 64 ? 1 : -1;
        cyl(deco, dark, 0.98, 1.05, 0.4, x, 0.2, z, 16);
        cyl(deco, bone, 0.86, 0.86, 4.0, x, 2.4, z, 18);
        for (const y of [0.7, 2.4, 4.1]) cyl(deco, steel, 0.9, 0.9, 0.14, x, y, z, 18);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.86, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), bone); cap.scale.y = 0.45; cap.position.set(x, 4.4, z); deco.add(cap);
        box(deco, dark, 0.1, 3.0, 0.3, x + s * 0.88, 2.4, z); box(deco, cool, 0.06, 2.1, 0.14, x + s * 0.92, 2.1, z);
        cyl(deco, steel, 0.09, 0.09, 0.5, x, 4.95, z, 8);
        box(deco, dark, 0.5, 0.34, 0.5, x + s * 0.7, 0.75, z + 0.75); box(deco, glow(0xffc94a, 1.6), 0.06, 0.1, 0.2, x + s * 0.96, 0.8, z + 0.75);
      }
    } else if (d.kind === 'banks') {
      // ANVIL's cortex banks: tall cabinets against the chamber walls, their light strips breathing with the mind
      const mm = mood(0xff4a22, 1.7, 2.6);
      for (const [x, z, nx, nz] of d.list) {
        const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = nx ? (nx > 0 ? Math.PI / 2 : -Math.PI / 2) : (nz > 0 ? 0 : Math.PI); deco.add(g);
        box(g, dark, 3.2, d.h, 0.9, 0, d.h / 2, 0);
        box(g, steel, 3.36, 0.3, 1.0, 0, 0.15, 0.02); box(g, steel, 3.36, 0.22, 1.0, 0, d.h - 0.1, 0.02);
        for (let k = 0; k < 4; k++) {
          const sx = -1.14 + k * 0.76;
          box(g, steel, 0.62, d.h - 1.3, 0.06, sx, d.h / 2, 0.46);
          box(g, mm, 0.07, d.h - 1.9, 0.03, sx - 0.2, d.h / 2, 0.5); box(g, mm, 0.07, d.h - 1.9, 0.03, sx + 0.2, d.h / 2, 0.5);
          for (let y = 1.2; y < d.h - 1; y += 1.05) box(g, dark, 0.5, 0.08, 0.05, sx, y, 0.5);
        }
        cyl(g, dark, 0.14, 0.14, 15 - d.h, -1.0, (15 + d.h) / 2, 0, 8); cyl(g, dark, 0.14, 0.14, 15 - d.h, 1.0, (15 + d.h) / 2, 0, 8);
      }
    } else if (d.kind === 'umbilical') {
      // the trunk that hangs the mind from the hub: a slip collar over its head, a column, and cables fanning out to the roof
      const mm = mood(0xff4a22, 1.7, 2.6), h = d.y1 - d.y0;
      cyl(deco, dark, 1.0, 0.8, 0.5, d.x, d.y0 + 0.25, d.z, 20); cyl(deco, steel, 1.06, 1.06, 0.1, d.x, d.y0 + 0.5, d.z, 20);
      cyl(deco, dark, 0.52, 0.52, h - 0.5, d.x, d.y0 + 0.5 + (h - 0.5) / 2, d.z, 14);
      for (let y = d.y0 + 1.4; y < d.y1 - 0.5; y += 1.5) cyl(deco, steel, 0.6, 0.6, 0.12, d.x, y, d.z, 14);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; box(deco, mm, 0.07, h - 1.4, 0.07, d.x + Math.cos(a) * 0.55, d.y0 + 0.6 + (h - 1.4) / 2, d.z + Math.sin(a) * 0.55); }
      const rub = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.9 });
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + 0.39, R = 10.5 + (k % 2) * 2.5;
        const c = new THREE.CatmullRomCurve3([new THREE.Vector3(d.x + Math.cos(a) * 0.7, d.y0 + 0.9, d.z + Math.sin(a) * 0.7), new THREE.Vector3(d.x + Math.cos(a) * 2.2, d.y0 + 0.2, d.z + Math.sin(a) * 2.2),
          new THREE.Vector3(d.x + Math.cos(a) * R * 0.55, d.y0 + 2.6, d.z + Math.sin(a) * R * 0.55), new THREE.Vector3(d.x + Math.cos(a) * R, d.y1, d.z + Math.sin(a) * R)]);
        const m = new THREE.Mesh(new THREE.TubeGeometry(c, 28, 0.13, 7, false), rub); m.geometry.userData.own = true; deco.add(m);
      }
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.16, 8, 48), dark); hoop.geometry.userData.own = true; hoop.rotation.x = Math.PI / 2; hoop.position.set(d.x, d.y1 - 0.25, d.z); deco.add(hoop);
    } else if (d.kind === 'floorRings') {
      // painted rings round the mind: the inner one marks how close is too close
      const mm = mood(0xff4a22, 1.7, 2.6);
      d.r.forEach((r, k) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(r - (k ? 0.05 : 0.09), r + (k ? 0.05 : 0.09), 96), k ? glow(0x6a2a18, 1) : mm);
        m.geometry.userData.own = true; m.rotation.x = -Math.PI / 2; m.position.set(d.x, 0.025, d.z); m.userData.noAO = true; deco.add(m);
      });
      for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, m = box(deco, glow(0x6a2a18, 1), 0.08, 0.012, 0.9, d.x + Math.cos(a) * 7.4, 0.022, d.z + Math.sin(a) * 7.4); m.rotation.y = Math.PI / 2 - a; }
    } else if (d.kind === 'berths') {
      // the storm vault: shelter berths down both walls, every one showing a green light, and the inner hatch
      const ok = glow(0x8dffb0, 2), glass = new THREE.MeshStandardMaterial({ color: 0x20302a, roughness: 0.15, metalness: 0.6, emissive: 0x1e5a3a, emissiveIntensity: 0.6 });
      for (const z of d.zs) for (const [x, s] of [[d.x0, 1], [d.x1, -1]]) {
        const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.z = -s * 0.32; deco.add(g);
        rbox(g, bone, 0.9, 2.2, 1.0, 0, 1.25, 0); rbox(g, glass, 0.3, 1.5, 0.7, s * 0.36, 1.4, 0);
        box(g, dark, 1.0, 0.16, 1.1, 0, 0.12, 0); box(g, ok, 0.06, 0.1, 0.34, s * 0.47, 2.25, 0);
      }
      const h = d.hatch;
      box(deco, steel, 4.2, 3.2, 0.24, h.x, 1.6, h.z); cyl(deco, dark, 1.25, 1.25, 0.3, h.x, 1.7, h.z + 0.08, 28).rotation.x = Math.PI / 2;
      cyl(deco, steel, 0.5, 0.5, 0.34, h.x, 1.7, h.z + 0.1, 16).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) box(deco, ok, 0.1, 2.6, 0.06, h.x + s * 1.8, 1.6, h.z + 0.14);
      box(deco, ok, 2.2, 0.1, 0.06, h.x, 3.05, h.z + 0.14);
    }
  }

  // ---- doors ------------------------------------------------------------------
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x59636b, roughness: 0.45, metalness: 0.6 });
  for (const d of L.doors) {
    const g = new THREE.Group(); g.position.set(d.x, 0, d.z);
    const along = d.n * CS, ax = d.axis === 'x';
    const colour = d.key ? KEYCOL[d.key] : d.locked ? 0xff9a2e : 0xdfeaf0;
    d.lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(2.2) });
    box(g, doorMat, ax ? 0.34 : along, 2.9, ax ? along : 0.34, 0, 1.45, 0);
    box(g, d.lightMat, ax ? 0.4 : along * 0.8, 0.16, ax ? along * 0.8 : 0.4, 0, 1.5, 0);
    box(g, dark, ax ? 0.42 : 0.2, 2.9, ax ? 0.2 : 0.42, 0, 1.45, 0);
    g.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.castShadow = true; o.receiveShadow = true; } });
    root.add(g); d.mesh = g;
    // name plates over the door, only where the room is tall enough to show one
    const ci = d.cells[0], cx = ci % L.w, cz = (ci / L.w) | 0;
    for (const side of [-1, 1]) {
      const text = side < 0 ? d.neg : d.pos;
      const nx = ax ? cx + side : cx, nz = ax ? cz : cz + side;
      if (!text || !open(nx, nz) || L.ceil[L.i(nx, nz)] < 4.2) continue;
      const zoneTrim = ZONES[L.zone[L.i(nx, nz)]].trim;
      const st = signTexture(text, hexCss(d.key ? KEYCOL[d.key] : zoneTrim));
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.64), new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color(1.5, 1.5, 1.5) }));
      p.geometry.userData.own = true; p.userData.tex = st;
      const off = CS / 2 + 0.03;
      p.position.set(d.x + (ax ? side * off : 0), 3.42, d.z + (ax ? 0 : side * off));
      p.rotation.y = ax ? side * Math.PI / 2 : (side < 0 ? Math.PI : 0);
      deco.add(p);
    }
  }

  // everything solid casts and takes shadows; things that glow do neither
  deco.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  buildSpace(root, L.sky || {}, T);
  return {
    root,
    animate(t) {
      T.lava.offset.set(t * 0.012, Math.sin(t * 0.3) * 0.03);
      for (const p of pulse) p.m.color.copy(p.base).multiplyScalar(p.k * (0.75 + 0.25 * Math.sin(t * p.f)));
      for (const s of spin) { s.o.rotation.x = Math.sin(t * s.ax + s.ph) * 0.1; s.o.rotation.z = Math.cos(t * s.ax * 0.8 + s.ph) * 0.1; s.o.rotation.y = t * s.ay; }
    },
    // The uplink spire changes colour when the purge finishes.
    setSpire(hex, k = 2, f = 3.2) { if (spireMat) { const p = spireMat.userData.pulse; p.base.set(hex); p.k = k; p.f = f; } },
    resetSpire() { if (mood0) this.setSpire(...mood0); },
    dispose() {
      scene.remove(root);
      root.traverse((o) => { if (o.geometry && o.geometry.userData.own) o.geometry.dispose(); if (o.userData.tex) o.userData.tex.dispose(); if (o.isInstancedMesh) o.dispose(); });
    },
  };
}
export const KEYCOL = { blue: 0x3aa0ff, red: 0xff4444, gold: 0xffc94a };

function buildWindow(deco, d, dark) {
  const len = d.z1 - d.z0, h = d.y1 - d.y0;
  const field = new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: 0.022, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  field.rotation.y = Math.PI / 2; field.position.set(d.x - 0.02, d.y0 + h / 2, (d.z0 + d.z1) / 2); field.userData.noAO = true;
  deco.add(field);
  const edge = glow(0x35e0ff, 2.4);
  box(deco, edge, 0.12, 0.08, len, d.x, d.y0 + 0.04, (d.z0 + d.z1) / 2);
  box(deco, edge, 0.12, 0.08, len, d.x, d.y1 - 0.04, (d.z0 + d.z1) / 2);
  for (let z = d.z0; z <= d.z1 + 0.01; z += 6) box(deco, dark, 0.3, h, 0.3, d.x - 0.1, d.y0 + h / 2, z);
}

function buildShip(deco, d) {
  const g = new THREE.Group(); g.position.set(d.x, 0, d.z); deco.add(g);
  const hull = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.45, metalness: 0.25 });
  const under = new THREE.MeshStandardMaterial({ color: 0x3a4248, roughness: 0.6, metalness: 0.4 });
  const stripe = new THREE.MeshStandardMaterial({ color: 0xe2543a, roughness: 0.5 });
  box(g, hull, 6, 1.5, 3.0, 0, 2.0, 0);
  box(g, under, 5.6, 0.5, 2.6, 0, 1.15, 0);
  box(g, stripe, 6.02, 0.22, 3.02, 0, 2.3, 0);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.5, 2.6, 4), hull);
  nose.rotation.set(0, Math.PI / 4, -Math.PI / 2); nose.scale.set(0.71, 1, 1.42); nose.position.set(4.3, 2.0, 0); g.add(nose);
  box(g, glow(0x35e0ff, 1.5), 1.3, 0.45, 1.9, 2.5, 2.85, 0);                   // canopy
  box(g, hull, 1.6, 0.5, 2.2, 1.6, 2.8, 0);
  for (const s of [-1, 1]) {
    const w = box(g, hull, 3.2, 0.18, 3.4, -1.0, 2.25, s * 3.1); w.rotation.y = s * 0.3;
    box(g, stripe, 0.5, 0.2, 3.3, -2.2, 2.27, s * 3.1).rotation.y = s * 0.3;
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 2.2, 12), under);
    e.rotation.z = Math.PI / 2; e.position.set(-3.2, 2.0, s * 1.05); g.add(e);
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), glow(0x5ef2d0, 2.5));
    f.rotation.y = -Math.PI / 2; f.position.set(-4.32, 2.0, s * 1.05); g.add(f);
    box(g, under, 0.16, 1.1, 0.16, 1.8, 0.55, s * 1.0); box(g, under, 0.5, 0.08, 0.5, 1.8, 0.04, s * 1.0);
    box(g, under, 0.16, 1.1, 0.16, -2.0, 0.55, s * 1.0); box(g, under, 0.5, 0.08, 0.5, -2.0, 0.04, s * 1.0);
  }
  box(g, hull, 1.4, 1.3, 0.14, -2.6, 3.3, 0).rotation.z = 0.35;                // tail fin
  const ramp = box(g, under, 2.6, 0.1, 1.5, 5.0, 0.52, 0); ramp.rotation.z = -0.4;
}

// Everything beyond the station: stars, the gas giant, and (in Mission 2) the rest of the ring overhead.
export const SUN = new THREE.Vector3(0.45, 0.55, 0.7).normalize();   // where the sun stands unless a level says otherwise
let planetTex = null, ringTex = null, nebulaTex = null, sunTex = null;
function buildSpace(root, sky, T) {
  const R = rng(99), all = sky.stars === 'all', N = all ? 3200 : 1700, p = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const cx = sky.cx ?? 8, cz = sky.cz ?? 96;
  const sunDir = sky.sunDir ? new THREE.Vector3(...sky.sunDir).normalize() : SUN;
  for (let i = 0; i < N; i++) {
    let a, e;
    if (all) { a = R() * Math.PI * 2; e = Math.asin(R() * 2 - 1); }
    else { a = Math.PI * (0.5 + R()); e = (R() - 0.35) * 1.5; }  // western half of the sky only
    p[i * 3] = Math.cos(a) * Math.cos(e) * 1000 + cx; p[i * 3 + 1] = Math.sin(e) * 1000; p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 1000 + cz;
    // most stars are faint, a few are bright, and they are not all the same white
    const k = 0.25 + Math.pow(R(), 4) * 2.2, tint = R();
    col[i * 3] = k * (tint < 0.2 ? 1 : 0.85); col[i * 3 + 1] = k * 0.9; col[i * 3 + 2] = k * (tint > 0.75 ? 1.1 : tint < 0.2 ? 0.7 : 0.95);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.userData.own = true;
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, fog: false, vertexColors: true }));
  stars.frustumCulled = false; root.add(stars);

  if (!nebulaTex) {
    // far gas clouds: a few hundred soft blots, added together
    const c = cv(1024, 512), g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 150; i++) {
      const x = R() * 1024, y = 130 + R() * 250 + Math.sin(x / 160) * 70, r = 40 + R() * 150;
      const hue = ['20,70,84', '48,26,96', '84,34,26', '14,40,74'][(R() * 4) | 0];
      for (const ox of [-1024, 0, 1024]) {
        const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, r);
        gr.addColorStop(0, `rgba(${hue},0.20)`); gr.addColorStop(1, `rgba(${hue},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y, r, 0, 7); g.fill();
      }
    }
    nebulaTex = new THREE.CanvasTexture(c); nebulaTex.colorSpace = THREE.SRGBColorSpace;
    const sc = cv(128), q = sc.getContext('2d'), gr = q.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(255,244,220,1)'); gr.addColorStop(0.2, 'rgba(255,220,170,0.35)'); gr.addColorStop(1, 'rgba(255,200,140,0)');
    q.fillStyle = gr; q.fillRect(0, 0, 128, 128);
    sunTex = new THREE.CanvasTexture(sc); sunTex.colorSpace = THREE.SRGBColorSpace;
  }
  const ng = new THREE.SphereGeometry(1400, 32, 16); ng.userData.own = true;
  const neb = new THREE.Mesh(ng, new THREE.MeshBasicMaterial({ map: nebulaTex, color: 0x8c8c8c, side: THREE.BackSide, fog: false, depthWrite: false }));
  neb.position.set(cx, 0, cz); neb.rotation.set(0.5, 1.1, 0.3); neb.renderOrder = -10; neb.userData.noAO = true; root.add(neb);
  // the sun: bright enough that the bloom turns it into a flare
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: new THREE.Color(4.5, 4.0, 3.2), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sunSprite.position.set(cx, 0, cz).addScaledVector(sunDir, 900); sunSprite.scale.setScalar(190); sunSprite.userData.noAO = true; root.add(sunSprite);

  if (!planetTex) {
    const c = cv(1024, 512), g = c.getContext('2d');
    const bands = ['#d9c9a8', '#c96a4a', '#e8dcc0', '#7fb3ad', '#b8553c', '#ead9b5', '#5e9c98', '#d98a60', '#e8dcc0', '#a8492f'];
    let y = 0;
    while (y < 512) { const hgt = 18 + R() * 60; g.fillStyle = bands[(R() * bands.length) | 0]; g.fillRect(0, y, 1024, hgt + 1); y += hgt; }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,245,225' : '80,40,30'},${0.05 + R() * 0.1})`; g.beginPath(); g.ellipse(R() * 1024, R() * 512, 30 + R() * 120, 3 + R() * 9, 0, 0, 7); g.fill(); }
    planetTex = new THREE.CanvasTexture(c); planetTex.colorSpace = THREE.SRGBColorSpace;
    const rc = cv(256, 8), rg = rc.getContext('2d');
    for (let x = 0; x < 256; x++) { rg.fillStyle = `rgba(232,220,192,${(0.25 + 0.55 * R()) * (x > 90 && x < 110 ? 0.1 : 1) * Math.min(1, x / 30, (255 - x) / 30)})`; rg.fillRect(x, 0, 1, 8); }
    ringTex = new THREE.CanvasTexture(rc); ringTex.colorSpace = THREE.SRGBColorSpace;
  }
  const P = sky.planet || { x: -640, y: 70, z: -200, r: 110 };
  const planet = new THREE.Mesh(new THREE.SphereGeometry(P.r, 48, 32), new THREE.ShaderMaterial({
    uniforms: { map: { value: planetTex }, sun: { value: sunDir } },
    vertexShader: 'varying vec3 vN; varying vec2 vUv; void main() { vN = normalize(mat3(modelMatrix) * normal); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec3 sun; varying vec3 vN; varying vec2 vUv;
      void main() {
        float l = smoothstep(-0.2, 0.5, dot(normalize(vN), sun));
        gl_FragColor = vec4(texture2D(map, vUv).rgb * (0.02 + l * 1.15), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  planet.geometry.userData.own = true;
  planet.position.set(P.x, P.y, P.z); planet.rotation.set(0.3, 0, 0.35); root.add(planet);
  // a thin shell of air: glows along the sunlit limb
  const ag = new THREE.SphereGeometry(P.r * 1.035, 48, 32); ag.userData.own = true;
  const air = new THREE.Mesh(ag, new THREE.ShaderMaterial({
    uniforms: { sun: { value: sunDir } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 sun; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN);
        float rim = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.6);
        float lit = smoothstep(-0.25, 0.4, dot(n, sun));
        gl_FragColor = vec4(vec3(0.45, 0.75, 1.0) * rim * lit * 1.1, 1.0);
      }`,
  }));
  air.position.copy(planet.position); air.userData.noAO = true; root.add(air);
  const r0 = P.r * 1.36, r1 = P.r * 2.18;
  const rgeo = new THREE.RingGeometry(r0, r1, 96, 1), uv = rgeo.attributes.uv, pp = rgeo.attributes.position;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (Math.hypot(pp.getX(k), pp.getY(k)) - r0) / (r1 - r0), 0.5);
  rgeo.userData.own = true;
  const rings = new THREE.Mesh(rgeo, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
  rings.position.copy(planet.position); rings.rotation.set(1.32, 0.25, 0); rings.userData.noAO = true; root.add(rings);

  if (sky.ring) {
    // The station itself: you stand on the inside of the band, so it climbs away north and south and closes overhead.
    const q = sky.ring, cy = q.R - q.drop;
    const far = (rep, k = 1) => { const t = T.band.clone(); t.needsUpdate = true; t.repeat.set(rep[0], rep[1]); return new THREE.MeshBasicMaterial({ map: t, fog: false, color: new THREE.Color(k, k, k) }); };
    const bg = new THREE.CylinderGeometry(q.R, q.R, q.width, 160, 1, true); bg.userData.own = true;
    const bm = far([44, 2.5], 1.25); bm.side = THREE.BackSide;
    const band = new THREE.Mesh(bg, bm);
    band.rotation.z = Math.PI / 2; band.position.set(q.x, cy, q.z); root.add(band);
    // the hub at the middle, and the spokes that hold it
    const hg = new THREE.CylinderGeometry(46, 46, 190, 40); hg.userData.own = true;
    const hub = new THREE.Mesh(hg, far([10, 3], 1.5));
    hub.rotation.z = Math.PI / 2; hub.position.set(q.x, cy, q.z); root.add(hub);
    const spoke = (ang, x, w, gap = 0) => {             // gap: how far short of the band the spoke stops
      const len = q.R - 40 - gap, d = 40 + len / 2;
      const g = new THREE.BoxGeometry(w, len, 22); g.userData.own = true;
      const s = new THREE.Mesh(g, far([1, 7], 1.35));
      s.position.set(x, cy - Math.cos(ang) * d, q.z + Math.sin(ang) * d); s.rotation.x = -ang;
      root.add(s);
    };
    spoke(0, 104, 30, q.drop + 13.6);         // spoke C: it stands on the roof of the building you are heading for
    spoke(Math.PI * 2 / 3, q.x, 26); spoke(-Math.PI * 2 / 3, q.x, 26);
  }
}
