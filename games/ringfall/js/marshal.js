// The breach marshal: the figure of the player, shown on the menu and the mission-complete screen. The suit is the
// one whose gloves and forearms you see in play: worn white armour plates over a dark ribbed pressure layer, webbing
// straps, a thick ribbed collar and a helmet with a dark mesh visor.
//
// The figure is sculpted, not assembled from boxes: the body, limbs and helmet are smooth skins drawn through
// cross-sections, and every armour plate is a raised panel that follows the surface under it (see sculpt.js).
// s = right, u = up (0 = the floor), f = forward (the way the marshal faces).
import * as THREE from '../vendor/three.module.min.js';
import { Kit } from './kit.js';
import { Loft, Sculpt, fillet } from './sculpt.js';
import { suitMaterials } from './guns.js';
import { normalFromHeight } from './levelmesh.js';

const PI = Math.PI, TAU = PI * 2, F = PI / 2;                 // F: the angle of straight ahead round an upright loft
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const fr = (c0, c1) => [F + c0, F + c1];                       // angles measured from straight ahead, positive to the marshal's left
const mir = (m, r) => (m > 0 ? r : [PI - r[1], PI - r[0]]);    // the same range on the other side of the body

// the visor: a fine dark mesh that catches a little light
function meshTex() {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.fillStyle = '#5c646b'; g.fillRect(0, 0, s, s);
  g.fillStyle = '#060708';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.beginPath(); g.arc(x * 8 + (y & 1 ? 6 : 2), y * 8 + 4, 2.8, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const n = normalFromHeight(c, 2); n.wrapS = n.wrapT = THREE.RepeatWrapping;
  return [t, n];
}
// the suit's materials, with the shading of plate edges switched on
function own(m, o = {}) {
  const c = m.clone(); c.userData = {}; c.vertexColors = true;
  if (o.color !== undefined) c.color.set(o.color);
  if (o.roughness !== undefined) c.roughness = o.roughness;
  if (o.ribs !== undefined) c.normalScale = new THREE.Vector2(o.ribs, o.ribs);
  return c;
}

export function buildMarshal() {
  const M = suitMaterials(), S = new Sculpt(), K = new Kit();
  const W = own(M.shell), W2 = own(M.shell, { color: 0x9c988e }), U = own(M.sleeve, { ribs: 0.45 }), RUB = own(M.sleeve, { color: 0x161718, roughness: 0.5, ribs: 0.5 });
  const D = own(M.dark), ST = own(M.steel), WEB = own(M.strap), GL = own(M.glove), HOSE = own(M.rubber, { color: 0x1a1b1d, roughness: 0.55 });
  const [vt, vn] = meshTex();
  const VISOR = new THREE.MeshStandardMaterial({ map: vt, normalMap: vn, normalScale: new THREE.Vector2(0.6, 0.6), color: 0xffffff, metalness: 0.4, roughness: 0.5, vertexColors: true });
  const LENS = new THREE.MeshStandardMaterial({ color: 0x06100e, emissive: 0x7fe8d0, emissiveIntensity: 1.3, roughness: 0.3, vertexColors: true });
  const MARK = new THREE.MeshStandardMaterial({ color: 0xc4622a, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const disc = (r, h, b = 0.004) => fillet([[r, 0], [r, h], [0, h]], b);
  const bolt = (L, a, t, h) => S.turn(ST, [[0.0056, 0], [0.0056, 0.002], [0.0034, 0.0046], [0, 0.0052]], L.at(a, t, h), L.normal(a, t), 12);
  // a round-ended bar from a to b
  const bar = (mat, a, b, r, r1 = r, o = {}) => {
    const d = unit(add(b, a, -1)), L = new Loft([{ at: a, rx: r }, { at: b, rx: r1 }], { right: Math.abs(d[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0], cap0: r, cap1: r1 });
    S.add(mat, L.mesh({ seg: 16, rows: 3, capRows: 5, ...o })); return L;
  };

  // ---- helmet: a dark inner shell, with the white outer shell laid over it in panels round the visor ----
  const hu = 1.722, HS = 1.07;                                  // the height of the helmet's middle, and its size
  const helm = new Loft([
    [-0.158, 0.03, 1.05, 1.0], [-0.15, 0.064, 1.08, 0.98], [-0.132, 0.092, 1.1, 0.95], [-0.1, 0.113, 1.1, 0.94], [-0.045, 0.129, 1.08, 0.96], [0.025, 0.133, 1.05, 1.0],
    [0.085, 0.124, 1.01, 1.04], [0.128, 0.102, 0.99, 1.07], [0.154, 0.071, 0.98, 1.08], [0.167, 0.038, 0.99, 1.05], [0.172, 0.014, 1.0, 1.0],
  ].map(([du, rx, fk, bk]) => ({ at: [0, hu + du * HS, -0.004], rx: rx * HS, rf: rx * fk * HS, rb: rx * bk * HS, n: 2.55, nb: 2.3 })), { front: [0, 0, 1], cap0: 0.004, cap1: 0.003 });
  S.loft(D, helm, { seg: 72, rows: 60, shade: 0.55 });
  const HU = (du) => helm.tAt('u', hu + du * HS), vw = (k) => 0.6 + 0.27 * Math.pow(k, 0.7);                    // vw: half the visor's width, bottom (0) to top (1)
  const tA = HU(-0.088), tB = HU(0.078), gap = 0.0045;
  S.plate(VISOR, helm, { a: [(k) => F - vw(k), (k) => F + vw(k)], t: [tA, tB], lift: 0.0035, bevel: 0.004, cr: 0.03, dirt: 0.6, planar: 22 });   // the mesh faceplate, set back inside the shell
  S.plate(W, helm, { a: fr(-1.3, 1.3), t: [tB + gap, HU(0.124)], lift: 0.0185, bevel: 0.01, cr: 0.016 });                                        // brow
  S.plate(W, helm, { closed: true, t: [HU(0.124) + gap, 2], open: 't1', lift: 0.0135, bevel: 0.007 });                                           // crown
  S.plate(W, helm, { a: fr(-1.3, 1.3), t: [HU(-0.142), tA - gap], lift: 0.0175, bevel: 0.01, cr: 0.02 });                                        // jaw guard
  S.plate(W, helm, { a: [F + 2.14, F + TAU - 2.14], t: [HU(-0.125), HU(0.124)], lift: 0.0125, bevel: 0.007, cr: 0.02 });                         // back of the head
  S.plate(W, helm, { a: [3 * F - 0.42, 3 * F + 0.42], t: [HU(-0.06), HU(0.1)], lift: 0.019, bevel: 0.008, cr: 0.02 });
  for (const m of [-1, 1]) {
    const edge = (k) => F + m * (vw(k) + 0.04), far = F + m * 2.1;                                                                               // the side panels follow the visor's edge
    S.plate(W, helm, { a: m > 0 ? [edge, far] : [far, edge], t: [tA, HU(0.124)], lift: 0.014, bevel: 0.008, cr: 0.014 });
    S.plate(W, helm, { a: m > 0 ? [F + 1.36, far] : [far, F - 1.36], t: [HU(-0.135), tA - gap], lift: 0.0125, bevel: 0.007, cr: 0.014 });
    const a = F + m * 1.72, t = HU(-0.034), p = helm.at(a, t, 0.012), n = helm.normal(a, t);                                                     // the round modules over the ears
    S.turn(D, disc(0.046, 0.012), p, n); S.turn(W, disc(0.038, 0.023, 0.006), p, n); S.turn(D, disc(0.024, 0.0265, 0.003), p, n);
    const q = p.clone().addScaledVector(n, 0.0275), up = new THREE.Vector3(0, 1, 0.5), along = up.addScaledVector(n, -up.dot(n)).normalize();
    S.tube(ST, [q.clone().addScaledVector(along, -0.018), q.clone().addScaledVector(along, 0.018)], 0.0034, { seg: 4, radial: 8 });
    const ja = F + m * 0.95, jt = HU(-0.118), jp = helm.at(ja, jt, 0.016), jn = helm.normal(ja, jt);                                             // breather ports at the corners of the jaw
    S.turn(D, disc(0.021, 0.007, 0.003), jp, jn); S.turn(ST, disc(0.012, 0.01, 0.002), jp, jn);
    for (const [da, du] of [[1.2, 0.103], [1.2, -0.108]]) bolt(helm, F + m * da, HU(du), 0.018);
  }
  S.plate(D, helm, { a: fr(-0.32, 0.32), t: [HU(-0.128), HU(-0.104)], lift: 0.0195, bevel: 0.004, cr: 0.006, dirt: 0.2 });                        // vent slot in the jaw
  bar(ST, [0.124, hu + 0.09, -0.06], [0.133, hu + 0.25, -0.075], 0.0028);                                                                        // aerial
  S.ball(D, 0.008, [0.124, hu + 0.092, -0.06]);

  // ---- collar: three thick rolls of ribbed rubber that the helmet sits in ----
  const rolls = [];
  for (let i = 0; i <= 24; i++) {
    const k = i / 24, roll = 1 + 0.085 * Math.sin(k * 2.75 * TAU - 1.3) * (1 - k * 0.6), r = 0.182 - 0.084 * Math.pow(k, 0.8);
    rolls.push({ at: [0, 1.468 + 0.17 * k, -0.014 - 0.006 * k], rx: r * roll, rf: (r - 0.05 * (1 - k)) * roll, rb: (r - 0.034 * (1 - k)) * roll, n: 2.2 });
  }
  S.loft(RUB, new Loft(rolls, { front: [0, 0, 1], cap1: 0.02 }), { seg: 64, rows: 96, k: 2.3 });

  // ---- torso: the pressure layer, then the plates over it ----
  const torso = new Loft([
    { at: [0, 0.8, 0], rx: 0.15, rf: 0.1, rb: 0.108, n: 2.4 },
    { at: [0, 0.9, 0], rx: 0.172, rf: 0.108, rb: 0.115, n: 2.6 },
    { at: [0, 1.0, 0], rx: 0.153, rf: 0.1, rb: 0.098, n: 2.5 },
    { at: [0, 1.14, 0.002], rx: 0.168, rf: 0.112, rb: 0.1, n: 2.6 },
    { at: [0, 1.28, 0.004], rx: 0.2, rf: 0.142, rb: 0.112, n: 2.8 },
    { at: [0, 1.4, 0.002], rx: 0.212, rf: 0.136, rb: 0.116, n: 2.8 },
    { at: [0, 1.475, -0.004], rx: 0.192, rf: 0.108, rb: 0.106, n: 2.6 },
  ], { front: [0, 0, 1], cap0: 0.05, cap1: 0.04 });
  S.loft(U, torso, { seg: 72, k: 2.3 });
  const TU = (u) => torso.tAt('u', u);
  const yokeU = (a) => 1.272 - 0.028 * (0.5 + 0.5 * Math.cos(PI * Math.min(1, Math.abs(a - F) / 1.1)));          // the chest plate's lower edge dips at the middle
  S.plate(W, torso, { a: fr(-1.22, 1.22), t: [(a) => TU(yokeU(a)), 1.46], lift: 0.024, bevel: 0.013, cr: 0.03 });                               // chest plate, up to the collar
  S.plate(W, torso, { a: [(k) => F - 0.33 - 0.17 * k, (k) => F + 0.33 + 0.17 * k], t: [TU(1.283), TU(1.448)], lift: 0.04, bevel: 0.012, cr: 0.024 });   // raised sternum plate
  S.plate(D, torso, { a: fr(-0.22, 0.22), t: [TU(1.3), TU(1.313)], lift: 0.0425, bevel: 0.003, cr: 0.004, dirt: 0.2 });                       // vent slot across its foot
  for (const m of [-1, 1]) S.plate(W, torso, { a: mir(m, fr(0.2, 0.4)), t: [TU(1.405), TU(1.432)], lift: 0.046, bevel: 0.005, cr: 0.007 });      // and a raised tab at each top corner
  S.plate(W, torso, { a: fr(-0.3, 0.3), t: [TU(1.166), (a) => TU(yokeU(a) - 0.017)], lift: 0.015, bevel: 0.008, cr: 0.014 });                  // abdomen, two rows of three
  S.plate(W, torso, { a: fr(-0.27, 0.27), t: [TU(1.072), TU(1.15)], lift: 0.014, bevel: 0.008, cr: 0.014 });
  S.plate(D, torso, { a: fr(-0.085, 0.085), t: [TU(1.186), TU(1.224)], lift: 0.0215, bevel: 0.004, cr: 0.006, dirt: 0.2 });
  S.plate(W, torso, { a: [3 * F - 1.2, 3 * F + 1.2], t: [TU(1.2), 1.46], lift: 0.018, bevel: 0.012, cr: 0.03 });                               // back
  S.plate(W, torso, { a: [3 * F - 0.9, 3 * F + 0.9], t: [TU(1.04), TU(1.185)], lift: 0.014, bevel: 0.009, cr: 0.02 });
  S.plate(WEB, torso, { closed: true, t: [TU(0.953), TU(1.017)], lift: 0.011, bevel: 0.004, dirt: 0.3, k: 6 });                                // belt
  S.plate(D, torso, { a: fr(-0.21, 0.21), t: [TU(0.946), TU(1.024)], lift: 0.02, bevel: 0.006, cr: 0.012, dirt: 0.3 });                          // buckle
  S.plate(W2, torso, { a: fr(-0.11, 0.11), t: [TU(0.964), TU(1.006)], lift: 0.0245, bevel: 0.004, cr: 0.008, dirt: 0.3 });
  S.plate(W, torso, { a: [(k) => F - 0.2 - 0.26 * k, (k) => F + 0.2 + 0.26 * k], t: [TU(0.832), TU(0.94)], lift: 0.016, bevel: 0.01, cr: 0.022 });   // groin plate
  for (const m of [-1, 1]) {
    S.plate(W, torso, { a: mir(m, fr(0.335, 0.98)), t: [TU(1.17), (a) => TU(yokeU(a) - 0.017)], lift: 0.014, bevel: 0.008, cr: 0.014 });
    S.plate(W, torso, { a: mir(m, fr(0.305, 0.86)), t: [TU(1.076), TU(1.153)], lift: 0.013, bevel: 0.008, cr: 0.014 });
    S.plate(W2, torso, { a: mir(m, [PI - 0.5, PI + 0.52]), t: [TU(1.07), TU(1.3)], lift: 0.012, bevel: 0.009, cr: 0.022 });                   // flank
    S.plate(W, torso, { a: mir(m, [PI - 0.92, PI + 0.55]), t: [TU(0.828), TU(0.94)], lift: 0.014, bevel: 0.01, cr: 0.026 });                  // hip
    S.plate(WEB, torso, { a: mir(m, fr(0.42, 0.98)), t: [TU(0.922), TU(1.036)], lift: 0.042, bevel: 0.016, cr: 0.022, dirt: 0.35, k: 6 });    // belt pouch, its flap and stud
    S.plate(WEB, torso, { a: mir(m, fr(0.4, 1.0)), t: [TU(0.99), TU(1.044)], lift: 0.047, bevel: 0.007, cr: 0.014, dirt: 0.35, k: 6 });
    bolt(torso, F + m * 0.7, TU(1.0), 0.047);
    const sa = (k) => F + m * (0.61 + 0.12 * k), hw = 0.105;                                                                                  // shoulder strap: its middle line, and half its width
    S.plate(WEB, torso, { a: [(k) => sa(k) - hw, (k) => sa(k) + hw], t: [TU(1.238), 1.52], lift: 0.0295, bevel: 0.003, sink: 0.002, dirt: 0.3, k: 6 });
    S.plate(ST, torso, { a: [sa(0.36) - hw - 0.012, sa(0.36) + hw + 0.012], t: [TU(1.318), TU(1.345)], lift: 0.035, bevel: 0.004, cr: 0.005, dirt: 0.25 });   // buckle
    const ca = sa(0.72), ct = TU(1.416), p = torso.at(ca, ct, 0.028), n = torso.normal(ca, ct);                                                // hose coupling on the strap
    S.turn(D, disc(0.035, 0.012), p, n); S.turn(W, disc(0.028, 0.021, 0.006), p, n); S.turn(D, disc(0.016, 0.0245, 0.003), p, n);
    for (const [da, u] of [[1.02, 1.3], [1.02, 1.43], [0.2, 1.45]]) bolt(torso, F + m * da, TU(u), 0.024);
  }
  // the mission's badge on the sternum plate: the ring, broken, and the marshal's number
  const chestF = -torso.at(F, TU(1.39), 0.0412).z;
  K.put(MARK, new THREE.RingGeometry(0.014, 0.0215, 32, 1, 0.6, 5.1), 0.052, 1.392, chestF, [0, PI, 0]);
  K.text('MARSHAL 07', 0.0155, -0.022, 1.392, chestF, 'F'); K.text('KEPLER HALO', 0.009, -0.004, 1.335, chestF + 0.0008, 'F');

  // ---- pack: a rounded shell with a tank down each side, and a lamp on an arm over the right shoulder ----
  const pack = new Loft([
    { at: [0, 1.06, -0.205], rx: 0.135, rf: 0.06, rb: 0.07, n: 4 },
    { at: [0, 1.3, -0.21], rx: 0.158, rf: 0.07, rb: 0.085, n: 4 },
    { at: [0, 1.5, -0.205], rx: 0.166, rf: 0.065, rb: 0.08, n: 3.6 },
  ], { front: [0, 0, 1], cap0: 0.03, cap1: 0.046 });
  S.loft(W, pack, { seg: 56 });
  S.plate(D, pack, { a: [3 * F - 0.8, 3 * F + 0.8], t: [0.3, 0.82], lift: 0.007, bevel: 0.005, cr: 0.02, dirt: 0.2 });
  for (const m of [-1, 1]) {
    const tank = bar(W2, [m * 0.196, 1.13, -0.215], [m * 0.196, 1.47, -0.215], 0.043);
    for (const t of [0.12, 0.8]) S.plate(D, tank, { closed: true, t: [t, t + 0.07], lift: 0.004, bevel: 0.003, dirt: 0.2 });
  }
  const pa = [0.14, 1.565, -0.2], pb = [0.212, 1.715, -0.165], pc = [0.224, 1.7, -0.03];
  bar(W2, pa, pb, 0.0115); bar(W2, pb, pc, 0.0095);
  for (const p of [pa, pb]) { S.turn(D, disc(0.021, 0.034), add(p, [-0.017, 0, 0]), [1, 0, 0]); S.turn(ST, disc(0.01, 0.04, 0.002), add(p, [-0.02, 0, 0]), [1, 0, 0]); }
  bar(D, [0.224, 1.7, -0.045], [0.224, 1.697, 0.022], 0.023, 0.026);
  S.turn(ST, [[0.027, 0], [0.027, 0.01], [0.022, 0.012]], [0.224, 1.6965, 0.034], [0, -0.04, 1], 28);
  S.turn(LENS, [[0.017, 0], [0.01, 0.003], [0, 0.004]], [0.224, 1.6962, 0.042], [0, -0.04, 1], 28);

  // ---- arms ----
  const arm = (m, wr, el, sh) => {
    const L = new Loft([
      { at: wr, rx: 0.038, rf: 0.041 }, { at: mix(wr, el, 0.42), rx: 0.052, rf: 0.055 }, { at: mix(wr, el, 0.85), rx: 0.053, rf: 0.055 }, { at: el, rx: 0.054, rf: 0.056 },
      { at: mix(el, sh, 0.22), rx: 0.055, rf: 0.058 }, { at: mix(el, sh, 0.62), rx: 0.066, rf: 0.07 }, { at: mix(el, sh, 0.93), rx: 0.076, rf: 0.08 }, { at: add(sh, [-m * 0.012, 0.03, 0]), rx: 0.073, rf: 0.078 },
    ], { cap0: 0.01, cap1: 0.056 });
    S.loft(U, L, { seg: 40, k: 2.3 });
    const tE = L.tOfQ(3), up = (k) => tE + (1 - tE) * k, R = (a0, a1) => mir(m, [a0, a1]), out = m > 0 ? 0 : PI;      // tE: the elbow; up(k): k of the way from elbow to shoulder
    S.plate(W2, L, { a: R(-1.45, 1.45), t: [up(0.55), up(0.8)], lift: 0.012, bevel: 0.009, cr: 0.03 });                                       // shoulder: a lame, and the pauldron over it
    S.plate(W, L, { a: R(-1.78, 1.78), t: [(a) => up(0.75 - 0.055 * Math.cos(a - out)), 1.84], lift: 0.028, bevel: 0.015, cr: 0.045 });
    S.plate(W, L, { a: R(-0.5, 0.5), t: [up(0.86), 1.5], lift: 0.036, bevel: 0.008, cr: 0.016 });                                             // ridge along the top of the pauldron
    for (const a of [-1.45, 1.45]) bolt(L, m > 0 ? a : PI - a, up(0.86), 0.028);
    S.plate(W, L, { a: R(-1.9, 1.9), t: [up(0.22), up(0.5)], lift: 0.01, bevel: 0.007, cr: 0.022 });                                          // upper arm, with its strap
    S.plate(WEB, L, { closed: true, t: [up(0.33), up(0.4)], lift: 0.0135, bevel: 0.003, dirt: 0.3, k: 6 });
    S.plate(W, L, { a: R(-1.6, -0.02), t: [tE - 0.08, tE + 0.085], lift: 0.02, bevel: 0.02, cr: 0.036 });                                     // elbow cap
    S.plate(W, L, { a: R(-2.3, 2.3), t: [0.105, tE - 0.105], lift: 0.011, bevel: 0.007, cr: 0.022 });                                         // forearm, a second plate along its outside, and the cuff
    S.plate(W, L, { a: R(-0.78, 0.78), t: [0.15, tE - 0.145], lift: 0.02, bevel: 0.008, cr: 0.016 });
    S.plate(W, L, { closed: true, t: [0.018, 0.084], lift: 0.012, bevel: 0.006 });
    if (m < 0) {   // the wrist unit, lit
      S.plate(D, L, { a: R(-0.5, 0.5), t: [0.185, 0.335], lift: 0.0275, bevel: 0.005, cr: 0.009, dirt: 0.2 });
      S.plate(LENS, L, { a: R(-0.26, 0.26), t: [0.25, 0.29], lift: 0.0292, bevel: 0.002, sink: 0, dirt: 0 });
    }
    // the hand, hanging relaxed: palm towards the leg, fingers a little curled
    const d = unit(add(wr, el, -1)), f0 = [0, 0, 1], fw = unit(add(f0, d, -dot(f0, d))), i0 = [-m, 0, 0], inn = unit(add(add(i0, d, -dot(i0, d)), fw, -dot(i0, fw)));
    const at = (down, fwd = 0, inward = 0) => add(add(add(wr, d, down), fw, fwd), inn, inward);
    const palm = new Loft([{ at: at(0.108), rx: 0.0175, rf: 0.044, rb: 0.043, n: 2.8 }, { at: at(0.064), rx: 0.022, rf: 0.047, rb: 0.045, n: 2.6 }, { at: at(0.008), rx: 0.031, rf: 0.038, rb: 0.037, n: 2.2 }], { cap0: 0.012, cap1: 0.01 });
    S.loft(GL, palm, { seg: 32, k: 6 });
    S.plate(W, palm, { a: R(-1.0, 1.0), t: [0.1, 0.86], lift: 0.007, bevel: 0.005, cr: 0.014 });
    for (let i = 0; i < 4; i++) {
      const o = (1.5 - i) * 0.0225, len = [0.07, 0.078, 0.073, 0.058][i], c = 1 + i * 0.25;
      const fl = new Loft([{ at: at(0.105 + len, o, 0.02 * c), rx: 0.0102 }, { at: at(0.105 + len * 0.7, o, 0.008 * c), rx: 0.0112 }, { at: at(0.105 + len * 0.36, o, 0.002), rx: 0.0118 }, { at: at(0.098, o), rx: 0.012 }], { cap0: 0.01, cap1: 0.006 });
      S.loft(GL, fl, { seg: 14, rows: 14, k: 6 });
      S.plate(W, fl, { a: R(-0.9, 0.9), t: [0.58, 0.97], lift: 0.0035, bevel: 0.003, cr: 0.004, na: 8, nt: 8 });
    }
    S.loft(GL, new Loft([{ at: at(0.112, 0.058, 0.016), rx: 0.0112 }, { at: at(0.08, 0.056, 0.007), rx: 0.013 }, { at: at(0.036, 0.04, 0.003), rx: 0.015 }], { cap0: 0.011, cap1: 0.008 }), { seg: 14, rows: 12, k: 6 });
  };
  arm(1, [0.322, 0.93, 0.05], [0.336, 1.165, -0.04], [0.254, 1.43, -0.012]);
  arm(-1, [-0.3, 0.955, 0.105], [-0.342, 1.17, -0.05], [-0.254, 1.43, -0.012]);

  // ---- legs (mostly below the picture: there so the figure does not end at the belt) ----
  for (const m of [-1, 1]) {
    const L = new Loft([{ at: [m * 0.128, 0.4, 0.022], rx: 0.066, rf: 0.07 }, { at: [m * 0.122, 0.62, 0.014], rx: 0.082, rf: 0.088 }, { at: [m * 0.106, 0.8, 0.004], rx: 0.094, rf: 0.098 }, { at: [m * 0.1, 0.88, 0], rx: 0.09, rf: 0.092 }], { cap0: 0.02, cap1: 0.03 });
    S.loft(U, L, { seg: 40, k: 2.3 });
    S.plate(W, L, { a: mir(m, [-0.6, 2.2]), t: [0.16, 0.78], lift: 0.014, bevel: 0.01, cr: 0.03 });
    if (m > 0) {   // holster on the right thigh
      S.plate(D, L, { a: [-0.55, 0.45], t: [0.3, 0.76], lift: 0.046, bevel: 0.014, cr: 0.022, dirt: 0.3 });
      for (const t of [0.42, 0.66]) S.plate(WEB, L, { closed: true, t: [t, t + 0.06], lift: 0.0165, bevel: 0.003, dirt: 0.3, k: 6 });
    }
  }
  const g = S.build();
  K.build(g);
  g.name = 'marshal';
  g.traverse((o) => { o.userData.noAO = true; });
  return g;
}
