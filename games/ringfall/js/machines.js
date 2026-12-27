// The machines, modelled part by part with the kit in kit.js: frames, armour plates, joints, pistons, cables,
// sensors and stencilled unit markings. Each builder fills the group it is given and returns the parts the
// animation code needs. `body` is that machine's own paint material, so it can flash when hit.
// s = right, u = up, f = forward (the way the machine faces).
import * as THREE from '../vendor/three.module.min.js';
import { Kit, slot } from './kit.js';
import { hexTex } from './levelmesh.js';

const std = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const FRAME = std(0x24292d, 0.55, 0.7);      // dark structural metal
const STEEL = std(0x8e959b, 0.32, 1);        // bare steel: piston rods, pins, barrels
const RUBBER = std(0x0e0e0f, 0.92, 0);       // hoses, gaiters, soles
const GLASSY = std(0x06080a, 0.08, 0.6);     // sensor lenses
const COPPER = std(0x9a5c38, 0.4, 1);
const PAINT = std(0xa8861c, 0.62, 0.1);      // yellow safety paint
const RED = std(0x9e2a22, 0.6, 0.15);        // unit markings
const lit = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
const LEDS = new Map();
const led = (hex, k = 1.2) => { const key = hex + ':' + k; if (!LEDS.has(key)) LEDS.set(key, lit(hex, k)); return LEDS.get(key); };
let HAZ = null;
function hazard() {
  if (HAZ) return HAZ;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#b08a14'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#131415';
  for (let k = -2; k < 6; k++) { g.beginPath(); g.moveTo(k * 16, 64); g.lineTo(k * 16 + 8, 64); g.lineTo(k * 16 + 40, 0); g.lineTo(k * 16 + 32, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1);
  HAZ = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.1 });
  return HAZ;
}
// A hydraulic ram between two points: a sleeve on the first half, a bright rod on the second.
function ram(K, a, b, r = 0.014) {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  K.cable(FRAME, [a, m], r * 1.5); K.cable(STEEL, [m, b], r * 0.8);
}
// A sensor: a short dark barrel with a glass front and a pinpoint of light.
function lens(K, r, s, u, f, hex = 0xff4a2a, k = 1.2) {
  K.tube(FRAME, r, f - r * 1.2, f, s, u); K.put(GLASSY, new THREE.CircleGeometry(r * 0.82, 14), s, u, f + 0.001, [0, Math.PI, 0]);
  K.put(led(hex, k), new THREE.CircleGeometry(r * 0.3, 8), s, u, f + 0.002, [0, Math.PI, 0]);
}
const sub = (parent, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };
const own = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
const B = { shadow: true };

// A walking leg, hip at the group's origin. len is hip to sole; w is the armour width.
function leg(p, body, len, w, side) {
  const K = new Kit(), k = len / 0.9, s0 = 0;
  K.rod(FRAME, 0.062 * k, w * 1.15, s0, 0, 0); K.rod(STEEL, 0.03 * k, w * 1.22, s0, 0, 0);                                        // hip joint
  K.box(FRAME, w * 0.62, 0.36 * k, 0.1 * k, 0, -0.2 * k, -0.01, null, 0.01);                                                      // thigh strut
  K.slab(body, [[0.08 * k, -0.04 * k], [0.09 * k, -0.28 * k], [0.035 * k, -0.37 * k], [-0.055 * k, -0.35 * k], [-0.065 * k, -0.05 * k]], w, { bevel: 0.012 * k, round: true });
  K.box(FRAME, w * 1.02, 0.012, 0.11 * k, 0, -0.2 * k, 0.01, null, 0.003);                                                        // plate seam
  ram(K, [side * w * 0.2, -0.08 * k, -0.07 * k], [side * w * 0.2, -0.4 * k, -0.05 * k], 0.013 * k);
  K.rod(FRAME, 0.06 * k, w * 1.1, 0, -0.43 * k, 0.005); K.rod(STEEL, 0.026 * k, w * 1.18, 0, -0.43 * k, 0.005);                   // knee
  K.slab(body, [[0.1 * k, -0.4 * k], [0.105 * k, -0.47 * k], [0.06 * k, -0.5 * k], [0.05 * k, -0.4 * k]], w * 0.8, { bevel: 0.008 * k, round: true });   // knee guard
  K.box(FRAME, w * 0.5, 0.36 * k, 0.085 * k, 0, -0.63 * k, -0.01, null, 0.01);                                                    // shin strut
  K.slab(body, [[0.062 * k, -0.5 * k], [0.072 * k, -0.62 * k], [0.05 * k, -0.81 * k], [-0.02 * k, -0.81 * k], [-0.035 * k, -0.52 * k]], w * 0.9, { bevel: 0.01 * k, round: true });
  ram(K, [-side * w * 0.18, -0.5 * k, -0.06 * k], [-side * w * 0.18, -0.8 * k, -0.07 * k], 0.011 * k);
  K.rod(FRAME, 0.042 * k, w, 0, -0.835 * k, -0.01);                                                                               // ankle
  K.slab(FRAME, [[0.17 * k, -0.885 * k], [0.16 * k, -0.84 * k], [0.06 * k, -0.795 * k], [-0.07 * k, -0.81 * k], [-0.1 * k, -0.885 * k]], w, { bevel: 0.008 * k });
  K.box(body, w * 0.86, 0.035 * k, 0.09 * k, 0, -0.835 * k, 0.115 * k, [-0.4, 0, 0], 0.008);                                      // toe cap
  K.box(RUBBER, w * 1.04, 0.022 * k, 0.28 * k, 0, -0.889 * k, 0.035 * k, null, 0.006);
  K.build(p, B);
}

// The outline of a straight bar from a to b in a slab's plane, h0 wide at a and h1 wide at b.
function bar(a, b, h0, h1 = h0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
  return [[a[0] + nx * h0 / 2, a[1] + ny * h0 / 2], [b[0] + nx * h1 / 2, b[1] + ny * h1 / 2], [b[0] - nx * h1 / 2, b[1] - ny * h1 / 2], [a[0] - nx * h0 / 2, a[1] - ny * h0 / 2]];
}
// A reverse-jointed walker leg, hip at the group's origin: the thigh runs forward and down to a knee in front, the
// shin back and down to a raised ankle, and a long foot forward to the toes. len is hip to sole; w is the width.
function walkerLeg(p, body, len, w, side) {
  const K = new Kit(), k = len;
  const hip = [0, 0], knee = [0.3 * k, -0.3 * k], ankle = [-0.16 * k, -0.7 * k], toe = [0.1 * k, -0.93 * k];
  K.rod(FRAME, 0.085 * k, w * 1.2, 0, 0, 0); K.rod(STEEL, 0.04 * k, w * 1.3, 0, 0, 0);                             // hip
  K.slab(FRAME, bar(hip, knee, 0.13 * k, 0.1 * k), w * 0.7, { bevel: 0.012 * k });
  K.slab(body, bar([0.01 * k, 0.03 * k], [0.27 * k, -0.23 * k], 0.2 * k, 0.15 * k), w, { bevel: 0.02 * k, round: true });   // thigh armour
  K.rod(FRAME, 0.075 * k, w * 1.12, 0, knee[1], knee[0]); K.rod(STEEL, 0.032 * k, w * 1.22, 0, knee[1], knee[0]);   // knee
  K.slab(body, bar([0.36 * k, -0.24 * k], [0.37 * k, -0.4 * k], 0.07 * k, 0.05 * k), w * 0.8, { bevel: 0.01 * k, round: true });   // knee guard
  K.slab(FRAME, bar(knee, ankle, 0.1 * k, 0.075 * k), w * 0.6, { bevel: 0.012 * k });
  K.slab(body, bar([0.2 * k, -0.37 * k], [-0.08 * k, -0.62 * k], 0.14 * k, 0.1 * k), w * 0.9, { bevel: 0.016 * k, round: true });   // shin armour
  ram(K, [side * w * 0.22, -0.02 * k, -0.1 * k], [side * w * 0.22, -0.5 * k, 0.02 * k], 0.02 * k);
  ram(K, [-side * w * 0.22, -0.36 * k, 0.3 * k], [-side * w * 0.22, -0.74 * k, -0.02 * k], 0.016 * k);
  K.rod(FRAME, 0.06 * k, w * 1.05, 0, ankle[1], ankle[0]); K.rod(STEEL, 0.026 * k, w * 1.14, 0, ankle[1], ankle[0]);  // ankle
  K.slab(FRAME, bar(ankle, toe, 0.085 * k, 0.07 * k), w * 0.62, { bevel: 0.01 * k });
  K.slab(body, bar([-0.08 * k, -0.75 * k], [0.06 * k, -0.875 * k], 0.11 * k, 0.09 * k), w * 0.84, { bevel: 0.012 * k, round: true });
  K.box(FRAME, w * 1.15, 0.06 * k, 0.4 * k, 0, -0.955 * k, 0.12 * k, null, 0.012);                                 // foot plate
  for (const t of [-1, 1]) K.slab(STEEL, [[0.3 * k, -0.93 * k], [0.42 * k, -0.965 * k], [0.43 * k, -1.0 * k], [0.3 * k, -0.985 * k]], w * 0.3, { s: t * w * 0.36, bevel: 0.006 * k });   // toes
  K.slab(STEEL, [[-0.08 * k, -0.93 * k], [-0.17 * k, -0.975 * k], [-0.165 * k, -1.0 * k], [-0.08 * k, -0.985 * k]], w * 0.36, { bevel: 0.006 * k });   // heel spur
  K.box(RUBBER, w * 1.2, 0.02 * k, 0.42 * k, 0, -0.992 * k, 0.12 * k, null, 0.006);
  K.build(p, B);
}

