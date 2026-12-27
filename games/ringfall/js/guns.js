// The seven guns and the marshal's hands, modelled part by part with the kit in kit.js.
// Each gun is built round the same point: the trigger sits just ahead of the origin, the pistol grip hangs
// below and behind it, the barrel runs forward along f. Sizes are in metres and close to real firearms.
import * as THREE from '../vendor/three.module.min.js';
import { glow, normalFromHeight } from './levelmesh.js';
import { Kit, slot } from './kit.js';
import { Loft } from './sculpt.js';
import { rng } from './util.js';

// ---- surface textures, painted once ----
function cv(s) { const c = document.createElement('canvas'); c.width = c.height = s; return c; }
function wrap(t, rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return t; }
// roughness: mostly even, with oily smudges (glossier) and fine scratches (duller)
function roughTex(rep, seed) {
  const s = 256, c = cv(s), g = c.getContext('2d'), R = rng(seed);
  g.fillStyle = 'rgb(0,205,0)'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 5000; i++) { const v = 170 + R() * 80 | 0; g.fillStyle = `rgba(0,${v},0,0.35)`; g.fillRect(R() * s, R() * s, 1, 1); }
  for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(0,120,0,${0.08 + R() * 0.12})`; g.beginPath(); g.ellipse(R() * s, R() * s, 8 + R() * 30, 5 + R() * 16, R() * 3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(0,255,0,0.5)'; g.lineWidth = 0.7;
  for (let i = 0; i < 46; i++) { const x = R() * s, y = R() * s, a = R() * 6.3, l = 4 + R() * 30; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  return wrap(new THREE.CanvasTexture(c), rep);
}
// a fine pebbled finish, as on cast or bead-blasted parts
function grainTex(rep, strength) {
  const s = 128, c = cv(s), g = c.getContext('2d'), R = rng(5);
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const v = R() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(R() * s, R() * s, 1.5, 1.5); }
  return wrap(normalFromHeight(c, strength), rep);
}
// raised dots, as moulded into a grip
function stippleTex(rep) {
  const s = 64, c = cv(s), g = c.getContext('2d');
  g.fillStyle = 'rgb(60,60,60)'; g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgb(230,230,230)';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 16 + (y & 1 ? 12 : 4), y * 16 + 8, 4.6, 0, 7); g.fill(); }
  return wrap(normalFromHeight(c, 3.2), rep);
}
function hazardTex() {
  const c = cv(64), g = c.getContext('2d');
  g.fillStyle = '#c99a12'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#101112';
  for (let k = -2; k < 6; k++) { g.beginPath(); g.moveTo(k * 16, 64); g.lineTo(k * 16 + 8, 64); g.lineTo(k * 16 + 40, 0); g.lineTo(k * 16 + 32, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}
// worn white paint: scuffs, grime gathered in patches, chips down to the primer
function suitTex() {
  const s = 256, c = cv(s), g = c.getContext('2d'), R = rng(21);
  g.fillStyle = '#d2cec3'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '96,90,80' : '236,233,226'},${0.05 + R() * 0.09})`; g.beginPath(); g.ellipse(R() * s, R() * s, 12 + R() * 46, 8 + R() * 26, R() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 2600; i++) { const v = 150 + R() * 90 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 12},0.22)`; g.fillRect(R() * s, R() * s, 1, 1); }
  g.lineWidth = 0.7;
  for (let i = 0; i < 70; i++) { const x = R() * s, y = R() * s, a = R() * 6.3, l = 3 + R() * 26; g.strokeStyle = R() < 0.6 ? 'rgba(70,68,64,0.4)' : 'rgba(250,248,244,0.5)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 44; i++) { g.fillStyle = `rgba(${58 + R() * 30 | 0},${56 + R() * 26 | 0},${54 + R() * 22 | 0},${0.5 + R() * 0.4})`; g.beginPath(); const x = R() * s, y = R() * s; for (let k = 0; k < 5; k++) g.lineTo(x + (R() - 0.5) * 7, y + (R() - 0.5) * 5); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 4;
  return t;
}
// ribs running round a limb or a collar, as on a pressure suit's joints
function ribTex(rep) {
  const s = 64, c = cv(s), g = c.getContext('2d');
  for (let y = 0; y < s; y++) { const v = 128 + Math.sin(y / s * Math.PI * 2 * 4) * 110 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, s, 1); }
  const t = normalFromHeight(c, 2.4); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, rep);
  return t;
}
const std = (o) => new THREE.MeshStandardMaterial(o);
const M = {};
function materials() {
  if (M.metal) return M;
  const r1 = roughTex(9, 3), r2 = roughTex(5, 9), gr = grainTex(22, 1.1), gr2 = grainTex(30, 1.8), ns = new THREE.Vector2(0.14, 0.14), ns2 = new THREE.Vector2(0.4, 0.4);
  M.metal = std({ color: 0x5d6870, metalness: 0.9, roughness: 0.5, roughnessMap: r1, normalMap: gr, normalScale: ns });    // blued receiver steel
  M.alloy = std({ color: 0x858e96, metalness: 0.85, roughness: 0.55, roughnessMap: r2, normalMap: gr, normalScale: ns });    // lighter anodised parts
  M.steel = std({ color: 0x8f969c, metalness: 1, roughness: 0.36, roughnessMap: r2 });                                        // bare steel: barrels, pins, bolts
  M.dark = std({ color: 0x33393e, metalness: 0.9, roughness: 0.46, roughnessMap: r1 });                                        // black oxide small parts
  M.black = std({ color: 0x030404, metalness: 0, roughness: 0.95 });
  M.bore = std({ color: 0x0a0b0c, metalness: 0, roughness: 0.9, side: THREE.BackSide });                                            // the inside of an open tube                                                          // bores and openings
  M.poly = std({ color: 0x2a2e32, metalness: 0.05, roughness: 0.6, normalMap: gr2, normalScale: ns2 });                      // moulded polymer
  M.grip = std({ color: 0x1d2023, metalness: 0, roughness: 0.78, normalMap: stippleTex(70), normalScale: new THREE.Vector2(1, 1) });
  M.rubber = std({ color: 0x17181a, metalness: 0, roughness: 0.96 });
  M.brass = std({ color: 0xb48f3e, metalness: 1, roughness: 0.36, roughnessMap: r2 });
  M.copper = std({ color: 0xa8623a, metalness: 1, roughness: 0.4, roughnessMap: r2 });
  M.hull = std({ color: 0x7a2620, metalness: 0, roughness: 0.5 });
  M.ceramic = std({ color: 0x8d8a80, metalness: 0, roughness: 0.55, normalMap: gr2, normalScale: ns });
  M.olive = std({ color: 0x566049, metalness: 0.5, roughness: 0.66, roughnessMap: r2, normalMap: gr, normalScale: ns });
  M.glass = std({ color: 0x86b8cc, metalness: 1, roughness: 0.04, transparent: true, opacity: 0.3, depthWrite: false });
  M.lens = std({ color: 0x6a4fb0, metalness: 1, roughness: 0.03, transparent: true, opacity: 0.55, depthWrite: false });      // coated scope glass
  M.paint = std({ color: 0xa8861c, metalness: 0, roughness: 0.6 });                                                           // yellow marking paint
  M.hazard = std({ map: hazardTex(), metalness: 0.1, roughness: 0.7 });
  // the marshal's suit: worn white armour over a dark ribbed pressure layer, with webbing straps
  M.glove = std({ color: 0x26282a, metalness: 0, roughness: 0.93, normalMap: gr2, normalScale: ns2 });
  M.shell = std({ color: 0xbfbbb0, map: suitTex(), metalness: 0.05, roughness: 0.62, roughnessMap: r2, normalMap: gr, normalScale: ns });   // hard plates
  M.sleeve = std({ color: 0x2b2d2f, metalness: 0, roughness: 0.82, normalMap: ribTex(16), normalScale: new THREE.Vector2(1, 1) });        // ribbed pressure layer
  M.strap = std({ color: 0x4a473f, metalness: 0, roughness: 0.95, normalMap: gr2, normalScale: ns2 });                        // webbing
  return M;
}

// Lights that change with the state of the gun (charge, heat, an empty magazine): each has a material of its own.
export const LIT = {};
function lit(name, hex, k) {
  if (!LIT[name]) { LIT[name] = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }); LIT[name].userData.base = LIT[name].color.clone(); }
  return LIT[name];
}
export function setLit(name, k) { const m = LIT[name]; if (m) m.color.copy(m.userData.base).multiplyScalar(k); }

// ---- the round counter: one small screen picture shared by every gun ----
const counter = { c: document.createElement('canvas'), last: '', tex: null, mat: null };
counter.c.width = 96; counter.c.height = 48;
export function drawCounter(text, col) {
  const key = text + col;
  if (key === counter.last || !counter.tex) return;
  counter.last = key;
  const g = counter.c.getContext('2d');
  g.fillStyle = '#020506'; g.fillRect(0, 0, 96, 48);
  g.fillStyle = col; g.font = '700 34px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 48, 26);
  counter.tex.needsUpdate = true;
}
// A counter module: a small housing with the screen on its back face, tipped up towards the eye.
function counterUnit(K, s, u, f) {
  if (!counter.tex) { counter.tex = new THREE.CanvasTexture(counter.c); counter.tex.colorSpace = THREE.SRGBColorSpace; counter.mat = new THREE.MeshBasicMaterial({ map: counter.tex, color: new THREE.Color(1.15, 1.15, 1.15) }); }
  K.box(M.dark, 0.03, 0.017, 0.02, s, u, f, [-0.5, 0, 0], 0.002);
  K.put(counter.mat, new THREE.PlaneGeometry(0.024, 0.012), s, u + 0.0048, f - 0.0089, [-0.5, 0, 0]);
}

// ---- parts the long guns share ----
// Pistol grip, raked back, with a moulded panel each side and a butt cap.
function pistolGrip(K, w = 0.03) {
  K.slab(M.poly, [[0.002, -0.03], [-0.03, -0.136], [-0.082, -0.128], [-0.058, -0.045], [-0.066, -0.012], [-0.05, -0.006], [-0.03, -0.03]], w, { bevel: 0.004, round: true });
  K.slab(M.grip, [[-0.008, -0.05], [-0.03, -0.124], [-0.07, -0.118], [-0.05, -0.05]], w + 0.0024, { bevel: 0.0012 });
  K.box(M.dark, w + 0.001, 0.005, 0.056, 0, -0.1345, -0.056, [0.15, 0, 0]);
}
// Trigger guard as a real loop, and the trigger blade inside it.
function triggerGroup(K, w = 0.014, mat = M.poly) {
  K.slab(mat, [[-0.036, -0.026], [0.064, -0.026], [0.064, -0.034], [0.058, -0.064], [0.048, -0.074], [-0.012, -0.074], [-0.024, -0.062], [-0.024, -0.05], [-0.036, -0.036]], w,
    { bevel: 0.0015, holes: [[[-0.012, -0.034], [0.056, -0.034], [0.051, -0.06], [0.044, -0.067], [-0.008, -0.067], [-0.016, -0.058]]] });
  K.part('trigger', [0, -0.03, 0.0215]);
  K.slab(M.steel, [[0.018, -0.03], [0.025, -0.03], [0.024, -0.044], [0.017, -0.058], [0.012, -0.056], [0.018, -0.043]], 0.006, { bevel: 0.001 });
  K.part();
}
// Cross pins that show on both sides.
function pins(K, list, w, r = 0.0028) { for (const [f, u] of list) K.rod(M.steel, r, w + 0.0012, 0, u, f); }
// Fold-down iron sights with tritium dots.
function ironSights(K, fRear, fFront, u, dots = true) {
  K.box(M.dark, 0.022, 0.004, 0.012, 0, u + 0.002, fRear);
  for (const s of [-1, 1]) K.box(M.dark, 0.006, 0.01, 0.008, s * 0.0075, u + 0.008, fRear);
  K.box(M.dark, 0.012, 0.004, 0.012, 0, u + 0.002, fFront); K.box(M.dark, 0.0036, 0.011, 0.007, 0, u + 0.0085, fFront);
  if (dots) {
    const dot = glow(0x8dff9a, 1.0);
    for (const s of [-1, 1]) K.put(dot, new THREE.CircleGeometry(0.0014, 8), s * 0.0075, u + 0.0095, fRear - 0.0042);
    K.put(dot, new THREE.CircleGeometry(0.0014, 8), 0, u + 0.0105, fFront - 0.0037);
  }
}

// ---- P-9 sidearm ----
function pistol(K) {
  // frame: dust cover, trigger guard and grip in one moulding
  K.slab(M.poly, [[-0.074, 0.006], [0.168, 0.006], [0.168, -0.012], [0.162, -0.02], [0.066, -0.02], [0.064, -0.034], [0.058, -0.064], [0.048, -0.074], [0.004, -0.074],
    [-0.026, -0.156], [-0.084, -0.15], [-0.064, -0.07], [-0.07, -0.03], [-0.09, -0.012], [-0.088, 0.0]], 0.028,
    { bevel: 0.0035, round: true, holes: [[[-0.004, -0.03], [0.056, -0.03], [0.051, -0.058], [0.044, -0.066], [0.004, -0.066], [-0.006, -0.05]]] });
  K.slab(M.grip, [[-0.006, -0.082], [-0.028, -0.146], [-0.072, -0.14], [-0.056, -0.082]], 0.0305, { bevel: 0.0012 });
  K.slab(M.grip, [[-0.062, -0.06], [-0.068, -0.03], [-0.078, -0.026], [-0.072, -0.066]], 0.0245, { bevel: 0.001 });    // backstrap texture
  for (let k = 0; k < 4; k++) K.box(M.poly, 0.022, 0.0035, 0.0055, 0, -0.0215, 0.094 + k * 0.0115, null, 0.0008);          // light rail under the dust cover
  // magazine: the floor plate shows under the grip, the body only when it is dropped
  K.part('mag');
  K.box(M.dark, 0.026, 0.01, 0.052, 0, -0.156, -0.055, [0.1, 0, 0]);
  K.box(M.steel, 0.0225, 0.004, 0.044, 0, -0.1495, -0.054, [0.1, 0, 0], 0.0008);
  K.box(M.steel, 0.017, 0.1, 0.026, 0, -0.108, -0.043, [-0.3, 0, 0], 0.002);
  K.tube(M.brass, 0.0042, -0.04, -0.019, 0, -0.058);
  K.part('trigger', [0, -0.032, 0.0215]);
  K.slab(M.steel, [[0.018, -0.032], [0.025, -0.032], [0.024, -0.044], [0.017, -0.058], [0.012, -0.056], [0.018, -0.043]], 0.007, { bevel: 0.001 });
  K.part();
  // barrel and recoil spring guide: hidden inside the slide until it runs back
  K.tube(M.steel, 0.0068, 0.03, 0.166, 0, 0.03); K.tube(M.dark, 0.0042, 0.06, 0.168, 0, 0.0135);
  // slide
  K.part('slide');
  K.slab(M.metal, [[-0.078, 0.007], [-0.078, 0.036], [-0.07, 0.046], [0.158, 0.046], [0.17, 0.036], [0.17, 0.007]], 0.0275, { bevel: 0.0045 });
  for (let k = 0; k < 7; k++) K.box(M.metal, 0.0293, 0.027, 0.0026, 0, 0.024, -0.068 + k * 0.0062, [0.3, 0, 0], 0.0008);    // rear cocking serrations
  for (let k = 0; k < 4; k++) K.box(M.metal, 0.0293, 0.027, 0.0026, 0, 0.024, 0.128 + k * 0.0062, [0.3, 0, 0], 0.0008);
  K.box(M.black, 0.0165, 0.003, 0.046, 0.0035, 0.0452, 0.03, null, 0.0005);                                                 // ejection port
  K.box(M.steel, 0.0135, 0.003, 0.04, 0.0035, 0.0458, 0.03, null, 0.001);                                                   // barrel hood showing in it
  K.box(M.black, 0.002, 0.014, 0.046, 0.0138, 0.035, 0.03, null, 0.0005);
  K.box(M.dark, 0.002, 0.006, 0.02, 0.0142, 0.04, -0.005);                                                                  // extractor
  K.part(); K.tube(M.steel, 0.0078, 0.166, 0.178, 0, 0.03); K.tube(M.black, 0.0048, 0.17, 0.1786, 0, 0.03);                 // muzzle crown, fixed to the barrel
  K.tube(M.dark, 0.0045, 0.168, 0.1725, 0, 0.0135); K.part('slide');                                                        // recoil spring guide
  K.box(M.dark, 0.014, 0.024, 0.0025, 0, 0.026, -0.0785);                                                                   // striker plate
  ironSights(K, -0.064, 0.152, 0.046);
  K.text('P-9  KHI ARMS  9x21', 0.0052, -0.0141, 0.031, 0.045, 'L');
  K.part();
  // controls on the left side
  K.box(M.dark, 0.0022, 0.0045, 0.034, -0.0148, 0.0035, 0.052); K.box(M.dark, 0.003, 0.007, 0.009, -0.0152, 0.006, 0.038);  // slide stop
  K.rod(M.dark, 0.0042, 0.0025, -0.0148, -0.004, 0.084); K.box(M.dark, 0.0022, 0.004, 0.012, -0.0152, -0.004, 0.09);        // take-down lever
  K.rod(M.dark, 0.0048, 0.003, -0.0148, -0.038, -0.012);                                                                    // magazine release
  K.box(M.dark, 0.0022, 0.005, 0.016, -0.0148, 0.012, -0.05);                                                               // safety
  pins(K, [[0.07, -0.006], [-0.03, -0.012], [-0.066, -0.004]], 0.028, 0.0022);
  // under-barrel aiming module
  K.box(M.alloy, 0.024, 0.024, 0.05, 0, -0.035, 0.118, null, 0.003);
  K.tube(M.dark, 0.0088, 0.14, 0.148, 0, -0.035); K.put(M.lens, new THREE.CircleGeometry(0.007, 14), 0, -0.035, 0.1482, [0, Math.PI, 0]);
  K.box(M.dark, 0.026, 0.006, 0.01, 0, -0.022, 0.118);
  K.put(glow(0x5ef2d0, 1.1), new THREE.CircleGeometry(0.0016, 8), -0.0122, -0.03, 0.1, [0, -Math.PI / 2, 0]);
  K.text('RINGFALL 0417', 0.004, -0.0144, -0.012, 0.118, 'L');
}

// ---- Breaker: pump shotgun ----
function breaker(K) {
  // receiver
  K.slab(M.metal, [[-0.11, 0.05], [0.2, 0.05], [0.2, -0.02], [0.17, -0.027], [-0.04, -0.027], [-0.08, -0.016], [-0.11, 0.004]], 0.044, { bevel: 0.005 });
  K.box(M.black, 0.002, 0.024, 0.078, 0.0222, 0.024, 0.095, null, 0.0005);   // ejection port and bolt
  K.part('bolt'); K.box(M.steel, 0.002, 0.019, 0.07, 0.0226, 0.024, 0.095, null, 0.0008); K.part();
  K.box(M.black, 0.03, 0.002, 0.09, 0, -0.0272, 0.11, null, 0.0005);                                                                              // loading port underneath
  K.rail(M.dark, -0.1, 0.19, 0, 0.05);
  // ghost-ring rear sight and protected front blade
  K.box(M.dark, 0.022, 0.006, 0.016, 0, 0.061, -0.085); K.ring(M.dark, 0.006, 0.0018, 0, 0.073, -0.085);
  for (const s of [-1, 1]) K.box(M.dark, 0.0026, 0.02, 0.012, s * 0.011, 0.07, -0.085);
  // barrel over magazine tube
  K.tube(M.metal, 0.0128, 0.2, 0.69, 0, 0.03); K.tube(M.black, 0.0098, 0.68, 0.6905, 0, 0.03);
  K.tube(M.metal, 0.0118, 0.2, 0.62, 0, 0.0035); K.tube(M.steel, 0.0128, 0.62, 0.642, 0, 0.0035); K.tube(M.dark, 0.006, 0.642, 0.65, 0, 0.0035);
  for (let k = 0; k < 5; k++) K.ring(M.dark, 0.0128, 0.0008, 0, 0.0035, 0.624 + k * 0.004);
  K.slab(M.dark, [[-0.02, 0.048], [0.02, 0.048], [0.02, -0.018], [-0.02, -0.018]], 0.012, { plane: 'front', f: 0.585, bevel: 0.002, s: 0, u: 0,
    holes: [] });                                                                                                                                 // barrel clamp
  // breaching muzzle: a toothed collar
  K.tube(M.dark, 0.0165, 0.672, 0.712, 0, 0.03); K.tube(M.black, 0.0125, 0.7, 0.7125, 0, 0.03);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; K.box(M.dark, 0.0055, 0.0055, 0.014, Math.sin(a) * 0.0142, 0.03 + Math.cos(a) * 0.0142, 0.716, [0, 0, -a], 0.0008); }
  // front sight: a tall blade between two wings, level with the middle of the ghost ring
  K.box(M.dark, 0.0034, 0.034, 0.01, 0, 0.057, 0.66); for (const s of [-1, 1]) K.box(M.dark, 0.0024, 0.03, 0.02, s * 0.0085, 0.053, 0.66);
  K.put(glow(0x8dff9a, 1.0), new THREE.CircleGeometry(0.0013, 8), 0, 0.0715, 0.6548);
  // heat shield with real vents: a top plate and two side plates
  const vents = []; for (let k = 0; k < 9; k++) vents.push(slot(0.235 + k * 0.034, -0.0065, 0.259 + k * 0.034, 0.0065));
  K.slab(M.dark, [[0.22, -0.013], [0.545, -0.013], [0.545, 0.013], [0.22, 0.013]], 0.002, { plane: 'top', u: 0.0465, holes: vents, bevel: 0.0006 });
  const side = []; for (let k = 0; k < 9; k++) side.push(slot(0.235 + k * 0.034, 0.028, 0.259 + k * 0.034, 0.038));
  for (const s of [-1, 1]) K.slab(M.dark, [[0.22, 0.02], [0.545, 0.02], [0.545, 0.044], [0.22, 0.044]], 0.002, { s: s * 0.0152, holes: side, bevel: 0.0006, rot: [0, 0, -s * 0.5] });
  // pump fore-end, ribbed, with its action bars
  K.part('pump');
  K.slab(M.poly, [[0.27, 0.014], [0.47, 0.014], [0.47, -0.006], [0.455, -0.022], [0.285, -0.022], [0.27, -0.006]], 0.05, { bevel: 0.005, round: true });
  for (let k = 0; k < 11; k++) K.box(M.poly, 0.0535, 0.02, 0.0065, 0, -0.006, 0.292 + k * 0.016, null, 0.0022);
  for (const s of [-1, 1]) K.box(M.steel, 0.003, 0.007, 0.09, s * 0.0185, 0.004, 0.235);
  // a loose shell, shown only while it is being pushed into the loading port
  K.part('shell'); K.tube(M.hull, 0.0102, 0.089, 0.134, 0, -0.046); K.tube(M.brass, 0.0106, 0.078, 0.089, 0, -0.046);
  K.part();
  // trigger group, grip and stock
  triggerGroup(K, 0.016); pistolGrip(K, 0.032);
  K.slab(M.poly, [[-0.105, 0.036], [-0.3, 0.03], [-0.31, 0.02], [-0.315, -0.092], [-0.262, -0.096], [-0.2, -0.046], [-0.15, -0.03], [-0.105, -0.004]], 0.036,
    { bevel: 0.005, round: true, holes: [slot(-0.285, -0.062, -0.215, -0.012, 0.012)] });
  K.box(M.rubber, 0.04, 0.122, 0.016, 0, -0.034, -0.32, null, 0.005);
  for (let k = 0; k < 5; k++) K.box(M.rubber, 0.0415, 0.004, 0.017, 0, -0.078 + k * 0.022, -0.32, null, 0.001);
  K.rod(M.steel, 0.004, 0.04, 0, 0.014, -0.25);                                                                                                  // sling pin
  // shell carrier on the left with five rounds
  K.box(M.poly, 0.006, 0.04, 0.13, -0.025, 0.012, 0.075, null, 0.002);
  for (let k = 0; k < 5; k++) {
    const f = 0.027 + k * 0.024;
    K.rod(M.hull, 0.0102, 0.046, -0.038, 0.016, f, 'u'); K.rod(M.brass, 0.0106, 0.011, -0.038, -0.0125, f, 'u'); K.rod(M.dark, 0.0035, 0.0115, -0.038, -0.0128, f, 'u');
    K.box(M.poly, 0.012, 0.012, 0.0225, -0.036, 0.008, f, null, 0.002);
  }
  K.rod(M.steel, 0.0036, 0.004, -0.0228, 0.03, 0.17); K.rod(M.dark, 0.0045, 0.004, -0.0228, -0.012, 0.02); K.box(M.dark, 0.003, 0.006, 0.02, -0.0228, -0.016, 0.165);   // bolt release, safety, slide lock
  pins(K, [[0.05, -0.012], [0.15, -0.012]], 0.044);
  counterUnit(K, -0.017, 0.058, -0.04);
  K.text('BREAKER M4  12 GA', 0.0062, -0.0222, 0.038, -0.08, 'L');
  K.text('!MAGNUM LOADS ONLY', 0.0045, -0.0222, -0.004, -0.085, 'L');
}

// ---- Arc Carbine ----
function carbine(K) {
  // upper and lower receivers
  K.slab(M.metal, [[-0.13, 0.05], [0.17, 0.05], [0.17, 0.004], [-0.13, 0.004]], 0.038, { bevel: 0.005 });
  K.slab(M.alloy, [[-0.13, 0.004], [0.165, 0.004], [0.165, -0.024], [0.15, -0.046], [0.082, -0.046], [0.078, -0.027], [-0.07, -0.027], [-0.13, -0.008]], 0.036, { bevel: 0.004 });
  K.box(M.dark, 0.0024, 0.022, 0.085, 0.0196, 0.026, 0.07, null, 0.0008); K.rod(M.dark, 0.003, 0.085, 0.0205, 0.0145, 0.07, 'u', { rot: [Math.PI / 2, 0, 0] });      // dust cover and hinge
  K.slab(M.metal, [[0.0, 0.012], [0.018, 0.012], [0.026, 0.03], [0.0, 0.03]], 0.008, { s: 0.022, bevel: 0.001 });                                                    // case deflector
  K.box(M.dark, 0.034, 0.007, 0.024, 0, 0.046, -0.136, null, 0.002); for (const s of [-1, 1]) K.box(M.dark, 0.008, 0.008, 0.012, s * 0.02, 0.046, -0.13);            // charging handle
  K.rail(M.dark, -0.115, 0.5, 0, 0.05);
  // handguard: slotted side plates round the barrel and its coils
  const row = (u0, u1) => { const h = []; for (let k = 0; k < 5; k++) h.push(slot(0.19 + k * 0.062, u0, 0.238 + k * 0.062, u1)); return h; };
  for (const s of [-1, 1]) {
    K.slab(M.metal, [[0.17, 0.05], [0.505, 0.05], [0.505, 0.012], [0.49, 0.004], [0.17, 0.004]], 0.003, { s: s * 0.0195, holes: [...row(0.034, 0.043), ...row(0.012, 0.021)], bevel: 0.0008 });
    for (let k = 0; k < 6; k++) K.rod(M.steel, 0.002, 0.0015, s * 0.0212, 0.0275, 0.182 + k * 0.062);
  }
  K.slab(M.metal, [[0.17, -0.0195], [0.505, -0.0195], [0.505, 0.0195], [0.17, 0.0195]], 0.003, { plane: 'top', u: 0.0045, holes: row(-0.006, 0.006), bevel: 0.0008 });
  K.box(M.metal, 0.042, 0.004, 0.335, 0, 0.049, 0.3375, null, 0.001);
  K.box(M.metal, 0.042, 0.05, 0.006, 0, 0.027, 0.505, null, 0.002);                                                                                                  // end cap
  K.tube(M.steel, 0.0085, 0.17, 0.58, 0, 0.027);
  for (let k = 0; k < 7; k++) { K.ring(M.copper, 0.0125, 0.0032, 0, 0.027, 0.2 + k * 0.045); }
  K.tube(lit('coil', 0x55d8ff, 0.5), 0.0092, 0.19, 0.49, 0, 0.027, { seg: 10 });                                                                                            // the charge showing between the coils
  // emitter: a slotted sleeve and two prongs
  K.tube(M.dark, 0.0125, 0.565, 0.625, 0, 0.027); K.tube(M.black, 0.0075, 0.61, 0.6255, 0, 0.027);
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) K.box(M.black, 0.002, 0.007, 0.01, s * 0.0122, 0.027, 0.578 + k * 0.014, null, 0.0005);
  for (const s of [-1, 1]) K.box(M.steel, 0.0035, 0.007, 0.07, s * 0.0155, 0.027, 0.63, null, 0.001);
  // cell magazine with a charge window
  K.part('mag');
  K.slab(M.poly, [[0.086, -0.04], [0.146, -0.04], [0.158, -0.165], [0.094, -0.168]], 0.027, { bevel: 0.003, round: true });
  for (let k = 0; k < 5; k++) K.box(M.poly, 0.0288, 0.006, 0.05, 0, -0.07 - k * 0.019, 0.122 + k * 0.0022, [-0.09, 0, 0], 0.002);
  K.box(M.dark, 0.03, 0.01, 0.07, 0, -0.169, 0.126, [-0.03, 0, 0], 0.003);
  K.box(lit('cell', 0x55d8ff, 0.9), 0.0005, 0.07, 0.005, -0.0139, -0.105, 0.1, [-0.09, 0, 0], 0.0001);
  K.part();
  // charging handle on the left, riding in a slot: it runs back with the bolt at every shot
  K.box(M.black, 0.0012, 0.0075, 0.125, -0.0193, 0.0415, 0.045, null, 0.0004);
  K.part('handle'); K.rod(M.steel, 0.0034, 0.014, -0.025, 0.0415, 0.098); K.rod(M.dark, 0.0058, 0.011, -0.0355, 0.0415, 0.098, 's', { r2: 0.0048 }); K.part();
  K.rod(M.dark, 0.005, 0.004, -0.0195, -0.03, 0.07); K.box(M.dark, 0.003, 0.01, 0.012, 0.0195, -0.034, 0.072);                                                       // magazine catch
  // controls
  triggerGroup(K, 0.014, M.alloy); pistolGrip(K, 0.03);
  K.rod(M.dark, 0.0052, 0.004, -0.0195, -0.004, -0.036); K.box(M.dark, 0.003, 0.0045, 0.024, -0.021, -0.004, -0.026, [0.5, 0, 0]);                                    // selector
  K.box(M.dark, 0.003, 0.026, 0.01, -0.0198, 0.012, 0.062); K.box(M.dark, 0.004, 0.012, 0.014, -0.0205, 0.024, 0.062);                                               // bolt catch
  pins(K, [[0.148, -0.012], [-0.062, -0.01], [0.03, -0.016]], 0.036);
  // sight: an open reflex window on a clamp
  K.box(M.dark, 0.032, 0.012, 0.062, 0, 0.066, 0.02, null, 0.002); for (const f of [0.0, 0.04]) K.rod(M.steel, 0.004, 0.04, 0, 0.064, f);
  K.slab(M.dark, [[-0.02, 0.0], [0.02, 0.0], [0.02, 0.03], [0.014, 0.038], [-0.014, 0.038], [-0.02, 0.03]], 0.02, { plane: 'front', u: 0.072, f: 0.036, bevel: 0.0007,
    holes: [[[-0.0165, 0.004], [0.0165, 0.004], [0.0165, 0.029], [0.012, 0.0345], [-0.012, 0.0345], [-0.0165, 0.029]]] });
  K.put(M.glass, new THREE.PlaneGeometry(0.034, 0.031), 0, 0.0915, 0.04);
  K.put(glow(0xff4a3a, 1.6), new THREE.CircleGeometry(0.0011, 8), 0, 0.0915, 0.0395);
  K.box(M.dark, 0.014, 0.012, 0.03, 0.012, 0.078, 0.004, null, 0.002); K.rod(M.steel, 0.004, 0.006, 0.021, 0.078, 0.004);                                            // battery cap and dial
  ironSights(K, -0.1, 0.48, 0.0595, false);
  // stock: buffer tube and a skeleton butt
  K.tube(M.metal, 0.0125, -0.29, -0.13, 0, 0.027); K.tube(M.dark, 0.015, -0.142, -0.13, 0, 0.027);
  K.slab(M.poly, [[-0.17, 0.046], [-0.305, 0.046], [-0.318, 0.03], [-0.322, -0.07], [-0.285, -0.08], [-0.25, -0.02], [-0.17, 0.006]], 0.034,
    { bevel: 0.004, round: true, holes: [[[-0.262, 0.004], [-0.295, 0.004], [-0.3, -0.05], [-0.285, -0.056]]] });
  K.box(M.rubber, 0.037, 0.108, 0.012, 0, -0.02, -0.327, null, 0.004);
  K.box(M.dark, 0.012, 0.012, 0.03, 0, 0.004, -0.2, null, 0.002);                                                                                                    // length latch
  // vertical foregrip and the feed line from the cell to the coils
  K.box(M.dark, 0.026, 0.008, 0.04, 0, -0.0005, 0.33, null, 0.002);
  K.rod(M.poly, 0.0125, 0.075, 0, -0.042, 0.33, 'u', { r2: 0.0145 }); for (let k = 0; k < 5; k++) K.ring(M.poly, 0.0138, 0.0018, 0, -0.022 - k * 0.011, 0.33, 'u');
  K.cable(M.rubber, [[-0.019, -0.036, 0.15], [-0.027, -0.03, 0.17], [-0.028, -0.006, 0.2], [-0.023, 0.006, 0.235], [-0.014, 0.012, 0.25]], 0.0028);
  counterUnit(K, 0, 0.066, -0.075);
  K.text('ARC-7 CARBINE', 0.0058, -0.0192, 0.03, -0.035, 'L');
  K.text('SAFE', 0.0034, -0.0192, 0.006, -0.036, 'L'); K.text('#FIRE', 0.0034, -0.0192, -0.016, -0.02, 'L');
  K.text('!HIGH VOLTAGE', 0.004, -0.0182, 0.028, 0.105, 'L');
}

// ---- Lancer: shoulder launcher ----
function lancer(K) {
  const u0 = 0.036, R = 0.043;
  K.tube(M.olive, R, -0.3, 0.5, 0, u0, { seg: 28 });
  for (const f of [-0.27, -0.1, 0.12, 0.3, 0.47]) K.tube(M.dark, R + 0.0025, f - 0.007, f + 0.007, 0, u0, { seg: 28 });
  // muzzle bell and the nose of the loaded lance
  K.lathe(M.olive, [[0.5, R], [0.535, R + 0.006], [0.56, R + 0.013], [0.566, R + 0.013], [0.566, R + 0.008], [0.54, R - 0.003], [0.5, R - 0.004]], 0, u0, 0, 28);
  K.tube(M.black, R - 0.004, 0.4, 0.5, 0, u0, { seg: 24 });
  K.part('lance');
  K.lathe(M.steel, [[0.47, 0.03], [0.5, 0.027], [0.525, 0.016], [0.536, 0.004], [0.537, 0.0]], 0, u0, 0, 20);
  K.tube(M.hazard, 0.0305, 0.474, 0.482, 0, u0, { seg: 20 });
  K.tube(M.olive, 0.03, 0.2, 0.47, 0, u0, { seg: 20 }); K.tube(M.dark, 0.022, 0.13, 0.2, 0, u0, { seg: 16, r2: 0.03 });      // the body and motor, seen only while loading
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.78; K.box(M.dark, 0.0016, 0.03, 0.06, Math.sin(a) * 0.03, u0 + Math.cos(a) * 0.03, 0.16, [0, 0, -a], 0.0005); }
  K.part();
  // rear venturi with blast slots
  K.lathe(M.dark, [[-0.3, R], [-0.33, R + 0.004], [-0.39, R + 0.02], [-0.396, R + 0.02], [-0.396, R + 0.014], [-0.33, R - 0.004], [-0.3, R - 0.004]].reverse(), 0, u0, 0, 28);
  for (const f of [-0.25, -0.238]) K.tube(M.paint, R + 0.0006, f - 0.003, f + 0.003, 0, u0, { seg: 28 });
  for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; K.box(M.black, 0.006, 0.002, 0.03, Math.sin(a) * (R + 0.0115), u0 + Math.cos(a) * (R + 0.0115), -0.36, [0.3 * Math.cos(a), 0, -a], 0.0005); }
  // fire control: grip housing, trigger, foregrip
  K.slab(M.metal, [[-0.085, -0.004], [0.13, -0.004], [0.14, -0.012], [0.14, -0.027], [-0.085, -0.027]], 0.04, { bevel: 0.004 });
  triggerGroup(K, 0.016, M.metal); pistolGrip(K, 0.032);
  K.box(M.dark, 0.03, 0.012, 0.05, 0, -0.012, 0.27, null, 0.003);
  K.rod(M.poly, 0.0135, 0.085, 0, -0.06, 0.27, 'u', { r2: 0.0155 }); for (let k = 0; k < 6; k++) K.ring(M.poly, 0.0148, 0.0018, 0, -0.034 - k * 0.011, 0.27, 'u');
  // shoulder rest
  K.slab(M.rubber, [[-0.12, -0.008], [-0.23, -0.008], [-0.25, -0.03], [-0.25, -0.075], [-0.15, -0.075], [-0.12, -0.04]], 0.056, { bevel: 0.008, round: true });
  K.box(M.dark, 0.03, 0.02, 0.09, 0, -0.008, -0.17, null, 0.003);
  // sighting unit on a rail: a box optic with front glass and a rubber eyecup
  K.box(M.dark, 0.026, 0.008, 0.2, 0, u0 + R + 0.002, 0.07, null, 0.002); K.rail(M.dark, -0.025, 0.165, 0, u0 + R + 0.004);
  const us = u0 + R + 0.04;
  K.box(M.metal, 0.046, 0.05, 0.11, -0.004, us, 0.07, null, 0.005);
  K.tube(M.dark, 0.017, 0.12, 0.142, -0.004, us + 0.002); K.put(M.lens, new THREE.CircleGeometry(0.0145, 18), -0.004, us + 0.002, 0.1405, [0, Math.PI, 0]);
  K.tube(M.rubber, 0.016, -0.012, 0.016, -0.004, us + 0.002, { r2: 0.014 }); K.put(M.glass, new THREE.CircleGeometry(0.0125, 18), -0.004, us + 0.002, -0.0105);
  K.box(M.dark, 0.012, 0.014, 0.03, 0.024, us - 0.006, 0.09, null, 0.002);                                                                    // rangefinder window housing
  K.put(M.lens, new THREE.PlaneGeometry(0.008, 0.01), 0.024, us - 0.006, 0.1055, [0, Math.PI, 0]);
  K.rod(M.steel, 0.006, 0.008, -0.004, us + 0.029, 0.07, 'u'); K.rod(M.steel, 0.006, 0.008, -0.031, us, 0.07);                                 // adjustment drums
  for (const f of [0.03, 0.11]) K.box(M.dark, 0.05, 0.012, 0.012, -0.004, us - 0.027, f, null, 0.002);
  K.put(glow(0xa07bff, 1.3), new THREE.CircleGeometry(0.0018, 8), -0.004, us + 0.0252, 0.026, [-Math.PI / 2, 0, 0]);
  K.cable(M.rubber, [[-0.026, us - 0.02, 0.03], [-0.04, u0 + 0.03, 0.02], [-0.046, u0 - 0.01, 0.03], [-0.03, -0.012, 0.06], [-0.0205, -0.016, 0.08]], 0.0026);
  // carry handle, sling loops, latches
  K.cable(M.dark, [[0.0, u0 + R + 0.001, 0.2], [0.0, u0 + R + 0.03, 0.22], [0.0, u0 + R + 0.03, 0.34], [0.0, u0 + R + 0.001, 0.36]], 0.0045);
  for (const f of [-0.2, 0.42]) K.ring(M.steel, 0.008, 0.002, -R - 0.006, u0, f, 's');
  for (const f of [-0.1, 0.12, 0.3]) K.box(M.steel, 0.004, 0.012, 0.022, -R - 0.002, u0 + 0.008, f + 0.02, null, 0.001);
  counterUnit(K, -0.004, us + 0.033, 0.03);
  K.text('LANCER Mk2  80MM', 0.0085, -R - 0.0006, u0 + 0.012, 0.19, 'L');
  K.text('!DANGER  BACKBLAST AREA', 0.0058, -R - 0.0006, u0 + 0.012, -0.16, 'L');
  K.text('#FRONT', 0.005, -R - 0.0006, u0 - 0.012, 0.42, 'L');
}

// ---- Railer ----
function railer(K) {
  K.slab(M.metal, [[-0.14, 0.056], [0.2, 0.056], [0.23, 0.04], [0.23, -0.022], [0.17, -0.03], [-0.07, -0.03], [-0.14, -0.012]], 0.048, { bevel: 0.006 });
  K.slab(M.alloy, [[-0.1, 0.04], [0.16, 0.04], [0.16, 0.012], [-0.1, 0.012]], 0.051, { bevel: 0.002 });                                       // side armour panel
  for (const s of [-1, 1]) for (const [f, u] of [[-0.09, 0.034], [0.15, 0.034], [-0.09, 0.018], [0.15, 0.018]]) K.rod(M.steel, 0.0026, 0.002, s * 0.026, u, f);
  // the two conductor rails, held apart by ceramic blocks inside a slotted shroud
  for (const s of [-1, 1]) K.box(M.copper, 0.007, 0.024, 0.64, s * 0.0105, 0.014, 0.55, null, 0.001);
  const cuts = []; for (let k = 0; k < 5; k++) cuts.push(slot(0.262 + k * 0.118, 0.004, 0.352 + k * 0.118, 0.024, 0.006));
  for (const s of [-1, 1]) K.slab(M.metal, [[0.23, 0.04], [0.86, 0.034], [0.86, -0.006], [0.23, -0.014]], 0.004, { s: s * 0.0185, holes: cuts, bevel: 0.001 });
  for (let k = 0; k < 6; k++) {
    const f = 0.248 + k * 0.118;
    K.box(M.ceramic, 0.044, 0.01, 0.02, 0, 0.0345, f, null, 0.002); K.box(M.ceramic, 0.044, 0.01, 0.02, 0, -0.0065, f, null, 0.002);
    for (const s of [-1, 1]) K.rod(M.steel, 0.0024, 0.003, s * 0.021, 0.014, f);
  }
  K.box(lit('rail', 0xff5fa8, 0.9), 0.012, 0.004, 0.6, 0, 0.014, 0.55, null, 0.0005);                                                               // the charge between the rails
  K.slab(M.dark, [[-0.028, -0.014], [0.028, -0.014], [0.028, 0.044], [-0.028, 0.044]], 0.03, { plane: 'front', f: 0.87, bevel: 0.004, holes: [[[-0.005, 0.002], [0.005, 0.002], [0.005, 0.026], [-0.005, 0.026]]] });
  // capacitor bank on the left, strapped down and wired to the breech
  for (const u of [0.03, -0.006]) {
    K.tube(M.alloy, 0.0165, 0.01, 0.15, -0.043, u); K.tube(M.copper, 0.0172, 0.15, 0.158, -0.043, u); K.tube(M.copper, 0.0172, 0.002, 0.01, -0.043, u);
    K.tube(lit('cap', 0xff5fa8, 1.0), 0.0168, 0.128, 0.132, -0.043, u, { seg: 14 }); K.tube(lit('cap', 0xff5fa8, 1.0), 0.0168, 0.03, 0.034, -0.043, u, { seg: 14 });
    K.rod(M.steel, 0.003, 0.012, -0.043, u, 0.164, 's', { rot: [0, Math.PI / 2, 0] });
    K.cable(M.rubber, [[-0.043, u, 0.166], [-0.042, u + 0.004, 0.2], [-0.032, 0.014 + (u - 0.012) * 0.4, 0.232], [-0.022, 0.014 + (u - 0.012) * 0.3, 0.25]], 0.0034);
  }
  for (const f of [0.04, 0.12]) K.box(M.dark, 0.008, 0.078, 0.008, -0.058, 0.012, f, null, 0.002);
  K.box(M.dark, 0.02, 0.07, 0.15, -0.03, 0.012, 0.08, null, 0.003);
  // telescopic sight in two rings
  K.rail(M.dark, -0.12, 0.2, 0, 0.056);
  const us = 0.098;
  K.tube(M.metal, 0.0135, -0.1, 0.17, 0, us); K.lathe(M.metal, [[0.17, 0.0135], [0.2, 0.021], [0.25, 0.021], [0.25, 0.0185], [0.2, 0.0185]], 0, us);
  K.lathe(M.metal, [[-0.1, 0.0135], [-0.115, 0.018], [-0.15, 0.018], [-0.15, 0.015], [-0.115, 0.015]].reverse(), 0, us); K.tube(M.rubber, 0.019, -0.166, -0.148, 0, us, { r2: 0.0185 });
  K.put(M.lens, new THREE.CircleGeometry(0.0185, 20), 0, us, 0.244, [0, Math.PI, 0]); K.put(M.glass, new THREE.CircleGeometry(0.015, 20), 0, us, -0.16);
  K.box(M.metal, 0.03, 0.03, 0.036, 0, us, 0.035, null, 0.004);
  K.rod(M.dark, 0.0095, 0.016, 0, us + 0.022, 0.035, 'u'); K.rod(M.dark, 0.0095, 0.016, 0.022, us, 0.035); K.rod(M.dark, 0.008, 0.012, -0.02, us, 0.035);
  for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; K.box(M.steel, 0.0012, 0.004, 0.0012, Math.sin(a) * 0.0096, us + 0.027, 0.035 - Math.cos(a) * 0.0096, null, 0.0003); }
  for (const f of [-0.045, 0.115]) { K.box(M.dark, 0.012, 0.03, 0.014, 0, us - 0.022, f, null, 0.002); K.ring(M.dark, 0.0145, 0.003, 0, us, f); K.rod(M.steel, 0.0025, 0.036, 0, us - 0.03, f); }
  // magazine, controls, bolt handle
  K.part('mag');
  K.slab(M.poly, [[0.082, -0.03], [0.16, -0.03], [0.156, -0.1], [0.086, -0.1]], 0.03, { bevel: 0.003, round: true });
  for (let k = 0; k < 3; k++) K.box(M.poly, 0.0318, 0.005, 0.06, 0, -0.05 - k * 0.016, 0.121, null, 0.002);
  K.box(M.dark, 0.033, 0.008, 0.078, 0, -0.103, 0.121, null, 0.003);
  K.box(M.brass, 0.012, 0.01, 0.05, 0, -0.027, 0.121, null, 0.003);
  K.part('bolt', [0.012, 0.022, -0.02]);
  K.rod(M.steel, 0.0045, 0.04, 0.042, 0.022, -0.02); K.ball(M.dark, 0.009, 0.064, 0.022, -0.02); K.tube(M.steel, 0.008, -0.04, 0.0, 0.012, 0.022);
  K.part();
  K.box(M.black, 0.002, 0.012, 0.075, 0.0245, 0.022, -0.045, null, 0.0005);                                                     // the slot the bolt handle runs in
  triggerGroup(K, 0.016, M.metal); pistolGrip(K, 0.032);
  K.rod(M.dark, 0.0052, 0.004, -0.0248, -0.008, -0.04); K.box(M.dark, 0.003, 0.0045, 0.022, -0.026, -0.008, -0.03, [0.5, 0, 0]);
  pins(K, [[0.18, -0.014], [-0.06, -0.014]], 0.048);
  // stock with a cheek rest and butt pad
  K.slab(M.poly, [[-0.14, 0.046], [-0.33, 0.04], [-0.345, 0.026], [-0.35, -0.085], [-0.3, -0.092], [-0.24, -0.04], [-0.19, -0.028], [-0.14, -0.01]], 0.04,
    { bevel: 0.005, round: true, holes: [[[-0.2, 0.02], [-0.3, 0.014], [-0.315, -0.05], [-0.285, -0.056], [-0.235, -0.01]]] });
  K.box(M.alloy, 0.036, 0.016, 0.12, 0, 0.049, -0.25, null, 0.006); for (const f of [-0.29, -0.21]) K.rod(M.steel, 0.003, 0.03, 0, 0.044, f, 'u');
  K.box(M.rubber, 0.044, 0.125, 0.016, 0, -0.026, -0.356, null, 0.005);
  // folded bipod under the shroud
  K.box(M.dark, 0.03, 0.014, 0.03, 0, -0.022, 0.3, null, 0.003);
  for (const s of [-1, 1]) { K.tube(M.alloy, 0.0048, 0.31, 0.52, s * 0.0115, -0.03); K.box(M.rubber, 0.012, 0.012, 0.02, s * 0.0115, -0.03, 0.53, null, 0.003); }
  counterUnit(K, -0.019, 0.066, -0.1);
  K.text('RAILER LR-2', 0.0062, -0.0258, 0.027, -0.05, 'L');
  K.text('!CAPACITOR 4 KV  DO NOT OPEN', 0.0042, -0.0258, 0.016, -0.085, 'L');
}

// ---- Hornet: a compact machine pistol with a very high rate of fire ----
function smg(K) {
  const ub = 0.03;
  // a pressed upper over a polymer lower that carries the magazine well
  K.slab(M.metal, [[-0.105, 0.054], [0.19, 0.054], [0.212, 0.04], [0.212, 0.006], [-0.105, 0.006]], 0.036, { bevel: 0.004 });
  K.slab(M.poly, [[-0.105, 0.006], [0.212, 0.006], [0.212, -0.012], [0.16, -0.024], [0.156, -0.066], [0.084, -0.07], [0.08, -0.027], [-0.07, -0.027], [-0.105, -0.008]], 0.034, { bevel: 0.004, round: true });
  for (let k = 0; k < 4; k++) K.box(M.poly, 0.0362, 0.004, 0.06, 0, -0.034 - k * 0.009, 0.12, [-0.04, 0, 0], 0.0015);            // ribs on the magazine well
  K.box(M.black, 0.002, 0.02, 0.06, 0.0182, 0.032, 0.1, null, 0.0005); K.box(M.steel, 0.002, 0.015, 0.05, 0.0186, 0.032, 0.1, null, 0.0008);   // ejection port and bolt
  // cocking handle on the left, riding in a slot: it runs with the bolt at every shot
  K.box(M.black, 0.0012, 0.0075, 0.11, -0.0183, 0.04, 0.1, null, 0.0004);
  K.part('handle'); K.rod(M.steel, 0.0034, 0.014, -0.024, 0.04, 0.14); K.rod(M.dark, 0.006, 0.012, -0.0345, 0.04, 0.14, 's', { r2: 0.005 }); K.part();
  K.rail(M.dark, -0.095, 0.185, 0, 0.054);
  // short barrel in a ringed jacket, and a fat ported moderator
  K.tube(M.steel, 0.0072, 0.2, 0.27, 0, ub);
  K.tube(M.metal, 0.0155, 0.212, 0.262, 0, ub, { seg: 16 });
  for (let k = 0; k < 3; k++) K.ring(M.dark, 0.0158, 0.0016, 0, ub, 0.224 + k * 0.013);
  K.tube(M.dark, 0.0195, 0.262, 0.385, 0, ub);
  for (let k = 0; k < 5; k++) for (let j = 0; j < 6; j++) { const a = j * Math.PI / 3 + (k & 1) * 0.52; K.box(M.black, 0.0055, 0.002, 0.01, Math.sin(a) * 0.0193, ub + Math.cos(a) * 0.0193, 0.287 + k * 0.018, [0, 0, -a], 0.0005); }
  K.tube(M.steel, 0.0165, 0.385, 0.392, 0, ub); K.tube(M.black, 0.0062, 0.386, 0.3926, 0, ub);
  K.box(M.dark, 0.0034, 0.012, 0.008, 0, 0.0555, 0.37);                                                                         // front post
  // fore-end with a stubby upright grip
  K.slab(M.poly, [[0.212, 0.014], [0.3, 0.014], [0.3, -0.002], [0.285, -0.016], [0.212, -0.012]], 0.034, { bevel: 0.004, round: true });
  K.box(M.dark, 0.024, 0.008, 0.036, 0, -0.016, 0.262, null, 0.002);
  K.rod(M.poly, 0.012, 0.062, 0, -0.05, 0.262, 'u', { r2: 0.0138 }); for (let k = 0; k < 4; k++) K.ring(M.poly, 0.0132, 0.0018, 0, -0.03 - k * 0.011, 0.262, 'u');
  // stick magazine with witness holes
  K.part('mag');
  K.slab(M.dark, [[0.094, -0.05], [0.148, -0.05], [0.154, -0.225], [0.102, -0.228]], 0.022, { bevel: 0.0025 });
  for (let k = 0; k < 6; k++) { K.box(M.black, 0.0226, 0.0055, 0.0075, 0, -0.085 - k * 0.022, 0.118 + k * 0.0008, null, 0.0008); K.box(M.brass, 0.0229, 0.003, 0.0045, 0, -0.085 - k * 0.022, 0.118 + k * 0.0008, null, 0.0008); }
  K.box(M.poly, 0.026, 0.012, 0.062, 0, -0.231, 0.128, [-0.03, 0, 0], 0.003);
  K.box(M.brass, 0.01, 0.008, 0.03, 0, -0.047, 0.121, null, 0.002);
  K.part();
  K.box(lit('hornet', 0xd8ff5a, 0.9), 0.0005, 0.0045, 0.05, -0.0173, 0.0, 0.12, null, 0.0001);                                  // rounds-left bar over the magazine well
  K.rod(M.dark, 0.005, 0.004, -0.0175, -0.03, 0.068); K.box(M.dark, 0.003, 0.01, 0.012, 0.0175, -0.034, 0.07);                  // magazine catch
  // wire stock, folded forward along the right side
  for (const u of [0.008, 0.04]) K.tube(M.steel, 0.0034, -0.1, 0.1, 0.0215, u);
  K.rod(M.steel, 0.0048, 0.044, 0.02, 0.024, -0.104, 'u'); K.box(M.dark, 0.012, 0.03, 0.012, 0.012, 0.024, -0.106, null, 0.003);
  K.box(M.poly, 0.008, 0.062, 0.05, 0.0265, 0.024, 0.118, null, 0.003); K.box(M.rubber, 0.004, 0.056, 0.044, 0.0315, 0.024, 0.118, null, 0.0015);
  // controls
  triggerGroup(K, 0.014); pistolGrip(K, 0.03);
  K.rod(M.dark, 0.0052, 0.004, -0.0185, -0.004, -0.036); K.box(M.dark, 0.003, 0.0045, 0.024, -0.02, -0.004, -0.026, [0.5, 0, 0]);
  pins(K, [[0.19, -0.002], [-0.062, -0.01], [0.03, -0.016]], 0.034);
  // sight: a short tube on a riser, open at both ends, with the dot floating in it
  K.box(M.dark, 0.026, 0.016, 0.05, 0, 0.066, 0.03, null, 0.003); for (const f of [0.014, 0.046]) K.rod(M.steel, 0.0036, 0.032, 0, 0.063, f);
  K.tube(M.dark, 0.0165, 0.004, 0.056, 0, 0.088, { open: true, seg: 24 }); K.tube(M.bore, 0.0148, 0.004, 0.056, 0, 0.088, { open: true, seg: 24 });
  K.ring(M.dark, 0.0157, 0.0012, 0, 0.088, 0.004); K.ring(M.dark, 0.0157, 0.0012, 0, 0.088, 0.056);
  K.put(M.glass, new THREE.CircleGeometry(0.0148, 20), 0, 0.088, 0.05);
  K.put(glow(0xd8ff5a, 1.7), new THREE.CircleGeometry(0.001, 8), 0, 0.088, 0.0495);
  K.rod(M.dark, 0.005, 0.008, 0.019, 0.088, 0.03);
  counterUnit(K, 0, 0.0625, -0.078);
  K.text('HORNET PDW  5.7x28', 0.0055, -0.0182, 0.028, -0.04, 'L');
  K.text('!1200 RPM', 0.004, -0.0182, 0.016, -0.066, 'L');
}

// ---- Bulwark: belt-fed machine gun ----
function lmg(K) {
  const ub = 0.03;
  // receiver: a tall pressed-steel box with a stiffening rib and rivets
  K.slab(M.metal, [[-0.14, 0.058], [0.25, 0.058], [0.25, -0.016], [0.2, -0.027], [-0.08, -0.027], [-0.14, -0.006]], 0.046, { bevel: 0.005 });
  for (const s of [-1, 1]) { K.box(M.metal, 0.003, 0.01, 0.17, s * 0.0228, -0.008, 0.14, null, 0.0012); for (let k = 0; k < 4; k++) K.rod(M.steel, 0.0024, 0.002, s * 0.0238, 0.05, -0.125 + k * 0.05); }
  K.box(M.black, 0.002, 0.018, 0.075, -0.0232, 0.046, 0.135, null, 0.0005);                                                      // feed port, left
  K.box(M.steel, 0.012, 0.003, 0.08, -0.028, 0.0355, 0.135, [0, 0, 0.25], 0.001);                                                // feed tray lip
  K.box(M.black, 0.002, 0.022, 0.075, 0.0232, 0.03, 0.135, null, 0.0005);                                                        // ejection port, right
  K.box(M.steel, 0.008, 0.003, 0.07, 0.027, 0.017, 0.135, [0, 0, 0.5], 0.001);                                                   // link chute
  K.box(M.steel, 0.036, 0.002, 0.11, 0, 0.0582, 0.14, null, 0.0006); K.box(M.black, 0.016, 0.0022, 0.08, 0, 0.0586, 0.14, null, 0.0004);   // feed tray, seen when the cover is up
  // feed cover: hinged at the front, with the sight on it
  K.part('cover', [0, 0.062, 0.245]);
  K.slab(M.metal, [[-0.105, 0.0585], [0.245, 0.0585], [0.245, 0.068], [0.225, 0.076], [-0.09, 0.076], [-0.105, 0.068]], 0.044, { bevel: 0.003 });
  K.rail(M.dark, -0.085, 0.215, 0, 0.076);
  K.box(M.dark, 0.034, 0.012, 0.064, 0, 0.09, 0.03, null, 0.002); for (const f of [0.008, 0.052]) K.rod(M.steel, 0.004, 0.042, 0, 0.087, f);
  K.slab(M.dark, [[-0.021, 0], [0.021, 0], [0.021, 0.032], [0.015, 0.038], [-0.015, 0.038], [-0.021, 0.032]], 0.034, { plane: 'front', u: 0.096, f: 0.03, bevel: 0.0007,
    holes: [[[-0.0175, 0.004], [0.0175, 0.004], [0.0175, 0.03], [0.0125, 0.0345], [-0.0125, 0.0345], [-0.0175, 0.03]]] });
  K.put(M.glass, new THREE.PlaneGeometry(0.036, 0.031), 0, 0.1155, 0.034);
  K.put(glow(0xff5a2a, 1.6), new THREE.RingGeometry(0.0034, 0.0041, 20), 0, 0.1155, 0.0335); K.put(glow(0xff5a2a, 1.8), new THREE.CircleGeometry(0.0008, 8), 0, 0.1155, 0.0333);
  K.part();
  K.rod(M.steel, 0.0042, 0.05, 0, 0.062, 0.247);                                                                                 // cover hinge
  K.box(M.dark, 0.032, 0.016, 0.03, 0, 0.062, -0.122, null, 0.003);                                                              // cover latch
  counterUnit(K, 0, 0.076, -0.126);
  // heavy barrel in a slotted jacket: the barrel glows through the slots as it heats
  K.tube(M.steel, 0.0105, 0.25, 0.76, 0, ub);
  K.tube(lit('heat', 0xff5a1e, 1), 0.0112, 0.262, 0.572, 0, ub, { seg: 12 });
  const row = (a, b) => { const h = []; for (let k = 0; k < 6; k++) h.push(slot(0.27 + k * 0.051, a, 0.309 + k * 0.051, b)); return h; };
  for (const s of [-1, 1]) K.slab(M.dark, [[0.25, 0.008], [0.582, 0.008], [0.582, 0.052], [0.25, 0.052]], 0.0026, { s: s * 0.0215, holes: [...row(0.036, 0.046), ...row(0.014, 0.024)], bevel: 0.0007 });
  K.slab(M.dark, [[0.25, -0.0215], [0.582, -0.0215], [0.582, 0.0215], [0.25, 0.0215]], 0.0026, { plane: 'top', u: 0.052, holes: row(-0.0065, 0.0065), bevel: 0.0007 });
  for (const f of [0.253, 0.582]) K.box(M.dark, 0.0456, 0.047, 0.007, 0, 0.0295, f, null, 0.002);
  K.tube(M.metal, 0.0065, 0.25, 0.62, 0, 0.001);                                                                                 // gas tube
  K.box(M.metal, 0.024, 0.042, 0.03, 0, 0.016, 0.615, null, 0.004);                                                              // gas block
  K.box(M.dark, 0.0036, 0.03, 0.01, 0, 0.05, 0.615); for (const s of [-1, 1]) K.box(M.dark, 0.0026, 0.024, 0.018, s * 0.009, 0.046, 0.615);
  K.lathe(M.dark, [[0.74, 0.0115], [0.752, 0.017], [0.812, 0.021], [0.812, 0.0175], [0.756, 0.0125], [0.74, 0.0115]], 0, ub, 0, 20);   // flash hider
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; K.box(M.black, 0.0036, 0.002, 0.034, Math.sin(a) * 0.019, ub + Math.cos(a) * 0.019, 0.785, [0, 0, -a], 0.0005); }
  K.tube(M.black, 0.0062, 0.75, 0.8125, 0, ub);
  // fore-end, ribbed, and the folded bipod
  K.slab(M.poly, [[0.25, 0.01], [0.565, 0.01], [0.565, -0.012], [0.545, -0.032], [0.27, -0.032], [0.25, -0.018]], 0.052, { bevel: 0.006, round: true });
  for (let k = 0; k < 8; k++) K.box(M.poly, 0.0545, 0.016, 0.008, 0, -0.014, 0.3 + k * 0.03, null, 0.0025);
  K.box(M.dark, 0.03, 0.016, 0.03, 0, -0.006, 0.585, null, 0.003);
  for (const s of [-1, 1]) { K.tube(M.alloy, 0.0048, 0.595, 0.775, s * 0.0125, -0.01); K.box(M.rubber, 0.012, 0.012, 0.02, s * 0.0125, -0.01, 0.785, null, 0.003); }
  // carrying handle, folded to the right
  K.box(M.dark, 0.014, 0.01, 0.018, 0.012, 0.058, 0.3, null, 0.002); for (const f of [0.3, 0.38]) K.box(M.steel, 0.02, 0.004, 0.006, 0.026, 0.056, f, [0, 0, -0.5], 0.001);
  K.tube(M.poly, 0.0075, 0.29, 0.39, 0.036, 0.048);
  // ammunition box under the receiver, and the belt up into the feed port
  K.box(M.dark, 0.05, 0.008, 0.1, 0, -0.03, 0.137, null, 0.002);
  K.part('mag');
  K.box(M.olive, 0.084, 0.098, 0.128, -0.006, -0.085, 0.137, null, 0.006);
  K.box(M.dark, 0.086, 0.008, 0.13, -0.006, -0.038, 0.137, null, 0.003);
  for (const f of [0.085, 0.189]) K.box(M.olive, 0.0858, 0.088, 0.006, -0.006, -0.088, f, null, 0.002);
  K.box(M.steel, 0.004, 0.022, 0.014, -0.0495, -0.052, 0.137, null, 0.001);
  K.text('!6.8 BELT  75 RDS', 0.0058, -0.0487, -0.095, 0.137, 'L');
  K.part('belt');
  for (let k = 0; k < 6; k++) {
    const t = k / 5, u = -0.03 + t * 0.076, s = -0.047 + t * 0.02 - 0.01 * Math.sin(t * Math.PI);
    K.tube(M.brass, 0.0042, 0.106, 0.148, s, u, { seg: 8 }); K.tube(M.copper, 0.0042, 0.148, 0.166, s, u, { seg: 8, r2: 0.0014 });
    K.box(M.dark, 0.0098, 0.0046, 0.012, s, u + 0.0076, 0.128, [0, 0, -0.3], 0.001);
  }
  K.part();
  // charging handle on the left, behind the feed port
  K.box(M.black, 0.0012, 0.008, 0.14, -0.0233, 0.014, -0.02, null, 0.0004);
  K.part('handle'); K.rod(M.steel, 0.004, 0.016, -0.03, 0.014, 0.04); K.rod(M.dark, 0.0068, 0.014, -0.043, 0.014, 0.04, 's', { r2: 0.0056 }); K.part();
  // controls, grip and stock
  triggerGroup(K, 0.018, M.metal); pistolGrip(K, 0.034);
  K.rod(M.dark, 0.0052, 0.004, -0.0238, -0.006, -0.04); K.box(M.dark, 0.003, 0.0045, 0.022, -0.025, -0.006, -0.03, [0.5, 0, 0]);
  pins(K, [[0.215, -0.01], [-0.1, -0.008], [0.03, -0.018]], 0.046);
  K.slab(M.poly, [[-0.14, 0.05], [-0.34, 0.046], [-0.355, 0.03], [-0.36, -0.09], [-0.31, -0.098], [-0.25, -0.04], [-0.19, -0.03], [-0.14, -0.012]], 0.04,
    { bevel: 0.005, round: true, holes: [[[-0.21, 0.02], [-0.31, 0.016], [-0.325, -0.05], [-0.295, -0.058], [-0.245, -0.012]]] });
  K.box(M.rubber, 0.044, 0.13, 0.016, 0, -0.03, -0.366, null, 0.005);
  K.box(M.steel, 0.03, 0.004, 0.06, 0, 0.052, -0.33, [-0.25, 0, 0], 0.001);                                                      // shoulder rest, folded
  K.text('BULWARK MG-60', 0.0062, -0.0233, 0.032, -0.06, 'L');
  K.text('!HOT BARREL', 0.0042, -0.0232, 0.03, 0.42, 'L');
  setLit('heat', 0);
}

// The suit's materials, for the figure of the marshal on the menu (marshal.js).
export function suitMaterials() { return materials(); }

const BUILDERS = { pistol, breaker, carbine, lancer, railer, smg, lmg };
export function buildGunModel(id) {
  materials();
  const K = new Kit();
  BUILDERS[id](K);
  const g = K.build();
  if (g.userData.parts.shell) g.userData.parts.shell.visible = false;      // the loose shell shows only during a reload
  return g;
}

// ---- hands ----
// The hands and forearms are sculpted (sculpt.js): fingers are round limbs bent round what they hold, the fleshy
// parts of the glove are soft pads, and the armour is plates that follow the arm under them.
const HALF = Math.PI / 2;
// A finger or thumb: a round limb through points, r thick at the first and r1 at the last. `ref` is any direction
// the limb never points along.
function digit(K, mat, pts, r, r1 = r, ref = [0, 1, 0]) {
  const n = pts.length, L = new Loft(pts.map((p, i) => ({ at: p, rx: r + (r1 - r) * i / (n - 1) })), { right: ref, cap0: r, cap1: r1 * 0.9 });
  K.put(mat, L.mesh({ seg: 12, rows: Math.max(8, n * 4), capRows: 4, k: 6 }));
  return L;
}
// A soft pad, ws wide, hu tall and lf deep, rounded all over; set at (s, u, f) and turned by rot.
function pad(K, mat, ws, hu, lf, s, u, f, rot = null, n = 2.8) {
  const c = Math.min(hu * 0.3, ws * 0.5, lf * 0.5);
  const L = new Loft([{ at: [0, -hu / 2 + c, 0], rx: ws / 2, rf: lf / 2, n }, { at: [0, 0, 0], rx: ws / 2 * 1.05, rf: lf / 2 * 1.05, n }, { at: [0, hu / 2 - c, 0], rx: ws / 2, rf: lf / 2, n }], { front: [0, 0, 1], cap0: c, cap1: c });
  K.put(mat, L.mesh({ seg: 24, rows: 8, capRows: 5, k: 6 }), s, u, f, rot);
  return L;
}
// The small plate on the back of a finger: on the side of the limb that faces `out` ([x, y, z] in Three.js terms).
function fingerPlate(K, L, out, t0, t1) {
  const n = L.normal(HALF, (t0 + t1) / 2), a = n.x * out[0] + n.y * out[1] + n.z * out[2] > 0 ? HALF : -HALF;
  K.put(M.shell, L.plate({ a: [a - 0.95, a + 0.95], t: [t0, t1], lift: 0.003, bevel: 0.003, cr: 0.004, na: 8, nt: 8 }));
}
// Forearm armour: the ribbed pressure layer, a cuff, two bracers that wrap the arm, a raised plate along the side
// the player sees, a webbing strap with its buckle, and on the right arm the wrist unit with its light. The forearm
// runs along u from the wrist (-len / 2) to the elbow; r0 and r1 are its radii there; `top` is the angle of the
// side that faces the player.
function forearm(F, len, r0, r1, top, unit) {
  const w = -len / 2, lead = 0.014, rad = (d) => r0 + (r1 - r0) * d / len + 0.004 * Math.sin(Math.PI * Math.min(1, d / 0.42));
  const ds = [-lead, 0.03, 0.12, 0.26, 0.42].filter((d) => d < len - 0.04).concat(len);
  const L = new Loft(ds.map((d) => ({ at: [0, w + d, 0], rx: rad(Math.max(0, d)), n: 2.15 })), { front: [0, 0, 1] });
  const T = (d) => (d + lead) / (len + lead);                              // how far along the loft a distance from the wrist is
  F.put(M.sleeve, L.mesh({ seg: 28, k: 2.3 }));
  F.put(M.shell, L.plate({ closed: true, t: [T(0), T(0.044)], lift: 0.0075, bevel: 0.005 }));                                             // cuff
  for (const [d0, d1] of [[0.06, 0.2], [0.214, 0.4]]) F.put(M.shell, L.plate({ a: [top - 2.35, top + 2.35], t: [T(d0), T(d1)], lift: 0.008, bevel: 0.006, cr: 0.014 }));   // bracers
  F.put(M.strap, L.plate({ closed: true, t: [T(0.126), T(0.154)], lift: 0.011, bevel: 0.003, k: 6 }));                                    // strap and buckle
  F.put(M.steel, L.plate({ a: [top + 1.18, top + 1.62], t: [T(0.121), T(0.159)], lift: 0.0145, bevel: 0.003, cr: 0.004 }));
  F.put(M.shell, L.plate({ a: [top - 0.82, top + 0.82], t: [T(0.074), T(0.386)], lift: 0.0175, bevel: 0.008, cr: 0.014 }));             // raised plate
  if (unit) {
    F.put(M.dark, L.plate({ a: [top - 0.42, top + 0.42], t: [T(0.2), T(0.276)], lift: 0.0235, bevel: 0.004, cr: 0.007 }));
    F.put(glow(0x5ef2d0, 1.0), L.plate({ a: [top - 0.24, top + 0.24], t: [T(0.228), T(0.25)], lift: 0.0246, bevel: 0.0015, sink: 0 }));
  }
}

// The right hand round the grip: fingers across the front strap, thumb along the left side, sleeve and wrist armour.
export function buildArm() {
  materials();
  const K = new Kit(), g = M.glove;
  for (let k = 0; k < 3; k++) {                                                    // three fingers under the trigger guard, wrapping to the left side
    const u = -0.088 - k * 0.0195, f = -0.012 - k * 0.006;
    const L = digit(K, g, [[0.036, u, f - 0.034], [0.031, u, f - 0.008], [0.014, u, f + 0.001], [-0.01, u, f + 0.001], [-0.024, u, f - 0.008], [-0.026, u, f - 0.026]], 0.0098, 0.0088);
    fingerPlate(K, L, [0, 0, -1], 0.3, 0.56);
  }
  digit(K, g, [[0.036, -0.052, -0.03], [0.03, -0.05, 0.0], [0.014, -0.05, 0.014], [-0.014, -0.05, 0.018]], 0.0092, 0.008);                  // index finger at the trigger
  const at = [0.03, -0.085, -0.048], rot = [-0.28, 0, 0];
  const back = pad(K, g, 0.023, 0.09, 0.074, ...at, rot, 2.5);                                                                              // back of the hand, and the plate over it
  K.put(M.shell, back.plate({ a: [-1.0, 1.0], t: [0.06, 0.94], lift: 0.0045, bevel: 0.004, cr: 0.012 }), ...at, rot);
  pad(K, g, 0.052, 0.072, 0.034, 0.006, -0.07, -0.088, rot);                                                                                // heel of the hand behind the grip
  digit(K, g, [[-0.019, -0.045, -0.072], [-0.023, -0.038, -0.034], [-0.023, -0.034, 0.004]], 0.0128, 0.0092, [1, 0, 0]);                    // thumb, pointing forward
  K.ball(g, 0.031, 0.022, -0.1, -0.1, [0.95, 1, 1]);                                                                                        // wrist
  const arm = K.build();
  const a = new THREE.Vector3(0.03, -0.125, 0.115), b = new THREE.Vector3(0.15, -0.36, 0.5), dir = b.clone().sub(a), len = dir.length();
  const fore = new THREE.Group(); fore.position.copy(a).addScaledVector(dir, 0.5); fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const F = new Kit();
  forearm(F, len, 0.04, 0.058, HALF, true);
  F.build(fore); arm.add(fore);
  return arm;
}

// The left hand, closed round a bar that runs forward through its middle: palm underneath, fingers up the right
// side, thumb up the left. It holds a pump or a fore-end as it is, and a magazine or an upright grip when turned
// (see HAND_UPRIGHT). The forearm leaves down, left and back, far enough to pass out of view.
export function buildLeftHand() {
  materials();
  const K = new Kit(), g = M.glove;
  const palm = new Loft([{ at: [-0.004, -0.036, 0.04], rx: 0.031, rf: 0.0108, n: 3 }, { at: [-0.004, -0.036, 0], rx: 0.034, rf: 0.0122, n: 3 }, { at: [-0.004, -0.036, -0.04], rx: 0.031, rf: 0.0108, n: 3 }], { front: [0, 1, 0], cap0: 0.008, cap1: 0.008 });
  K.put(g, palm.mesh({ seg: 28, rows: 10, capRows: 5, k: 6 }));
  K.put(M.shell, palm.plate({ a: [3 * HALF - 1.05, 3 * HALF + 1.05], t: [0.1, 0.9], lift: 0.004, bevel: 0.004, cr: 0.01 }));                // plate on the back of the hand
  for (let k = 0; k < 4; k++) {                                                                                                             // fingers up the far side and over the top
    const f = 0.034 - k * 0.0215;
    const L = digit(K, g, [[0.02, -0.041, f], [0.036, -0.032, f], [0.042, -0.009, f], [0.038, 0.014, f], [0.024, 0.025, f], [0.009, 0.024, f]], 0.0098, 0.0088, [0, 0, 1]);
    fingerPlate(K, L, [1, 0, 0], 0.3, 0.6);
  }
  digit(K, g, [[-0.03, -0.041, 0.036], [-0.039, -0.016, 0.027], [-0.036, 0.013, 0.014]], 0.012, 0.0095, [1, 0, 0]);                         // thumb
  K.ball(g, 0.017, -0.027, -0.036, -0.018, [1, 0.95, 1.6]);                                                                                 // ball of the thumb
  K.ball(g, 0.031, -0.014, -0.046, -0.062, [1, 0.74, 1]);                                                                                   // wrist
  const hand = K.build();
  const a = new THREE.Vector3(-0.026, -0.06, 0.082), dir = new THREE.Vector3(-0.5, -0.56, 0.66).normalize(), len = 0.85;
  const fore = new THREE.Group(); fore.position.copy(a).addScaledVector(dir, len / 2); fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const F = new Kit();
  forearm(F, len, 0.04, 0.066, 3 * HALF, false);
  F.build(fore); hand.add(fore);
  return hand;
}
// The marshal's lower leg and boot, for the kick. Built with the knee at the origin: the shin runs down -u to the
// ankle, and the boot's toe points along f.
export function buildLeg() {
  materials();
  const K = new Kit();
  const S = new Loft([{ at: [0, -0.47, 0], rx: 0.05, rf: 0.052 }, { at: [0, -0.36, -0.005], rx: 0.056, rf: 0.06, rb: 0.07 }, { at: [0, -0.2, -0.008], rx: 0.066, rf: 0.066, rb: 0.086 },
    { at: [0, -0.05, 0], rx: 0.07, rf: 0.072 }, { at: [0, 0.03, 0], rx: 0.068, rf: 0.07 }], { front: [0, 0, 1], cap1: 0.04 });
  K.put(M.sleeve, S.mesh({ seg: 28, k: 2.3 }));
  K.put(M.shell, S.plate({ a: [HALF - 1.25, HALF + 1.25], t: [0.2, 0.8], lift: 0.012, bevel: 0.008, cr: 0.02 }));                  // shin plate, and a ridge down it
  K.put(M.shell, S.plate({ a: [HALF - 0.48, HALF + 0.48], t: [0.26, 0.74], lift: 0.02, bevel: 0.007, cr: 0.012 }));
  K.put(M.shell, S.plate({ a: [3 * HALF - 1.05, 3 * HALF + 1.05], t: [0.26, 0.76], lift: 0.011, bevel: 0.008, cr: 0.022 }));       // calf plate
  K.put(M.shell, S.plate({ a: [HALF - 1.1, HALF + 1.1], t: [0.85, 1.75], lift: 0.02, bevel: 0.014, cr: 0.03 }));                   // knee cap
  K.put(M.strap, S.plate({ closed: true, t: [0.1, 0.165], lift: 0.009, bevel: 0.003, k: 6 }));                                     // ankle strap
  // the boot, from the toe back to the heel: flat underneath, high over the instep
  const B = new Loft([[0.2, 0.036, 0.75, 0.7], [0.16, 0.052, 0.8, 0.75], [0.09, 0.055, 1.0, 0.8], [0.0, 0.053, 1.4, 0.85], [-0.05, 0.048, 1.3, 0.9], [-0.078, 0.032, 1.0, 1.0]]
    .map(([f, rx, up, dn]) => ({ at: [0, -0.5, f], rx, rf: rx * up, rb: rx * dn, n: 2.5, nb: 3.6 })), { front: [0, 1, 0], cap0: 0.014, cap1: 0.012 });
  K.put(M.glove, B.mesh({ seg: 28, k: 6 }));
  K.put(M.shell, B.plate({ a: [HALF - 1.3, HALF + 1.3], t: [-0.7, 0.3], lift: 0.008, bevel: 0.006, cr: 0.014 }));                  // toe cap
  K.put(M.rubber, B.plate({ a: [3 * HALF - 1.2, 3 * HALF + 1.2], t: [0.02, 0.98], lift: 0.012, bevel: 0.004, cr: 0.012 }));        // sole, and its tread
  for (let i = 0; i < 6; i++) K.put(M.dark, B.plate({ a: [3 * HALF - 0.9, 3 * HALF + 0.9], t: [0.07 + i * 0.15, 0.15 + i * 0.15], lift: 0.019, bevel: 0.004, na: 10, nt: 6 }));
  return K.build();
}

// Turns the hand so the bar it holds stands upright: palm to the left, fingers round the front, thumb round the back.
export const HAND_UPRIGHT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)));