export const BUILD = {
  // ---- Skitter: a six-legged maintenance crawler turned biter. A domed, plated shell, one large eye,
  //      and thick arched legs. ----
  skitter(g, body) {
    const K = new Kit(), U = 0.45;
    K.box(FRAME, 0.44, 0.1, 0.68, 0, 0.32, -0.04, null, 0.03);                                             // chassis under the shell
    K.ball(body, 0.34, 0, U, -0.06, [1.0, 0.72, 1.18]);                                                    // the shell
    for (const d of [-0.27, -0.11, 0.06, 0.21]) {                                                          // seams across it: dark ribs that follow its curve
      const q = Math.sqrt(1 - (d / 0.4) ** 2), a = 0.34 * q, b = 0.245 * q, pts = [];
      for (let k = 0; k <= 12; k++) { const t = Math.PI * k / 12; pts.push([Math.cos(t) * a * 1.04, U + Math.sin(t) * b * 1.06]); }
      for (let k = 12; k >= 0; k--) { const t = Math.PI * k / 12; pts.push([Math.cos(t) * a * 0.9, U + Math.sin(t) * b * 0.9]); }
      K.slab(FRAME, pts, 0.024, { plane: 'front', f: -0.06 + d, bevel: 0.004 });
    }
    K.slab(FRAME, [[-0.4, U + 0.1], [-0.2, U + 0.235], [0.1, U + 0.255], [0.3, U + 0.16], [0.28, U + 0.12], [0.1, U + 0.2], [-0.2, U + 0.18], [-0.38, U + 0.06]], 0.05, { bevel: 0.008 });   // spine
    // the eye: a deep socket with one large lamp (the lamp is its own mesh, so it can flare)
    K.tube(FRAME, 0.155, 0.16, 0.335, 0, U - 0.04); K.ring(STEEL, 0.15, 0.014, 0, U - 0.04, 0.335);
    K.put(GLASSY, new THREE.CircleGeometry(0.135, 24), 0, U - 0.04, 0.337, [0, Math.PI, 0]);
    for (const s of [-1, 1]) {
      lens(K, 0.022, s * 0.21, U + 0.03, 0.25, 0xff7a1e, 1.3);
      K.slab(STEEL, [[0.28, 0.3], [0.44, 0.27], [0.5, 0.215], [0.42, 0.225], [0.28, 0.255]], 0.022, { s: s * 0.1, bevel: 0.004, rot: [0, s * 0.2, 0] });   // mandibles
      K.rod(FRAME, 0.035, 0.06, s * 0.1, 0.3, 0.3, 'u');
    }
    K.rod(FRAME, 0.06, 0.36, 0, 0.37, -0.46, 's'); K.rod(COPPER, 0.062, 0.05, 0, 0.37, -0.46, 's');        // power cell at the tail
    K.text('M-11', 0.05, 0.0, U + 0.2455, -0.1, 'T');
    K.build(g, B);
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), own(0xff7a1e, 2.8)); eye.position.set(0, U - 0.04, -0.34); eye.rotation.y = Math.PI; g.add(eye);
    const iris = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.062, 24), FRAME); iris.position.set(0, U - 0.04, -0.3415); iris.rotation.y = Math.PI; g.add(iris);
    const legs = [];
    for (const [s, f] of [[-1, 0.24], [1, 0.24], [-1, -0.3], [1, -0.3], [-1, -0.03], [1, -0.03]]) {
      const p = sub(g, s * 0.24, 0.36, -f), L = new Kit(), a = f > 0.1 ? 0.2 : f < -0.1 ? -0.2 : 0;
      const knee = [s * 0.3, 0.3, a], mid = [s * 0.47, 0.0, a * 1.6], foot = [s * 0.5, -0.36, a * 1.9];
      L.ball(FRAME, 0.065, 0, 0, 0);
      L.cable(FRAME, [[0, 0, 0], knee], 0.04); L.cable(body, [[s * 0.05, 0.085, a * 0.15], [knee[0] - s * 0.03, knee[1] + 0.03, a * 0.9]], 0.04);   // upper leg under an armour sleeve
      L.ball(STEEL, 0.052, knee[0], knee[1], knee[2]); L.ball(body, 0.05, knee[0] + s * 0.02, knee[1] + 0.03, knee[2]);
      L.cable(FRAME, [knee, mid], 0.034); L.cable(body, [[knee[0] + s * 0.045, knee[1] - 0.05, a * 1.1], [mid[0] + s * 0.03, mid[1] + 0.04, mid[2]]], 0.032);
      L.cable(STEEL, [mid, foot], 0.022); L.ball(FRAME, 0.036, mid[0], mid[1], mid[2]);
      ram(L, [s * 0.05, -0.03, a * 0.2], [s * 0.3, 0.1, a * 1.1], 0.012);
      L.build(p, B); legs.push(p);
    }
    return { legs, eye };
  },

  // ---- Drone: a hovering gun pod ----
  drone(g, body) {
    const K = new Kit(), u = 0.4;
    K.ball(body, 0.3, 0, u, 0, [0.9, 0.72, 1.15]);
    K.slab(FRAME, [[-0.36, -0.04], [0.36, -0.04], [0.36, 0.04], [-0.36, 0.04]], 0.6, { u: u - 0.02, bevel: 0.012, plane: 'side' });      // keel
    K.box(FRAME, 0.56, 0.05, 0.3, 0, u + 0.01, -0.03, null, 0.012);                                                                      // wing spar
    for (const s of [-1, 1]) {
      K.tube(FRAME, 0.085, -0.2, 0.14, s * 0.4, u + 0.01); K.tube(STEEL, 0.07, 0.14, 0.17, s * 0.4, u + 0.01, { r2: 0.05 });            // thruster nacelle
      K.tube(GLASSY, 0.068, -0.215, -0.2, s * 0.4, u + 0.01); K.tube(led(0x55b8ff, 0.9), 0.045, -0.218, -0.214, s * 0.4, u + 0.01, { seg: 10 });
      for (let k = 0; k < 3; k++) K.ring(body, 0.088, 0.006, s * 0.4, u + 0.01, -0.12 + k * 0.1);
      K.cable(RUBBER, [[s * 0.18, u + 0.1, -0.1], [s * 0.28, u + 0.12, -0.1], [s * 0.36, u + 0.09, -0.08]], 0.012);
    }
    lens(K, 0.07, 0, u + 0.02, 0.35, 0xff3fb0, 1.4);                                                                                     // main eye
    for (const s of [-1, 1]) lens(K, 0.022, s * 0.11, u + 0.1, 0.3, 0xff3fb0, 0.8);
    K.box(FRAME, 0.1, 0.09, 0.22, 0, u - 0.2, 0.1, null, 0.012); K.tube(STEEL, 0.022, 0.2, 0.42, 0, u - 0.2); K.tube(FRAME, 0.03, 0.36, 0.43, 0, u - 0.2);   // slung gun
    K.box(FRAME, 0.05, 0.08, 0.1, 0.07, u - 0.2, 0.08, null, 0.01);
    K.rod(STEEL, 0.006, 0.22, -0.1, u + 0.3, -0.12, 'u'); K.rod(FRAME, 0.03, 0.03, 0, u + 0.215, -0.05, 'u');                           // aerial, top cap
    K.text('D-7', 0.04, 0.0, u + 0.209, 0.1, 'T');
    K.build(g, B);
    const ring = new THREE.Group(); ring.position.y = u; g.add(ring);
    const R = new Kit(); R.ring(STEEL, 0.5, 0.014, 0, 0, 0, 'f'); for (let k = 0; k < 3; k++) { const a = k * 2.094; R.box(FRAME, 0.07, 0.05, 0.05, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0, [0, 0, a], 0.01); }
    R.build(ring, B); ring.rotation.x = Math.PI / 2;      // laid flat; the animation spins it about its own axis
    return { ring };
  },

  // ---- Trooper: security android ----
  trooper(g, body) {
    const legs = [];
    for (const s of [-1, 1]) { const p = sub(g, s * 0.15, 0.9, 0); leg(p, body, 0.9, 0.1, s); legs.push(p); }
    const K = new Kit();
    // hips and spine
    K.slab(FRAME, [[-0.2, 0.86], [0.2, 0.86], [0.17, 1.0], [-0.17, 1.0]], 0.2, { plane: 'front', bevel: 0.015 });
    K.box(body, 0.15, 0.13, 0.07, 0, 0.9, 0.095, null, 0.015);
    for (let k = 0; k < 3; k++) K.rod(FRAME, k === 1 ? 0.07 : 0.085, 0.045, 0, 1.03 + k * 0.05, 0, 'u');
    for (const s of [-1, 1]) ram(K, [s * 0.12, 1.0, 0.03], [s * 0.15, 1.17, 0.03], 0.012);
    // chest: a dark core with painted armour over it
    K.slab(FRAME, [[-0.17, 1.14], [0.17, 1.14], [0.29, 1.3], [0.29, 1.5], [0.2, 1.58], [-0.2, 1.58], [-0.29, 1.5], [-0.29, 1.3]], 0.28, { plane: 'front', bevel: 0.02, round: true });
    K.slab(body, [[-0.11, 1.2], [0.11, 1.2], [0.23, 1.32], [0.23, 1.47], [0.14, 1.545], [-0.14, 1.545], [-0.23, 1.47], [-0.23, 1.32]], 0.07, { plane: 'front', f: 0.14, bevel: 0.012, round: true,
      holes: [slot(-0.07, 1.25, 0.07, 1.3, 0.012)] });
    for (let k = 0; k < 3; k++) K.box(FRAME, 0.13, 0.008, 0.02, 0, 1.262 + k * 0.013, 0.165, [0.5, 0, 0], 0.002);                 // intake louvres in the cut-out
    K.box(led(0xff4a2a, 2.2), 0.09, 0.012, 0.004, 0.09, 1.44, 0.176, null, 0.001);
    for (const s of [-1, 1]) K.box(led(0xff4a2a, 2.0), 0.012, 0.03, 0.004, s * 0.2, 1.5, 0.165, null, 0.001);                    // running lights
    K.text('SEC-04', 0.03, -0.09, 1.44, 0.1765, 'F'); K.box(RED, 0.014, 0.12, 0.004, 0.2, 1.4, 0.172, null, 0.001); K.box(RED, 0.014, 0.12, 0.004, 0.175, 1.4, 0.174, null, 0.001);
    K.slab(body, [[-0.24, 1.28], [0.24, 1.28], [0.26, 1.5], [-0.26, 1.5]], 0.05, { plane: 'front', f: -0.135, bevel: 0.01 });     // back plate
    K.rod(FRAME, 0.115, 0.05, 0, 1.6, 0, 'u'); K.rod(STEEL, 0.05, 0.1, 0, 1.63, 0, 'u');                                           // collar and neck
    // power pack with cooling fins and two cells
    K.box(FRAME, 0.36, 0.4, 0.13, 0, 1.36, -0.22, null, 0.02);
    for (let k = 0; k < 7; k++) K.box(STEEL, 0.2, 0.01, 0.035, 0, 1.24 + k * 0.035, -0.295, null, 0.002);
    for (const s of [-1, 1]) { K.rod(body, 0.042, 0.3, s * 0.145, 1.36, -0.29, 'u'); K.rod(FRAME, 0.045, 0.03, s * 0.145, 1.52, -0.29, 'u'); K.put(led(0xff6a2a, 0.9), new THREE.CircleGeometry(0.012, 8), s * 0.145, 1.2, -0.333, null); }
    for (const s of [-1, 1]) K.cable(RUBBER, [[s * 0.1, 1.54, -0.22], [s * 0.1, 1.66, -0.16], [s * 0.07, 1.7, -0.1]], 0.014);
    // head: a boxy sensor pack with one large eye, two small ones and a range-finder on its cheek
    K.box(FRAME, 0.21, 0.17, 0.2, 0, 1.755, 0, null, 0.02);
    K.box(body, 0.228, 0.045, 0.218, 0, 1.85, -0.004, null, 0.012);
    for (const s of [-1, 1]) K.box(body, 0.028, 0.115, 0.17, s * 0.116, 1.755, -0.012, null, 0.008);
    lens(K, 0.042, -0.044, 1.78, 0.12, 0xff3b2a, 2.6); K.put(led(0xff3b2a, 1.6), new THREE.RingGeometry(0.026, 0.032, 16), -0.044, 1.78, 0.1215, [0, Math.PI, 0]);
    lens(K, 0.019, 0.056, 1.8, 0.113, 0xff3b2a, 2.2); lens(K, 0.019, 0.056, 1.75, 0.113, 0xff3b2a, 2.2);
    K.box(FRAME, 0.06, 0.05, 0.12, 0.155, 1.79, 0.0, null, 0.01); K.tube(GLASSY, 0.017, 0.045, 0.064, 0.155, 1.79);
    K.rod(STEEL, 0.005, 0.22, -0.08, 1.975, -0.07, 'u'); K.rod(STEEL, 0.004, 0.12, -0.05, 1.925, -0.08, 'u');
    K.box(RED, 0.23, 0.014, 0.1, 0, 1.853, 0.03, null, 0.003);                                                                      // marking stripe over the brow
    // shoulders
    for (const s of [-1, 1]) {
      K.ball(FRAME, 0.085, s * 0.36, 1.47, 0);
      K.slab(body, [[-0.115, 0.0], [0.115, 0.0], [0.09, 0.07], [-0.09, 0.07]], 0.17, { plane: 'side', s: s * 0.4, u: 1.5, bevel: 0.02, round: true, rot: [0, 0, -s * 0.45] });   // pauldron
      K.box(RED, 0.172, 0.014, 0.05, s * 0.4, 1.535, 0.0, [0, 0, -s * 0.45], 0.003);
    }
    // arms: thin struts with armour sleeves, both hands on the rifle
    const arm = (sh, el, hand) => {
      K.cable(FRAME, [sh, el], 0.036); K.cable(body, [[sh[0], sh[1] - 0.06, sh[2]], [el[0], el[1] + 0.05, el[2]]], 0.05);
      K.ball(STEEL, 0.042, el[0], el[1], el[2]);
      K.cable(FRAME, [el, hand], 0.03); K.cable(body, [[(el[0] * 2 + hand[0]) / 3, (el[1] * 2 + hand[1]) / 3, (el[2] * 2 + hand[2]) / 3], [(el[0] + hand[0] * 3) / 4, (el[1] + hand[1] * 3) / 4, (el[2] + hand[2] * 3) / 4]], 0.042);
      K.ball(FRAME, 0.045, hand[0], hand[1], hand[2]);
    };
    arm([0.38, 1.44, 0], [0.4, 1.19, -0.07], [0.17, 1.15, 0.13]);            // right hand on the grip
    arm([-0.38, 1.44, 0], [-0.33, 1.23, 0.2], [0.04, 1.17, 0.44]);           // left hand under the fore-end
    // the rifle, held across the body at the hip
    const rs = 0.11, ru = 1.21;
    K.box(FRAME, 0.058, 0.11, 0.34, rs, ru, 0.24, null, 0.012);                                                                     // receiver
    K.box(FRAME, 0.05, 0.085, 0.2, rs, ru - 0.012, -0.02, null, 0.012); K.box(RUBBER, 0.054, 0.1, 0.03, rs, ru - 0.012, -0.13, null, 0.006);   // stock and butt pad
    K.box(body, 0.064, 0.075, 0.26, rs, ru + 0.008, 0.53, null, 0.012);                                                             // fore-end
    for (let k = 0; k < 4; k++) K.box(GLASSY, 0.068, 0.014, 0.03, rs, ru + 0.008, 0.44 + k * 0.055, null, 0.003);                   // cooling slots
    K.tube(STEEL, 0.015, 0.64, 0.86, rs, ru + 0.012); K.tube(FRAME, 0.024, 0.8, 0.88, rs, ru + 0.012);                              // barrel and muzzle brake
    K.box(FRAME, 0.034, 0.16, 0.07, rs, ru - 0.12, 0.3, [0.22, 0, 0], 0.008);                                                       // magazine
    K.box(FRAME, 0.04, 0.085, 0.045, rs, ru - 0.09, 0.13, [-0.3, 0, 0], 0.008);                                                     // grip
    K.box(FRAME, 0.036, 0.016, 0.3, rs, ru + 0.063, 0.26, null, 0.003);                                                             // top rail
    K.box(FRAME, 0.04, 0.05, 0.11, rs, ru + 0.098, 0.24, null, 0.008); K.tube(GLASSY, 0.016, 0.29, 0.3, rs, ru + 0.1);              // optic
    K.box(led(0xff3b2a, 1.2), 0.004, 0.012, 0.04, rs + 0.031, ru + 0.02, 0.3, null, 0.001);
    K.cable(RUBBER, [[0.16, 1.3, -0.25], [0.26, 1.24, -0.16], [0.2, 1.2, -0.06], [rs, ru - 0.02, -0.04]], 0.012);                   // feed line from the pack
    K.build(g, B);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 0.01), own(0xff5a2a, 2.5)); visor.position.set(0, 1.697, -0.104); g.add(visor);   // light bar under the eyes: it flares before a burst
    return { legs, visor };
  },

  // ---- Hauler: foundry loader, the first boss ----
  hauler(g, body) {
    const legs = [], arms = [];
    for (const s of [-1, 1]) { const p = sub(g, s * 0.6, 1.5, 0); leg(p, body, 1.5, 0.62, s); legs.push(p); }
    const K = new Kit(), H = hazard();
    K.box(FRAME, 1.5, 0.5, 1.2, 0, 1.4, 0, null, 0.06);                                                           // pelvis
    K.rod(FRAME, 0.5, 0.2, 0, 1.72, 0, 'u', { seg: 24 }); K.rod(STEEL, 0.42, 0.06, 0, 1.84, 0, 'u', { seg: 24 }); // slew ring
    K.box(body, 2.2, 1.3, 1.5, 0, 2.5, 0, null, 0.1);                                                             // hull
    K.box(H, 2.22, 0.16, 1.52, 0, 3.02, 0, null, 0.01);
    K.box(FRAME, 1.9, 1.0, 0.5, 0, 2.5, -0.9, null, 0.06);                                                        // engine pack
    for (let k = 0; k < 9; k++) K.box(STEEL, 1.5, 0.03, 0.1, 0, 2.1 + k * 0.09, -1.17, null, 0.006);
    for (const s of [-1, 1]) { K.rod(FRAME, 0.11, 0.9, s * 0.7, 3.3, -0.95, 'u'); K.rod(GLASSY, 0.09, 0.02, s * 0.7, 3.76, -0.95, 'u'); K.ring(STEEL, 0.115, 0.012, s * 0.7, 3.6, -0.95, 'u'); }   // exhaust stacks
    // furnace mouth with bars
    K.box(FRAME, 1.5, 0.66, 0.1, 0, 2.3, 0.76, null, 0.02);
    for (let k = -1; k <= 1; k++) K.box(led(0xff7a1e, 2.2), 0.36, 0.5, 0.02, k * 0.47, 2.3, 0.8, null, 0.004);
    for (let k = 0; k < 9; k++) K.box(FRAME, 0.035, 0.6, 0.05, -0.68 + k * 0.17, 2.3, 0.83, null, 0.008);
    K.text('!HAULER 03   KEEP CLEAR', 0.1, 0, 2.8, 0.762, 'F');
    for (const s of [-1, 1]) { K.box(FRAME, 0.06, 0.9, 0.06, s * 0.95, 2.5, 0.78, null, 0.01); for (let k = 0; k < 4; k++) K.box(STEEL, 0.2, 0.03, 0.03, s * 0.95, 2.2 + k * 0.2, 0.8, null, 0.006); }   // ladders
    // sensor head on the deck
    K.box(FRAME, 0.9, 0.2, 0.9, 0, 3.2, 0, null, 0.03);
    for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) K.rod(STEEL, 0.03, 0.7, x, 3.55, z, 'u');
    K.box(FRAME, 0.95, 0.07, 0.95, 0, 3.92, 0, null, 0.02);
    for (const s of [-1, 1]) lens(K, 0.06, s * 0.25, 3.2, 0.47, 0xff4a2a, 1.4);
    K.rod(STEEL, 0.008, 0.6, 0.35, 4.2, -0.35, 'u');
    // shoulders
    for (const s of [-1, 1]) {
      K.box(body, 0.8, 0.7, 1.0, s * 1.45, 2.85, 0, null, 0.08); K.box(H, 0.82, 0.1, 1.02, s * 1.45, 2.56, 0, null, 0.01);
      K.rod(FRAME, 0.3, 0.9, s * 1.5, 2.7, 0); K.rod(STEEL, 0.14, 0.96, s * 1.5, 2.7, 0);
      K.cable(RUBBER, [[s * 0.8, 3.1, -0.6], [s * 1.1, 3.3, -0.5], [s * 1.4, 3.22, -0.3]], 0.04);
    }
    K.build(g, B);
    for (const s of [-1, 1]) {
      const p = sub(g, s * 1.5, 2.7, 0), A = new Kit();
      A.box(FRAME, 0.5, 1.3, 0.55, 0, -0.75, 0, null, 0.05);
      ram(A, [s * 0.2, -0.15, -0.34], [s * 0.2, -1.35, -0.3], 0.06); ram(A, [-s * 0.2, -0.15, 0.34], [-s * 0.2, -1.35, 0.3], 0.06);
      A.box(body, 0.72, 0.75, 0.8, 0, -1.6, 0, null, 0.07); A.box(H, 0.74, 0.12, 0.82, 0, -1.3, 0, null, 0.01);
      for (const t of [-1, 1]) A.slab(STEEL, [[-0.2, -1.95], [0.3, -1.95], [0.42, -2.25], [0.3, -2.3], [0.1, -2.1], [-0.2, -2.1]], 0.12, { s: t * 0.22, bevel: 0.02 });   // claw tines
      A.build(p, B); arms.push(p);
      const pod = sub(g, s * 1.3, 3.45, -0.1), P = new Kit();                                                     // rocket pods
      P.box(FRAME, 0.5, 0.5, 0.9, 0, 0, 0, null, 0.04);
      for (const [x, y] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) { P.tube(GLASSY, 0.09, 0.4, 0.46, x, y); P.tube(led(0xff4a2a, 0.9), 0.03, 0.455, 0.462, x, y, { seg: 8 }); }
      P.build(pod, B);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 14), own(0xffc24a, 2.6)); core.position.set(0, 3.52, 0); g.add(core);
    return { legs, arms, core };
  },

  // ---- Coolant regulator: an objective, not a fighter ----
  node(g, body) {
    const K = new Kit();
    K.rod(FRAME, 0.56, 0.08, 0, 0.04, 0, 'u', { seg: 24 });
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; K.rod(STEEL, 0.025, 0.03, Math.cos(a) * 0.48, 0.09, Math.sin(a) * 0.48, 'u', { seg: 6 }); }
    K.rod(body, 0.46, 1.0, 0, 0.58, 0, 'u', { r2: 0.34, seg: 24 });
    for (const u of [0.3, 0.62, 0.94]) K.ring(FRAME, 0.495 - u * 0.118, 0.022, 0, u, 0, 'u');
    for (const s of [-1, 1]) {                                                                         // coolant pipes with flanges and a valve wheel
      K.cable(STEEL, [[s * 0.42, 0.12, 0.1], [s * 0.5, 0.5, 0.1], [s * 0.42, 0.95, 0.06], [s * 0.3, 1.12, 0]], 0.04);
      K.rod(FRAME, 0.06, 0.03, s * 0.5, 0.5, -0.1, 'u'); K.ring(PAINT, 0.07, 0.01, s * 0.56, 0.62, -0.1, 's'); K.rod(STEEL, 0.008, 0.08, s * 0.53, 0.62, -0.1);
    }
    K.box(FRAME, 0.2, 0.26, 0.05, 0, 0.62, 0.42, null, 0.01); K.put(led(0x8f7bff, 0.9), new THREE.PlaneGeometry(0.14, 0.07), 0, 0.68, 0.4465, [0, Math.PI, 0]);
    K.text('!COOLANT REG', 0.03, 0, 0.55, 0.4465, 'F');
    K.rod(FRAME, 0.36, 0.06, 0, 1.11, 0, 'u', { seg: 24 });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.78; K.cable(STEEL, [[Math.cos(a) * 0.32, 1.12, Math.sin(a) * 0.32], [Math.cos(a) * 0.5, 1.55, Math.sin(a) * 0.5], [Math.cos(a) * 0.3, 2.0, Math.sin(a) * 0.3]], 0.02); }
    K.rod(FRAME, 0.32, 0.05, 0, 2.02, 0, 'u', { seg: 24 }); K.rod(STEEL, 0.02, 0.3, 0, 2.18, 0, 'u');
    K.build(g, B);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 14), own(0x8f7bff, 1.5)); orb.position.y = 1.55; g.add(orb);
    const ring = new THREE.Group(); ring.position.y = 1.55; g.add(ring);
    const R = new Kit(); R.ring(FRAME, 0.6, 0.03, 0, 0, 0, 'f'); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; R.box(COPPER, 0.1, 0.1, 0.08, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0, [0, 0, a], 0.015); }
    R.build(ring, B);
    return { orb, ring };
  },

  // ---- Fuel drum ----
  barrel(g, body) {
    const K = new Kit();
    K.rod(body, 0.42, 1.06, 0, 0.55, 0, 'u', { seg: 24 });
    for (const u of [0.04, 0.38, 0.72, 1.06]) K.ring(body, 0.42, 0.022, 0, u, 0, 'u');
    K.rod(hazard(), 0.424, 0.16, 0, 0.55, 0, 'u', { seg: 24 });
    K.rod(FRAME, 0.4, 0.02, 0, 1.085, 0, 'u', { seg: 24 }); K.rod(STEEL, 0.05, 0.04, 0.2, 1.1, 0.1, 'u'); K.rod(STEEL, 0.025, 0.03, -0.22, 1.1, -0.12, 'u');
    K.text('#FLAMMABLE', 0.045, 0, 0.84, 0.424, 'F'); K.text('H2 SLUSH  200 L', 0.026, 0, 0.3, 0.424, 'F');
    K.put(led(0xff8a2a, 1.6), new THREE.CircleGeometry(0.03, 10), 0, 1.097, 0, [-Math.PI / 2, 0, 0]);
    K.build(g, B);
    return {};
  },

  // ---- Turret: a fixed twin gun on a bolted pedestal ----
  turret(g, body) {
    const K = new Kit();
    K.rod(FRAME, 0.7, 0.06, 0, 0.03, 0, 'u', { seg: 8 });
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.39; K.rod(STEEL, 0.035, 0.04, Math.cos(a) * 0.6, 0.07, Math.sin(a) * 0.6, 'u', { seg: 6 }); }
    K.rod(FRAME, 0.5, 0.4, 0, 0.26, 0, 'u', { r2: 0.36, seg: 20 }); K.rod(hazard(), 0.488, 0.09, 0, 0.16, 0, 'u', { r2: 0.456, seg: 20 });
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; K.slab(FRAME, [[0.3, 0.06], [0.62, 0.06], [0.4, 0.4], [0.3, 0.4]], 0.06, { bevel: 0.01, rot: [0, a, 0] }); }      // gussets
    K.rod(STEEL, 0.34, 0.05, 0, 0.485, 0, 'u', { seg: 24 }); K.rod(FRAME, 0.22, 0.3, 0, 0.65, 0, 'u', { seg: 16 });
    K.box(FRAME, 0.16, 0.16, 0.1, 0, 0.3, -0.42, null, 0.02); K.cable(RUBBER, [[0, 0.3, -0.46], [0.1, 0.12, -0.6], [0.3, 0.04, -0.75]], 0.03);                             // junction box and feed
    K.text('!AUTO SENTRY', 0.04, 0, 0.36, 0.415, 'F');
    K.build(g, B);
    const head = sub(g, 0, 1.12, 0), T = new Kit();
    for (const s of [-1, 1]) T.slab(FRAME, [[-0.2, -0.36], [0.16, -0.36], [0.2, 0.1], [-0.16, 0.14], [-0.24, 0.0]], 0.06, { s: s * 0.42, bevel: 0.012 });                  // yoke arms
    T.box(FRAME, 0.9, 0.1, 0.34, 0, -0.34, -0.02, null, 0.02);
    T.rod(STEEL, 0.07, 0.94, 0, 0, 0);                                                                                                                                      // trunnion
    T.box(body, 0.62, 0.42, 0.72, 0, 0.02, 0.0, null, 0.04);                                                                                                               // gun housing
    T.slab(body, [[-0.36, 0.0], [0.36, 0.0], [0.3, 0.3], [-0.3, 0.3]], 0.05, { plane: 'front', u: -0.1, f: 0.4, bevel: 0.012, holes: [slot(-0.06, 0.1, 0.06, 0.2, 0.02)] });   // gun shield with a sensor port
    T.box(FRAME, 0.66, 0.1, 0.5, 0, 0.27, -0.05, null, 0.02);
    for (let k = 0; k < 6; k++) T.box(STEEL, 0.5, 0.012, 0.04, 0, 0.33, -0.25 + k * 0.08, null, 0.003);
    for (const s of [-1, 1]) {
      T.tube(STEEL, 0.045, 0.3, 1.02, s * 0.2, -0.06); T.tube(FRAME, 0.075, 0.36, 0.72, s * 0.2, -0.06);
      for (let k = 0; k < 5; k++) for (const t of [-1, 1]) T.box(GLASSY, 0.012, 0.03, 0.04, s * 0.2 + t * 0.072, -0.06, 0.42 + k * 0.06, null, 0.003);
      T.tube(FRAME, 0.064, 0.96, 1.06, s * 0.2, -0.06); T.tube(GLASSY, 0.04, 1.05, 1.064, s * 0.2, -0.06);
      T.box(FRAME, 0.18, 0.3, 0.34, s * 0.42, 0.02, -0.14, null, 0.02); T.box(PAINT, 0.004, 0.1, 0.2, s * 0.512, 0.06, -0.14, null, 0.001);                                 // ammunition boxes
      T.cable(STEEL, [[s * 0.4, 0.18, -0.1], [s * 0.34, 0.26, 0.05], [s * 0.24, 0.2, 0.18]], 0.035);
    }
    lens(T, 0.07, 0, 0.05, 0.43, 0xffe08a, 0.6);
    T.rod(STEEL, 0.006, 0.3, -0.26, 0.47, -0.25, 'u');
    T.text('T-2', 0.07, 0.12, 0.321, -0.2, 'T');
    T.build(head, B);
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.035, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); eye.position.set(0, 0.05, -0.433); eye.rotation.y = Math.PI; head.add(eye);
    return { head, eye };
  },

  // ---- Warden: heavy riot unit behind a projected shield ----
  warden(g, body) {
    // A two-legged walker: reverse-jointed legs under a wedge-nosed hull, a gun pod on each side, a rocket pod on
    // its back, a sensor head on top (the weak point) and the shield emitter under its nose.
    const legs = [];
    for (const s of [-1, 1]) { const p = sub(g, s * 0.36, 1.12, 0); walkerLeg(p, body, 1.12, 0.22, s); legs.push(p); }
    const K = new Kit();
    K.box(FRAME, 0.62, 0.2, 0.34, 0, 1.12, 0, null, 0.04);                                                          // yoke between the hips
    K.rod(FRAME, 0.24, 0.1, 0, 1.26, 0, 'u', { seg: 20 }); K.rod(STEEL, 0.2, 0.04, 0, 1.32, 0, 'u', { seg: 20 });   // slew ring
    // hull: a dark core with a painted shell that is wider and a little smaller in outline
    K.slab(FRAME, [[-0.54, 1.36], [0.4, 1.36], [0.62, 1.52], [0.58, 1.76], [0.3, 1.95], [-0.44, 1.95], [-0.58, 1.8]], 0.66, { bevel: 0.04, round: true });
    K.slab(body, [[-0.42, 1.42], [0.36, 1.42], [0.54, 1.56], [0.5, 1.72], [0.26, 1.89], [-0.36, 1.89], [-0.48, 1.76]], 0.76, { bevel: 0.03, round: true });
    K.box(H2(), 0.775, 0.05, 0.5, 0, 1.455, -0.05, null, 0.004);
    for (const s of [-1, 1]) {
      K.text('WARDEN 2', 0.07, s * 0.382, 1.72, -0.08, s > 0 ? 'R' : 'L');
      K.box(FRAME, 0.02, 0.2, 0.3, s * 0.385, 1.6, -0.1, null, 0.006); for (let k = 0; k < 5; k++) K.box(STEEL, 0.03, 0.016, 0.26, s * 0.39, 1.53 + k * 0.035, -0.1, null, 0.003);   // side vents
      lens(K, 0.045, s * 0.15, 1.62, 0.63, 0x55b8ff, 1.2);
    }
    K.box(GLASSY, 0.42, 0.07, 0.02, 0, 1.76, 0.565, [0.6, 0, 0], 0.004);                                            // sensor strip across the nose
    // sensor head on a short neck
    K.rod(FRAME, 0.12, 0.1, 0, 1.99, 0.1, 'u'); K.rod(STEEL, 0.07, 0.05, 0, 2.03, 0.1, 'u');
    K.box(FRAME, 0.28, 0.15, 0.3, 0, 2.13, 0.1, null, 0.025); K.box(body, 0.3, 0.05, 0.32, 0, 2.215, 0.095, null, 0.014);
    for (const s of [-1, 1]) { K.box(body, 0.03, 0.11, 0.24, s * 0.152, 2.13, 0.08, null, 0.008); lens(K, 0.026, s * 0.08, 2.16, 0.262, 0x55b8ff, 1.0); }
    K.rod(STEEL, 0.006, 0.3, -0.1, 2.38, -0.02, 'u');
    // gun pods on stub pylons
    for (const s of [-1, 1]) {
      K.box(FRAME, 0.26, 0.14, 0.26, s * 0.48, 1.62, 0.08, null, 0.03); K.rod(FRAME, 0.1, 0.1, s * 0.6, 1.62, 0.08); K.rod(STEEL, 0.045, 0.12, s * 0.6, 1.62, 0.08);
      K.box(FRAME, 0.19, 0.26, 0.62, s * 0.72, 1.58, 0.2, null, 0.03); K.box(body, 0.21, 0.1, 0.46, s * 0.72, 1.72, 0.16, null, 0.02);
      for (const du of [0.05, -0.06]) { K.tube(STEEL, 0.034, 0.5, 0.98, s * 0.72, 1.58 + du); K.tube(FRAME, 0.05, 0.5, 0.7, s * 0.72, 1.58 + du); K.tube(FRAME, 0.044, 0.92, 1.0, s * 0.72, 1.58 + du); }
      K.rod(FRAME, 0.11, 0.14, s * 0.72, 1.42, 0.12); K.rod(STEEL, 0.03, 0.16, s * 0.72, 1.42, 0.12);               // ammunition drum
      K.cable(RUBBER, [[s * 0.4, 1.8, -0.3], [s * 0.58, 1.86, -0.16], [s * 0.7, 1.78, -0.02]], 0.026);
    }
    // rocket pod on a post behind the head
    K.rod(FRAME, 0.05, 0.3, -0.2, 2.06, -0.28, 'u');
    K.box(FRAME, 0.4, 0.28, 0.42, -0.2, 2.3, -0.26, [0.12, 0, 0], 0.03); K.box(body, 0.42, 0.06, 0.36, -0.2, 2.455, -0.29, [0.12, 0, 0], 0.012);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { K.tube(GLASSY, 0.045, -0.07, -0.046, -0.32 + a * 0.12, 2.27 + b * 0.115); K.tube(led(0xff4a2a, 0.9), 0.016, -0.046, -0.044, -0.32 + a * 0.12, 2.27 + b * 0.115, { seg: 8 }); }
    // shield generator on the back: coil stack and fins
    K.box(FRAME, 0.56, 0.46, 0.2, 0, 1.66, -0.64, null, 0.03);
    K.rod(FRAME, 0.17, 0.1, 0, 1.66, -0.76, 's', { rot: [0, Math.PI / 2, 0], seg: 20 }); K.put(GLASSY, new THREE.CircleGeometry(0.13, 18), 0, 1.66, -0.8115, null); K.put(led(0x55b8ff, 0.9), new THREE.RingGeometry(0.07, 0.085, 18), 0, 1.66, -0.812, null);
    for (let k = 0; k < 4; k++) K.ring(COPPER, 0.19, 0.016, 0, 1.66, -0.725 - k * 0.022);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) K.box(STEEL, 0.012, 0.4, 0.1, s * (0.2 + k * 0.022), 1.66, -0.73, null, 0.003);
    // shield emitter under the nose: three prongs round a lens
    K.rod(FRAME, 0.11, 0.1, 0, 1.4, 0.5, 's', { rot: [0, Math.PI / 2, 0] });
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; K.box(STEEL, 0.03, 0.03, 0.2, Math.cos(a) * 0.1, 1.4 + Math.sin(a) * 0.1, 0.62, null, 0.006); }
    K.put(led(0x55b8ff, 1.8), new THREE.CircleGeometry(0.06, 14), 0, 1.4, 0.552, [0, Math.PI, 0]);
    K.build(g, B);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.012), new THREE.MeshBasicMaterial({ color: 0xffffff })); visor.position.set(0, 2.1, -0.257); g.add(visor);
    // the shield: a curved honeycomb of light held in front
    const hx = hexTex().clone(); hx.needsUpdate = true; hx.repeat.set(3, 2.4);
    const sm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4ab8ff).multiplyScalar(1.3), map: hx, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 2.2, 18, 1, true, Math.PI - 1.15, 2.3), sm);
    shield.position.set(0, 1.3, 0); g.add(shield);
    const grid = new THREE.Mesh(new THREE.CylinderGeometry(1.23, 1.23, 2.2, 18, 1, true, Math.PI - 1.15, 2.3), new THREE.MeshBasicMaterial({ color: 0x2a7fd0, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    grid.position.copy(shield.position); g.add(grid);
    shield.userData.noAO = grid.userData.noAO = true;
    return { legs, visor, shield, grid };
  },

  // ANVIL, the foundry mind. A plinth carrying three cortex stacks, a trunk and yoke, and a head whose six shutters
  // open like a flower on the core. Two hoops turn round the head; a cutting beam comes out of the plinth.
  // The plinth, stacks and beams stay put (the base is counter-turned in enemies.js) while trunk and head follow the player.
  mind(g, body) {
    const base = sub(g, 0, 0, 0), K = new Kit(), H = hazard();
    const turn = (kit, mat, pts, seg = 40) => kit.put(mat, new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), 0, 0, 0);
    turn(K, FRAME, [[0, 0.02], [2.34, 0.02], [2.34, 0.2], [2.12, 0.3]]);
    turn(K, body, [[2.12, 0.3], [2.12, 0.74], [1.8, 0.88], [1.15, 0.96], [0, 0.96]]);
    for (let k = 0; k < 12; k++) {                                                             // gussets and access plates on the plinth top
      const a = k * Math.PI / 6 + 0.26, c = Math.sin(a), d = Math.cos(a);
      K.box(FRAME, 0.09, 0.2, 0.86, c * 1.52, 0.98, -d * 1.52, [0, a, 0], 0.015);
      if (k % 2) K.box(STEEL, 0.34, 0.03, 0.3, c * 1.9, 0.86, -d * 1.9, [0, a, 0.0], 0.008);
    }
    K.rod(STEEL, 2.36, 0.07, 0, 0.1, 0, 'u', { seg: 40 });
    K.rod(GLASSY, 2.135, 0.14, 0, 0.4, 0, 'u', { seg: 40 });                                   // the beam slot
    K.rod(H, 2.13, 0.1, 0, 0.64, 0, 'u', { seg: 40 });
    for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; K.rod(STEEL, 0.045, 0.2, Math.sin(a) * 2.15, 0.4, Math.cos(a) * 2.15, 'u', { seg: 6 }); }
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8 + 0.2; K.rod(STEEL, 0.04, 0.05, Math.sin(a) * 2.22, 0.215, Math.cos(a) * 2.22, 'u', { seg: 6 }); }
    for (let k = 0; k < 6; k++) {                                                              // feeds running out across the floor
      const a = k * Math.PI / 3 + 0.52, c = Math.sin(a), d = Math.cos(a);
      K.cable(RUBBER, [[c * 2.0, 0.5, d * 2.0], [c * 2.5, 0.16, d * 2.5], [c * 3.2, 0.07, d * 3.2], [c * 4.3, 0.06, d * 4.3 + 0.3]], 0.07);
      K.box(FRAME, 0.3, 0.16, 0.3, c * 4.35, 0.08, d * 4.35 + 0.3, null, 0.02);
    }
    K.text('!ANVIL   FOUNDRY CONTROL', 0.13, 0, 0.11, -2.345, 'B'); K.text('!ANVIL   FOUNDRY CONTROL', 0.13, 0, 0.11, 2.345, 'F');
    K.build(base, B);

    // the three cortex stacks: finned towers on the plinth, each with its own light so it can go dark when it burns out
    const stacks = [];
    for (let k = 0; k < 3; k++) {
      const a = [1.05, Math.PI, -1.05][k], sg = sub(base, Math.sin(a) * 1.6, 0.96, Math.cos(a) * 1.6), S = new Kit();
      sg.rotation.y = a;
      S.box(FRAME, 0.56, 1.9, 0.56, 0, 0.95, 0, null, 0.03);
      for (let n = 0; n < 12; n++) S.box(STEEL, 0.74, 0.028, 0.74, 0, 0.2 + n * 0.14, 0, null, 0.006);
      for (const [x, z] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) S.box(body, 0.1, 1.96, 0.1, x, 0.98, z, null, 0.02);
      S.box(body, 0.84, 0.14, 0.84, 0, 1.97, 0, null, 0.03); S.box(H, 0.86, 0.06, 0.86, 0, 1.87, 0, null, 0.01);
      S.rod(FRAME, 0.2, 0.16, 0, 2.1, 0, 'u', { seg: 12 }); S.rod(GLASSY, 0.16, 0.02, 0, 2.185, 0, 'u', { seg: 12 });
      S.text('#STACK ' + (k + 1), 0.09, 0, 1.97, -0.425, 'B');
      S.build(sg, B);
      const lm = own(0xff6a22, 2.2), strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.04), lm); strip.position.set(0, 0.95, 0.39); sg.add(strip);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 12), lm); cap.position.set(0, 2.2, 0); sg.add(cap);
      stacks.push({ g: sg, lit: lm });
    }

    // trunk and yoke
    const T = new Kit();
    T.rod(FRAME, 0.78, 1.95, 0, 1.92, 0, 'u', { seg: 24 });
    for (let n = 0; n < 5; n++) T.rod(STEEL, 0.83, 0.06, 0, 1.2 + n * 0.36, 0, 'u', { seg: 24 });
    for (let n = 0; n < 8; n++) { const a = n * Math.PI / 4 + 0.39, c = Math.sin(a) * 0.86, d = Math.cos(a) * 0.86; T.cable(RUBBER, [[c, 0.98, d], [c * 1.03, 1.9, d * 1.03], [c, 2.86, d]], 0.045); }
    T.rod(STEEL, 1.02, 0.12, 0, 2.94, 0, 'u', { seg: 32 }); T.rod(FRAME, 1.14, 0.22, 0, 3.08, 0, 'u', { seg: 32, r2: 0.95 });
    T.box(FRAME, 3.86, 0.3, 0.9, 0, 3.12, 0, null, 0.05);
    for (const sd of [-1, 1]) {
      T.slab(body, [[-0.42, 2.98], [0.42, 2.98], [0.34, 4.3], [0.12, 4.56], [-0.12, 4.56], [-0.34, 4.3]], 0.18, { s: sd * 1.83, bevel: 0.03, round: true });
      T.slab(FRAME, [[-0.3, 3.1], [0.3, 3.1], [0.22, 4.1], [-0.22, 4.1]], 0.05, { s: sd * 1.94, bevel: 0.01 });
      T.rod(STEEL, 0.2, 0.34, sd * 1.83, 4.2, 0); T.rod(FRAME, 0.27, 0.1, sd * 1.96, 4.2, 0);
      ram(T, [sd * 1.45, 3.2, -0.3], [sd * 1.55, 4.0, -0.75], 0.05);
      T.box(H, 0.2, 0.1, 0.86, sd * 1.83, 3.02, 0, null, 0.01);
    }
    T.build(g, B);

    // the head
    const head = sub(g, 0, 4.2, 0), D = new Kit();
    const shell = new THREE.SphereGeometry(1.62, 40, 26, 0, Math.PI * 2, 0.74, Math.PI - 0.74); shell.rotateX(-Math.PI / 2);        // a ball with the front cut away for the eye
    D.put(body, shell, 0, 0, 0);
    D.ring(FRAME, 1.63, 0.045, 0, 0, 0); D.ring(FRAME, 1.468, 0.04, 0, 0, -0.7); D.ring(FRAME, 1.51, 0.04, 0, 0, 0.6);              // hoops of the casing, round the line of sight
    for (let n = 0; n < 8; n++) { const a = n * Math.PI / 4 + 0.39; D.box(FRAME, 0.05, 0.05, 1.3, Math.cos(a) * 1.6, Math.sin(a) * 1.6, -0.05, null, 0.01); }
    const inner = std(0x1b1f23, 0.5, 0.7); inner.side = THREE.DoubleSide;
    D.lathe(inner, [[0.95, 1.33], [1.4, 1.24], [1.5, 1.16], [1.5, 1.05], [1.42, 1.0], [1.06, 0.96]], 0, 0, 0, 36);                 // the socket the shutters hinge on
    D.lathe(inner, [[1.08, 0.97], [0.92, 0.6], [0.84, 0.3], [0.82, 0]], 0, 0, 0, 36);                                              // the dish behind the core
    D.ring(STEEL, 0.8, 0.035, 0, 0, 1.1); D.ring(COPPER, 0.62, 0.03, 0, 0, 1.0); D.ring(STEEL, 0.5, 0.02, 0, 0, 0.94);
    for (let n = 0; n < 12; n++) { const a = n * Math.PI / 6; D.box(STEEL, 0.03, 0.2, 0.03, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 1.04, [0, 0, a - Math.PI / 2], 0.006); }
    for (const [x, y] of [[-1.3, 0.62], [1.3, 0.62], [-1.3, -0.62], [1.3, -0.62]]) lens(D, 0.085, x * 0.88, y, 1.02 + 0.1, 0xff3b2a, 2);
    D.rod(FRAME, 0.92, 0.3, 0, 1.5, 0, 'u', { seg: 28, r2: 0.74 }); D.rod(STEEL, 0.78, 0.07, 0, 1.69, 0, 'u', { seg: 28 });        // crown
    D.rod(STEEL, 0.3, 0.72, 0, 2.05, 0, 'u', { seg: 16 }); D.rod(FRAME, 0.36, 0.1, 0, 1.78, 0, 'u', { seg: 16 });                  // the spindle up into the slip collar
    D.box(FRAME, 1.7, 1.3, 0.5, 0, 0.05, -1.42, null, 0.05);                                                                       // heat exchanger on the back
    for (let n = 0; n < 11; n++) D.box(STEEL, 1.5, 0.03, 0.14, 0, -0.5 + n * 0.11, -1.7, null, 0.006);
    for (const sd of [-1, 1]) {
      D.rod(FRAME, 0.13, 0.9, sd * 0.6, 0.95, -1.35, 'u'); D.rod(GLASSY, 0.1, 0.02, sd * 0.6, 1.41, -1.35, 'u');
      D.cable(RUBBER, [[sd * 0.5, -0.6, -1.55], [sd * 0.7, -1.3, -1.3], [sd * 0.6, -1.7, -0.7]], 0.07);
      D.rod(STEEL, 0.014, 1.1, sd * 0.7, 1.95, -0.5, 'u', { seg: 6 });
      D.text('#A-01', 0.2, sd * 1.57, 0.36, -0.2, sd < 0 ? 'L' : 'R');
      D.box(H, 0.05, 0.16, 0.9, sd * 1.6, -0.3, -0.1, null, 0.01);
    }
    D.build(head, B);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 16), own(0xffb060, 0.3)); core.position.set(0, 0, -0.98); head.add(core);
    const iris = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.6, 32), own(0xff6a22, 0.3)); iris.position.set(0, 0, -1.03); iris.rotation.y = Math.PI; head.add(iris);
    core.userData.noAO = iris.userData.noAO = true;

    // six shutters round the socket; each hinges at the rim and swings forward and out
    const petals = [], R = 1.12;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + Math.PI / 6, pg = sub(head, Math.cos(a) * R, Math.sin(a) * R, -1.52), Q = new Kit();
      pg.rotation.order = 'ZYX'; pg.rotation.z = a;
      Q.slab(body, [[0.12, 0.63], [0, 0.62], [-1.04, 0.045], [-1.04, -0.045], [0, -0.62], [0.12, -0.63]], 0.1, { plane: 'front', bevel: 0.022, round: true });
      Q.box(FRAME, 0.8, 0.09, 0.05, -0.5, 0, 0.06, null, 0.012); Q.box(STEEL, 0.05, 0.5, 0.03, -0.14, 0, 0.06, null, 0.008);
      Q.rod(STEEL, 0.075, 1.16, 0.03, 0, -0.01, 'u', { seg: 10 });
      Q.box(H, 0.07, 0.9, 0.012, -0.02, 0, 0.056, null, 0.003);
      Q.box(led(0xff5a1e, 1.8), 0.5, 0.05, 0.02, -0.5, 0, -0.058, null, 0.004);                 // lit strip on the inside, seen when open
      Q.build(pg, B);
      petals.push(pg);
    }

    // two hoops turning round the head
    const rings = [], ringLit = own(0xff6a22, 1.6);
    for (const [Rh, tilt] of [[3.05, 0.4], [3.42, -0.3]]) {
      const rg = sub(g, 0, 4.2, 0), tg = new THREE.Group(), Hk = new Kit(); rg.add(tg); tg.rotation.x = tilt;
      Hk.put(FRAME, new THREE.TorusGeometry(Rh, 0.075, 8, 72), 0, 0, 0, [Math.PI / 2, 0, 0]);
      for (let n = 0; n < 4; n++) { const b = n * Math.PI / 2 + Rh; Hk.box(body, 0.34, 0.26, 0.5, Math.cos(b) * Rh, 0, Math.sin(b) * Rh, [0, -b, 0], 0.03); Hk.box(STEEL, 0.1, 0.1, 0.56, Math.cos(b) * (Rh - 0.2), 0, Math.sin(b) * (Rh - 0.2), [0, -b, 0], 0.01); }
      Hk.build(tg, B);
      const band = new THREE.Mesh(new THREE.TorusGeometry(Rh, 0.03, 6, 72), ringLit); band.rotation.x = Math.PI / 2; band.position.y = 0.085; band.userData.noAO = true; tg.add(band);
      rings.push({ g: rg, tg, tilt });
    }

    // the cutting beams: a bright thread in a soft sheath, lying just above the floor
    const beams = [], beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const sheath = new THREE.MeshBasicMaterial({ color: 0xff5a1e, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let k = 0; k < 2; k++) {
      const bg = sub(base, 0, 0.36, 0), geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0, -0.5);
      const thread = new THREE.Mesh(geo, beamMat), glowM = new THREE.Mesh(geo, sheath);
      thread.position.z = glowM.position.z = -2.15; thread.userData.noAO = glowM.userData.noAO = true; thread.renderOrder = glowM.renderOrder = 3;
      bg.add(thread, glowM); bg.visible = false;
      beams.push({ g: bg, thread, glow: glowM });
    }
    return { base, head, core, iris, petals, rings, ringLit, stacks, beams, beamMat, sheath };
  },
};
function H2() { return hazard(); }
