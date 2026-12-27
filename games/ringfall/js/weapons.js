// weapons.js — the seven guns: stats, magazines and reloads, aiming down sights, firing, and the moving first-person models.
import * as THREE from '../vendor/three.module.min.js';
import { G } from './state.js';
import { I } from './input.js';
import { A } from './audio.js';
import { damp, clamp } from './util.js';
import * as FX from './fx.js';
import { rayEnemies, rayEnemiesAll, damageEnemy, spawnProjectile } from './combat.js';
import { buildGunModel, buildArm, buildLeftHand, buildLeg, HAND_UPRIGHT, drawCounter, setLit } from './guns.js';
export { buildGunModel };
import { ZONES } from './levelmesh.js';
const _zc = new THREE.Color(), _sun = new THREE.Color(0xfff0d8);

// clip: rounds in the magazine. reload: seconds for a full reload (the Breaker loads shell by shell instead).
// ads: where the gun sits when aimed (x, y bring the sight line to the middle of the view, z is how far out it is
// held), how much the view zooms, what is left of the spread, and whether a scope picture takes over.
// port: where spent cases leave the gun (s, u, f). hand: where the left hand holds it (x, y, z; up = upright grip).
export const WEAPONS = [
  { id: 'pistol', name: 'P-9 SIDEARM', pitch: 1.18, ammo: null, rate: 0.2, dmg: 15, pellets: 1, spread: 0.004, kick: 0.5, col: [0.4, 1, 0.85], len: 0.18, mu: 0.03, view: [-0.03, 0.02, 0.03],
    clip: 12, reload: 1.1, ads: { x: 0, y: 0.0597, z: -0.42, zoom: 1.25, spread: 0.3 }, port: [0.016, 0.046, 0.03], cas: 0,
    hand: null, mag: { grip: [0, -0.16, 0.05], dir: [0, -0.955, 0.295] }, tilt: [0.15, 0.3, -0.55], lift: [-0.1, 0.2, 0.06] },
  { id: 'breaker', name: 'BREAKER', ammo: 'shells', rate: 0.82, dmg: 11, pellets: 12, spread: 0.055, kick: 1.7, col: [1, 0.7, 0.35], len: 0.72, mu: 0.03, view: [0, 0, 0],
    clip: 6, ads: { x: 0, y: 0.073, z: -0.2, zoom: 1.2, spread: 0.75 }, port: [0.026, 0.026, 0.1], cas: 1,
    hand: { p: [0, -0.004, -0.37], up: false, s: 1 }, tilt: [0.16, 0.1, -0.5], lift: [-0.04, 0.07, 0.04] },
  { id: 'carbine', name: 'ARC CARBINE', ammo: 'cells', rate: 0.085, dmg: 10, pellets: 1, spread: 0.016, kick: 0.32, col: [0.45, 0.9, 1], len: 0.67, mu: 0.027, view: [0, 0, 0],
    clip: 40, reload: 1.5, ads: { x: 0, y: 0.0915, z: -0.2, zoom: 1.45, spread: 0.3 }, port: [0.024, 0.03, 0.07], cas: 0,
    hand: { p: [0, -0.044, -0.33], up: true, s: 0.82 }, mag: { grip: [0, -0.125, -0.125], dir: [0, -0.99, -0.1] }, charge: { p: [-0.05, 0.0415, -0.098], pull: 0.075 }, tilt: [0.3, 0.3, -0.45], lift: [-0.06, 0.14, 0.06] },
  { id: 'lancer', name: 'LANCER', ammo: 'rockets', rate: 0.9, proj: true, kick: 2.2, col: [0.8, 0.5, 1], len: 0.57, mu: 0.036, view: [0.05, -0.04, -0.17],
    clip: 1, reload: 1.5, ads: { x: -0.004, y: 0.121, z: -0.17, zoom: 1.9, spread: 1, scope: 'lancer' },
    hand: { p: [0, -0.06, -0.27], up: true, s: 0.86 }, tilt: [0.55, 0.25, 0.1], lift: [-0.1, -0.1, 0.22] },
  { id: 'railer', name: 'RAILER', pitch: 0.86, ammo: 'slugs', rate: 1.25, dmg: 120, pellets: 1, spread: 0, kick: 2.8, col: [1, 0.4, 0.68], len: 0.89, mu: 0.014, view: [0, -0.03, -0.05], pierce: true,
    clip: 4, reload: 1.9, ads: { x: 0, y: 0.098, z: -0.29, zoom: 4.5, spread: 1, scope: 'railer' }, port: [0.027, 0.024, 0.0], cas: 2,
    hand: { p: [0, 0.006, -0.42], up: false, s: 1 }, mag: { grip: [0, -0.085, -0.121], dir: [0, -1, 0] }, tilt: [0.28, 0.3, -0.42], lift: [-0.06, 0.14, 0.08] },
  // the Hornet empties fast and scatters: a gun for close work. The Bulwark fires slowly and steadily, hits hard and takes a long time to reload.
  { id: 'smg', name: 'HORNET', pitch: 1.3, ammo: 'rounds', rate: 0.05, dmg: 7, pellets: 1, spread: 0.03, kick: 0.2, col: [0.85, 1, 0.4], len: 0.39, mu: 0.03, view: [0, 0.01, 0.04],
    clip: 45, reload: 1.3, ads: { x: 0, y: 0.088, z: -0.3, zoom: 1.3, spread: 0.45 }, port: [0.022, 0.032, 0.1], cas: 0,
    hand: { p: [0, -0.05, -0.262], up: true, s: 0.8 }, mag: { grip: [0, -0.15, -0.124], dir: [0, -0.999, -0.04] }, charge: { p: [-0.05, 0.04, -0.14], pull: 0.055 }, tilt: [0.3, 0.3, -0.45], lift: [-0.06, 0.16, 0.06] },
  { id: 'lmg', name: 'BULWARK', pitch: 0.74, ammo: 'belt', rate: 0.14, dmg: 22, pellets: 1, spread: 0.014, kick: 0.8, col: [1, 0.5, 0.25], len: 0.81, mu: 0.03, view: [0, -0.012, 0.03],
    clip: 75, reload: 3.4, belt: true, ads: { x: 0, y: 0.1155, z: -0.27, zoom: 1.4, spread: 0.4 }, port: [0.027, 0.03, 0.135], cas: 3,
    hand: { p: [0, -0.011, -0.41], up: false, s: 1 }, mag: { grip: [-0.006, -0.105, -0.137], dir: [-0.25, -0.96, 0] }, charge: { p: [-0.062, 0.014, -0.04], pull: 0.09 }, tilt: [0.22, 0.28, -0.4], lift: [-0.05, 0.12, 0.05] },
];
// The number line: which gun each number key (and each step of the wheel) selects, in the order the guns are
// found and from weakest to strongest. A gun's place in WEAPONS is its fixed identity (pickups w1..w6 and the
// per-gun code use it); only this list decides the order the player sees.
// 1 Sidearm, 2 Hornet, 3 Breaker, 4 Arc Carbine, 5 Bulwark, 6 Railer, 7 Lancer.
// The Lancer: few lances, each one a room-clearer. A direct hit takes both figures.
export const LANCE = { dmg: 220, blast: 240, radius: 6 };
export const SLOTS = [0, 5, 1, 2, 6, 4, 3];
export const SLOT_OF = SLOTS.map((_, k) => SLOTS.indexOf(k));
export const GUN_OF = { shells: 1, cells: 2, rockets: 3, slugs: 4, rounds: 5, belt: 6 };   // the gun each kind of ammunition feeds
export const AMMO_MAX = { shells: 40, cells: 240, rockets: 5, slugs: 12, rounds: 315, belt: 225 };
export const AMMO_PICK = { shells: 8, cells: 40, rockets: 1, slugs: 3, rounds: 45, belt: 40 };      // what an ammo pickup gives
export const AMMO_WITH_GUN = { shells: 16, cells: 80, rockets: 3, slugs: 5, rounds: 135, belt: 150 }; // what a new gun comes loaded with

const vm = {
  root: null, models: [], kick: 0, sw: 0, next: -1, cd: 0, flash: null, flashT: 0, light: null, swayX: 0, swayY: 0,
  ads: 0, aim: false, shotT: 9, ev: 255, lock: false, heat: 0, hand: null, handP: new THREE.Vector3(), handQ: new THREE.Quaternion(),
  rl: { on: false, t: 0, T: 0, empty: false, ph: '', done: false, stop: false }, cases: [], caseN: 0,
  leg: null, boot: -1, bootCd: 0, bootHit: false,           // the kick: boot is the time since it started, -1 when the leg is down
};
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const sm = (t, a, b) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;

// Rounds in hand for a gun: total owned, of which P.clip[k] are in the magazine.
const total = (k) => { const w = WEAPONS[k]; return w.ammo ? G.player.ammo[w.ammo] : Infinity; };
export function loadClip(k) { G.player.clip[k] = Math.min(WEAPONS[k].clip, total(k)); }
export function fillClips() { for (let k = 0; k < WEAPONS.length; k++) loadClip(k); }
const hasAmmo = (k) => total(k) > 0;

export function initWeapons(vmScene) {
  vm.root = new THREE.Group(); vmScene.add(vm.root);
  vmScene.add(new THREE.HemisphereLight(0xdcecff, 0x30343a, 1.5));
  const d = new THREE.DirectionalLight(0xfff4e6, 2.6); d.position.set(-1.2, 2.2, 1.4); vmScene.add(d);           // key light over the left shoulder
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.4); rim.position.set(1.5, 0.6, -1.2); vmScene.add(rim);      // cool light along the far edge
  vm.room = new THREE.DirectionalLight(0xffffff, 1.1); vm.room.position.set(0.4, 1, -0.8); vmScene.add(vm.room);   // takes the colour of the room you are standing in
  vm.light = new THREE.PointLight(0xffffff, 0, 3, 1.5); vm.light.position.set(0.15, -0.1, -0.9); vmScene.add(vm.light);
  WEAPONS.forEach((w, k) => { const m = buildGunModel(w.id); m.visible = k === 0; vm.root.add(m); vm.models.push(m); });
  vm.root.add(buildArm());
  vm.hand = buildLeftHand(); vm.root.add(vm.hand);
  vm.leg = buildLeg(); vm.leg.visible = false; vm.leg.traverse((o) => { o.userData.noAO = true; }); vmScene.add(vm.leg);
  // spent cases: a small pool of brass, shell hulls and slug sleeves that tumble out of the ejection port
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a04a, metalness: 1, roughness: 0.35 }), hull = new THREE.MeshStandardMaterial({ color: 0x8a2a22, metalness: 0.1, roughness: 0.5 });
  const cg = new THREE.CylinderGeometry(1, 1, 1, 8); cg.rotateX(Math.PI / 2);
  for (let k = 0; k < 24; k++) { const m = new THREE.Mesh(cg, brass); m.visible = false; m.userData.noAO = true; vmScene.add(m); vm.cases.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 }); }
  vm.caseMat = [brass, hull, brass, brass]; vm.caseSize = [[0.0046, 0.019], [0.0102, 0.05], [0.0065, 0.036], [0.0054, 0.03]];
  // muzzle flash: a small star texture
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  // a ragged burst of thin tongues, not a neat star
  for (let k = 0; k < 11; k++) { const a = k * 0.571 + Math.sin(k * 7.3) * 0.25, l = 12 + Math.abs(Math.sin(k * 3.7)) * 18; g.strokeStyle = `rgba(255,255,255,${0.25 + Math.abs(Math.sin(k * 5.1)) * 0.4})`; g.lineWidth = 1 + Math.abs(Math.sin(k * 2.3)) * 2; g.beginPath(); g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * l, 32 + Math.sin(a) * l); g.stroke(); }
  vm.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  vm.flash.visible = false; vm.root.add(vm.flash);
}

// Put every moving part of a gun back where it rests.
function restParts(k) {
  const parts = vm.models[k].userData.parts || {};
  for (const n in parts) { const p = parts[n]; p.position.copy(p.userData.home); p.rotation.set(0, 0, 0); p.visible = n !== 'shell'; }
}
function stopReload() { const r = vm.rl; if (r.on) { r.on = false; restParts(G.player.cur); } }
export function resetWeapons() {
  vm.boot = -1; vm.bootCd = 0; if (vm.leg) vm.leg.visible = false;
  vm.kick = 0; vm.sw = 0; vm.next = -1; vm.cd = 0; vm.ads = 0; vm.aim = false; vm.shotT = 9; vm.ev = 255; vm.lock = false; vm.heat = 0; vm.rl.on = false;
  fillClips();
  vm.models.forEach((m, k) => { m.visible = k === G.player.cur; restParts(k); });
  for (const c of vm.cases) { c.t = 0; c.m.visible = false; }
  G.zoom = 1; G.scope = null; G.player.ads = 0;
}
export function selectWeapon(k) {
  const P = G.player;
  if (k === P.cur || !P.has[k] || vm.next === k) return;
  stopReload(); vm.aim = false;
  vm.next = k; vm.sw = 0.001; A.play('swap');
}
export const reloading = () => vm.rl.on;
// Off the menu and the end screens: no gun, no hands, no cases in the air.
export function hideWeapons() { if (vm.leg) vm.leg.visible = false; if (vm.root.visible) { vm.root.visible = false; for (const c of vm.cases) { c.t = 0; c.m.visible = false; } } }

// ---- the kick: V or E. No ammunition, short reach, throws lighter machines back and stops them for a moment ----
export const KICK = { dmg: 50, reach: 1.9, cd: 0.7, T: 0.5, hit: 0.15 };
// where the knee and the ankle are, in the view: leg down, knee raised, leg out
const LEG = { knee: [[0.12, -1.0, -0.25], [0.1, -0.56, -0.42], [0.07, -0.46, -0.5]], ankle: [[0.12, -1.42, -0.15], [0.1, -0.88, -0.3], [0.03, -0.29, -0.92]] };
const _kn = new THREE.Vector3(), _an = new THREE.Vector3(), _lx = new THREE.Vector3(), _ly = new THREE.Vector3(), _lz = new THREE.Vector3(), _lm = new THREE.Matrix4();
function poseLeg(t) {
  let a, b, q;
  if (t < 0.1) { a = 0; b = 1; q = t / 0.1; } else if (t < 0.17) { a = 1; b = 2; q = (t - 0.1) / 0.07; } else if (t < 0.27) { a = 2; b = 2; q = 0; } else { a = 2; b = 0; q = (t - 0.27) / (KICK.T - 0.27); }
  q = q * q * (3 - 2 * q);
  _kn.fromArray(LEG.knee[a]).lerp(_lx.fromArray(LEG.knee[b]), q); _an.fromArray(LEG.ankle[a]).lerp(_lx.fromArray(LEG.ankle[b]), q);
  _ly.subVectors(_kn, _an).normalize();                                                  // the shin's own up: ankle to knee
  _lz.set(0, -1, 0.25); _lz.addScaledVector(_ly, -_lz.dot(_ly)).normalize();             // the toe points up the view, so the sole faces what is kicked
  _lx.crossVectors(_ly, _lz);
  vm.leg.position.copy(_kn); vm.leg.quaternion.setFromRotationMatrix(_lm.makeBasis(_lx, _ly, _lz));
}
function startKick() {
  vm.boot = 0; vm.bootHit = false; vm.bootCd = KICK.cd; vm.aim = false; vm.cd = Math.max(vm.cd, 0.28);
  A.play('kick');
}
function landKick() {
  const P = G.player, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  let n = 0;
  for (const e of G.enemies) {
    if (e.dead || e.spawnT > 0 || e.type === 'barrel' || e.type === 'wreck') continue;
    const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 0.001, gap = d - e.radius;
    if (gap > KICK.reach || (dx * fx + dz * fz) / d < (gap < 0.5 ? 0.2 : 0.6)) continue;
    if (Math.abs(e.y + e.def.spheres[0].y - (P.y + 0.9)) > 1.5) continue;                 // over the boot's head (a drone at its usual height)
    n++;
    damageEnemy(e, KICK.dmg, false, dx / d, dz / d, 'kick');
    FX.burst(P.x + fx * Math.min(d, 1.3), P.y + 0.9, P.z + fz * Math.min(d, 1.3), 12, 5, 1.6, 1.3, 0.9, 0.1, 0.3, 4);
    if (!e.dead && !e.def.boss && !e.def.fixed && !e.def.static) { const k = e.def.heavy ? 5 : 13; e.vx += dx / d * k; e.vz += dz / d * k; e.reel = e.def.heavy ? 0.25 : 0.55; }
  }
  if (n) { A.play('kickHit'); G.shake = Math.min(1, (G.shake || 0) + 0.3); }
}

function startReload() {
  const P = G.player, k = P.cur, w = WEAPONS[k], r = vm.rl;
  if (r.on || vm.next >= 0 || P.clip[k] >= w.clip || total(k) <= P.clip[k]) return;
  r.on = true; r.t = 0; r.empty = P.clip[k] === 0; r.done = false; r.stop = false; r.ev = 0;
  r.T = k === 1 ? 0 : w.reload * (r.empty || k === 3 ? 1 : w.belt ? 0.88 : 0.8); r.ph = 'in';
  vm.aim = false;
  A.play('rlStart');
}
// Fire a named one-off event when a clock passes a time: the bit keeps it from firing twice.
function at(o, bit, clock, time, fn) { if (clock >= time && !(o.ev & bit)) { o.ev |= bit; fn(); } }

function eject(w, speed = 1) {
  if (w.port === undefined || G.scope) return;
  const c = vm.cases[vm.caseN++ % vm.cases.length], sz = vm.caseSize[w.cas], pt = w.port;
  vm.models[G.player.cur].localToWorld(c.m.position.set(pt[0], pt[1], -pt[2]));
  c.m.material = vm.caseMat[w.cas]; c.m.scale.set(sz[0], sz[0], sz[1]); c.m.visible = true; c.t = 0.9;
  c.m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  c.v.set((1.1 + Math.random() * 0.9) * speed, (1.0 + Math.random() * 0.8) * speed, 0.15 + Math.random() * 0.5);
  c.w.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
  const snd = w.cas === 1 ? 'hullDrop' : 'brass';
  if (w.rate < 0.07 && Math.random() < 0.6) return;            // a very fast gun: not every case is heard landing
  G.after(0.5 + Math.random() * 0.2, () => A.play(snd, { vol: 0.5 + Math.random() * 0.4 }));
}

// ---- reloads -----------------------------------------------------------------------
// Each returns nothing: it moves the gun's parts and the left hand for the reload's current moment.
function reloadMag(dt, k, w, parts, hp, hq) {
  // magazine guns: hand to the magazine, out, away, a fresh one in, then work the action if the gun ran dry
  const P = G.player, r = vm.rl, T0 = w.reload, t = r.t, mg = w.mag;
  const a = 0.15 * T0, b = 0.33 * T0, c = 0.45 * T0, d = 0.64 * T0, e = 0.78 * T0, f = 0.9 * T0;
  const out = t < c ? sm(t, a, b) : 1 - sm(t, c, d);              // 0 = seated, 1 = clear of the gun and out of view
  const reach = t < d ? sm(t, 0, a) : 1 - sm(t, d + 0.02, w.charge && r.empty ? e : r.T);
  // the recordings lead in: the catch clicks 0.03 s in and the magazine slides 0.2 s in; a fresh one seats 0.11 s in
  const sp = { rate: w.pitch || 1 };
  at(r, 1, t, a - 0.1, () => A.play('magOut', sp));
  at(r, 16, t, d - 0.11 / sp.rate, () => A.play('magIn', sp));
  at(r, 2, t, d, () => { loadClip(k); r.done = true; });
  const mp = parts.mag, o = out * 0.3;
  mp.position.set(mp.userData.home.x + mg.dir[0] * o - out * out * 0.1, mp.userData.home.y + mg.dir[1] * o - out * out * 0.22, mp.userData.home.z + mg.dir[2] * o + out * out * 0.1);
  // the hand: from where it rests to the magazine, then riding with it
  _v.set(mg.grip[0], mg.grip[1], mg.grip[2]).add(mp.position).sub(mp.userData.home);
  hp.lerp(_v, reach); hq.slerp(HAND_UPRIGHT, reach);
  if (r.empty) {
    if (k === 0) {            // the slide was locked back: let it run forward
      at(r, 4, t, f, () => { A.play('slideFwd'); vm.lock = false; });
    } else if (w.charge) {    // pull the charging handle
      const pull = t < f ? sm(t, e, f - 0.02) : 1 - sm(t, f, f + 0.05), go = sm(t, d + 0.02, e) * (1 - sm(t, f + 0.04, r.T)), ch = w.charge;
      at(r, 4, t, e + 0.03, () => A.play('boltBack', sp)); at(r, 8, t, f, () => A.play('boltFwd', sp));
      const h = parts.handle; h.position.z = h.userData.home.z + pull * ch.pull;
      _v.set(ch.p[0], ch.p[1], ch.p[2] + pull * ch.pull); hp.lerp(_v, go); _q.copy(HAND_UPRIGHT); hq.slerp(_q, go);
    } else if (k === 4) {     // the bolt cycles a slug into the breech
      boltCycle(parts.bolt, r, 4, t - e, 0.9);
    }
  }
  if (t >= r.T) stopReload();
}
function boltCycle(bolt, o, bit, t, speed) {
  const u = t * speed, lift = sm(u, 0, 0.1) * (1 - sm(u, 0.44, 0.54)), back = sm(u, 0.1, 0.24) * (1 - sm(u, 0.3, 0.44));
  bolt.rotation.z = lift * 0.95; bolt.position.z = bolt.userData.home.z + back * 0.055;
  at(o, bit, u, 0.08, () => A.play('boltBack')); at(o, bit << 1, u, 0.32, () => A.play('boltFwd'));
  return back;
}
function reloadShells(dt, w, parts, hp, hq) {
  // the Breaker: one shell at a time through the port under the receiver; pressing fire stops after the current shell
  const P = G.player, r = vm.rl, sh = parts.shell;
  if (I.fire && P.clip[1] > 0) r.stop = true;
  const under = _v.set(0, -0.046, -0.11);
  if (r.ph === 'in') {
    const u = sm(r.t, 0, 0.3); _v2.set(-0.05, -0.15, -0.1); hp.lerp(_v2, u);
    if (r.t >= 0.3) { r.ph = 'shell'; r.t = 0; r.ev = 0; }
  } else if (r.ph === 'shell') {
    const c = r.t / 0.4, up = sm(c, 0.05, 0.42), push = sm(c, 0.42, 0.58), back = sm(c, 0.62, 1);
    sh.visible = c > 0.05 && c < 0.58;
    sh.position.set(sh.userData.home.x - 0.05 * (1 - up), sh.userData.home.y - 0.1 * (1 - up) + push * 0.022, sh.userData.home.z - push * 0.03);
    hp.set(-0.05 * (1 - up), -0.046 - 0.1 * (1 - up) + push * 0.012, -0.11 - push * 0.02); _v2.set(-0.05, -0.15, -0.1); hp.lerp(_v2, back);
    at(r, 1, c, 0.46, () => { A.play('shellIn'); P.clip[1] = Math.min(w.clip, P.clip[1] + 1); });
    if (c >= 1) {
      r.t = 0; r.ev = 0;
      if (P.clip[1] >= w.clip || total(1) <= P.clip[1] || r.stop) r.ph = 'out';
    }
  } else {
    // back to the pump, and rack it if the chamber was empty
    const T = r.empty ? 0.72 : 0.3, u = sm(r.t, 0, 0.3);
    _v2.set(-0.05, -0.15, -0.1).lerp(hp, u); hp.copy(_v2);
    if (r.empty) {
      const pb = sm(r.t, 0.32, 0.46) * (1 - sm(r.t, 0.52, 0.68));
      parts.pump.position.z = parts.pump.userData.home.z + pb * 0.065; parts.bolt.position.z = parts.bolt.userData.home.z + pb * 0.06;
      hp.z += pb * 0.065;
      at(r, 1, r.t, 0.32, () => A.play('pumpBack')); at(r, 2, r.t, 0.52, () => A.play('pumpFwd'));
    }
    if (r.t >= T) stopReload();
  }
}
const HAND_ID = new THREE.Quaternion(), _q0 = new THREE.Quaternion();
// Move the hand along a list of [time, [x, y, z], turn] steps, easing from each to the next.
function follow(keys, t, hp, hq) {
  let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], u = sm(t, a[0], Math.max(b[0], a[0] + 1e-4));
  hp.set(lerp(a[1][0], b[1][0], u), lerp(a[1][1], b[1][1], u), lerp(a[1][2], b[1][2], u)); hq.copy(a[2]).slerp(b[2], u);
}
function reloadBelt(dt, w, parts, hp, hq) {
  // the Bulwark: thumb the latch and the feed cover springs up, swap the ammunition box, lay the new belt on the tray,
  // press the cover shut, and pull the charging handle if the gun ran dry
  const r = vm.rl, t = r.t / w.reload, end = r.T / w.reload, mg = w.mag, ch = w.charge;
  const a = sm(t, 0.07, 0.14) * (1 - sm(t, 0.72, 0.78)) * 1.2;
  parts.cover.rotation.x = -a;
  const out = t < 0.4 ? sm(t, 0.24, 0.37) : 1 - sm(t, 0.41, 0.56);
  const mp = parts.mag, h0 = mp.userData.home, o = out * 0.24;
  mp.position.set(h0.x + mg.dir[0] * o - out * out * 0.12, h0.y + mg.dir[1] * o - out * out * 0.22, h0.z + mg.dir[2] * o + out * out * 0.1);
  parts.belt.position.copy(parts.belt.userData.home).add(mp.position).sub(h0);
  parts.belt.visible = t < 0.4 ? !r.empty : t >= 0.62;
  const sp = { rate: w.pitch };
  at(r, 1, t, 0.065, () => A.play('coverUp')); at(r, 2, t, 0.22, () => A.play('magOut', sp));
  at(r, 4, t, 0.56 - 0.11 / sp.rate / w.reload, () => A.play('magIn', sp)); at(r, 8, t, 0.56, () => { loadClip(6); r.done = true; });
  at(r, 16, t, 0.62, () => A.play('beltIn')); at(r, 32, t, 0.765, () => A.play('coverDown'));
  // the hand: latch, box (riding with it out and in), feed tray, the top of the cover, the charging handle, and back
  const on = (rad) => [-0.032, 0.064 + Math.sin(a) * rad, -0.245 + Math.cos(a) * rad];     // at the left edge of the cover, rad behind its hinge
  const box = [mg.grip[0] + mp.position.x - h0.x, mg.grip[1] + mp.position.y - h0.y, mg.grip[2] + mp.position.z - h0.z];
  const rest = [hp.x, hp.y, hp.z], q0 = _q0.copy(hq), latch = [-0.034, 0.06, 0.112], tray = [-0.045, 0.048, -0.135], U = HAND_UPRIGHT;
  const keys = [[0, rest, q0], [0.065, latch, U], [0.09, latch, U], [0.22, box, HAND_ID], [0.57, box, HAND_ID], [0.63, tray, U], [0.66, tray, U], [0.72, on(0.26), U], [0.79, on(0.26), U]];
  if (r.empty) {
    const pull = t < 0.91 ? sm(t, 0.86, 0.905) : 1 - sm(t, 0.91, 0.935), hz = ch.p[2] + pull * ch.pull;
    parts.handle.position.z = parts.handle.userData.home.z + pull * ch.pull;
    at(r, 64, t, 0.865, () => A.play('boltBack', sp)); at(r, 128, t, 0.912, () => A.play('boltFwd', sp));
    keys.push([0.855, [ch.p[0], ch.p[1], hz], HAND_UPRIGHT], [0.94, [ch.p[0], ch.p[1], hz], HAND_UPRIGHT], [1, rest, q0]);
  } else keys.push([end, rest, q0]);
  follow(keys, t, hp, hq);
  if (r.t >= r.T) stopReload();
}
function reloadLance(dt, w, parts, hp, hq) {
  // the Lancer: tip the tube up, bring a fresh lance in from the left and push it home through the muzzle
  const r = vm.rl, t = r.t / r.T, ln = parts.lance, u0 = 0.036;
  const away = sm(t, 0, 0.2), bring = sm(t, 0.22, 0.48), push = sm(t, 0.5, 0.74), home = sm(t, 0.8, 1);
  // where the lance is, as an offset from its seat: out of sight below the view, then in line ahead of the muzzle, then seated
  const off = _v2.set(-0.12, -0.85, 0.3).applyQuaternion(_qi.copy(vm.root.quaternion).invert()).multiplyScalar(1 - bring); off.z -= 0.52 * (1 - push);
  ln.visible = t > 0.2; ln.position.copy(ln.userData.home).add(off);
  if (t < 0.22) { _v.set(-0.45, -0.5, -0.25); hp.lerp(_v, away); }
  else {
    _v.set(off.x, u0 + off.y, Math.min(-0.33 + off.z, -0.61 - 0.04 * (1 - push)));
    hq.identity();
    if (home > 0) { _v2.copy(hp); hp.copy(_v).lerp(_v2, home); hq.slerp(w.hand.up ? HAND_UPRIGHT : _qi.identity(), home); } else hp.copy(_v);
  }
  at(r, 1, t, 0.5, () => A.play('lanceIn')); at(r, 2, t, 0.74, () => { A.play('lanceLock'); loadClip(3); r.done = true; });
  if (r.t >= r.T) stopReload();
}

export function updateWeapons(dt) {
  const P = G.player;
  vm.cd -= dt; vm.shotT += dt;
  for (let k = 1; k < WEAPONS.length; k++) P.clip[k] = Math.min(P.clip[k], total(k));
  if (!P.dead) {
    const N = WEAPONS.length;
    for (let s = 0; s < N; s++) if (I.pressed['Digit' + (s + 1)]) selectWeapon(SLOTS[s]);
    if (I.wheel) {
      let s = SLOT_OF[vm.next >= 0 ? vm.next : P.cur];
      for (let n = 0; n < N; n++) { s = (s + Math.sign(I.wheel) + N) % N; if (P.has[SLOTS[s]]) break; }
      selectWeapon(SLOTS[s]);
    }
    if (I.pressed.KeyF) vm.aim = !vm.aim;
    vm.bootCd -= dt;
    if ((I.pressed.KeyV || I.pressed.KeyE) && vm.bootCd <= 0 && vm.boot < 0) startKick();
    // weapon change: lower, swap, raise
    if (vm.next >= 0) {
      vm.sw += dt / 0.22;
      if (vm.sw >= 0.5 && P.cur !== vm.next) { P.cur = vm.next; vm.shotT = 9; vm.ev = 255; vm.lock = P.cur === 0 && P.clip[0] === 0; vm.models.forEach((m, k) => { m.visible = k === P.cur; }); }
      if (vm.sw >= 1) { vm.sw = 0; vm.next = -1; }
    } else if (vm.rl.on) {
      vm.rl.t += dt;
    } else {
      const k = P.cur, w = WEAPONS[k];
      if (I.pressed.KeyR) startReload();
      else if (P.clip[k] <= 0 && vm.cd <= 0 && hasAmmo(k)) startReload();
      else if (I.fire && vm.cd <= 0) {
        if (P.clip[k] > 0) fire(w);
        else {
          A.play('empty'); vm.cd = 0.3;
          for (const j of [2, 6, 5, 1, 3, 4, 0]) if (P.has[j] && hasAmmo(j)) { selectWeapon(j); break; }
        }
      }
    }
  } else { stopReload(); vm.aim = false; vm.boot = -1; }
  if (vm.boot >= 0) {
    vm.boot += dt;
    if (!vm.bootHit && vm.boot >= KICK.hit) { vm.bootHit = true; landKick(); }
    if (vm.boot >= KICK.T) vm.boot = -1;
  }

  const k = P.cur, w = WEAPONS[k], model = vm.models[k], parts = model.userData.parts || {}, r = vm.rl, st = vm.shotT;
  if (vm.next < 0 && !model.visible) vm.models.forEach((m, j) => { m.visible = j === k; });   // the gun in hand always matches the one selected

  // ---- aiming down sights: hold the right mouse button, or F to switch it on and off ----
  const wantAim = !P.dead && !r.on && vm.next < 0 && (vm.aim || (I.alt && I.locked));
  if (wantAim && !vm.wasAim) A.play('aim');
  vm.wasAim = wantAim;
  vm.ads = damp(vm.ads, wantAim ? 1 : 0, 16, dt); if (vm.ads < 0.002) vm.ads = 0;
  const e = vm.ads * vm.ads * (3 - 2 * vm.ads), scoped = !!w.ads.scope && vm.ads > 0.8;
  P.ads = vm.ads; G.scope = scoped ? w.ads.scope : null;
  G.zoom = damp(G.zoom || 1, scoped ? w.ads.zoom : lerp(1, Math.min(w.ads.zoom, 1.3), e), 20, dt);

  // ---- the moving parts: what each gun does after a shot ----
  if (!r.on) {
    if (k === 0) {
      const rec = st < 0.03 ? st / 0.03 : Math.max(0, 1 - (st - 0.03) / 0.09);
      parts.slide.position.z = parts.slide.userData.home.z + Math.max(rec, vm.lock ? 1 : 0) * 0.037;
    } else if (k === 1) {
      const pb = sm(st, 0.17, 0.33) * (1 - sm(st, 0.41, 0.58));
      parts.pump.position.z = parts.pump.userData.home.z + pb * 0.065; parts.bolt.position.z = parts.bolt.userData.home.z + pb * 0.06;
      at(vm, 1, st, 0.17, () => A.play('pumpBack')); at(vm, 2, st, 0.3, () => eject(w, 0.8)); at(vm, 4, st, 0.42, () => A.play('pumpFwd'));
    } else if (k === 2) {
      const rec = st < 0.02 ? st / 0.02 : Math.max(0, 1 - (st - 0.02) / 0.055);
      parts.handle.position.z = parts.handle.userData.home.z + rec * 0.06;
    } else if (k === 4) {
      boltCycle(parts.bolt, vm, 1, st - 0.3, 0.9);
      at(vm, 4, st, 0.5, () => eject(w, 0.7));
    } else if (k === 5) {
      const rec = st < 0.012 ? st / 0.012 : Math.max(0, 1 - (st - 0.012) / 0.03);
      parts.handle.position.z = parts.handle.userData.home.z + rec * 0.05;
    } else if (k === 6) {
      // the belt steps up one round at every shot, and the handle jumps with the bolt
      const feed = Math.max(0, 1 - st / 0.09), rec = st < 0.02 ? st / 0.02 : Math.max(0, 1 - (st - 0.02) / 0.07), b = parts.belt, h = b.userData.home;
      b.position.set(h.x - 0.004 * feed, h.y - 0.0152 * feed, h.z); b.visible = P.clip[6] > 0;
      parts.handle.position.z = parts.handle.userData.home.z + rec * 0.035;
    }
  } else if (k === 0) parts.slide.position.z = parts.slide.userData.home.z + (vm.lock ? 0.037 : 0);
  if (parts.trigger) parts.trigger.rotation.x = -0.32 * Math.max(0, 1 - st / 0.12);
  if (k === 3) { if (!r.on) parts.lance.visible = P.clip[3] > 0; }
  // lights on the guns: the carbine's coils flash and its cell window runs down; the Railer's capacitors drain and refill
  const cl = P.clip[k] / w.clip;
  if (k === 2) { setLit('coil', P.clip[2] > 0 || r.on ? 1 + 3.5 * Math.max(0, 1 - st / 0.07) : 0.12); setLit('cell', r.on && !r.done ? 0.05 : 0.12 + 0.88 * cl); }
  if (k === 5) setLit('hornet', r.on && !r.done ? 0.05 : 0.15 + 0.85 * cl);
  vm.heat = Math.max(0, vm.heat - dt * 0.2);
  if (k === 6) setLit('heat', vm.heat * vm.heat * 1.5);                       // the Bulwark's barrel glows the longer it fires
  if (k === 4) { const ch = P.clip[4] > 0 ? clamp(st / 1.1, 0, 1) : 0; setLit('cap', 0.06 + ch * ch * 1.1); setLit('rail', 0.15 + 0.85 * ch + 5 * Math.max(0, 1 - st / 0.22)); }

  // ---- the left hand: on the fore-end or foregrip, or doing the reload ----
  const hp = vm.handP, hq = vm.handQ, hd = w.hand;
  if (hd) { hp.set(hd.p[0], hd.p[1], hd.p[2]); if (hd.up) hq.copy(HAND_UPRIGHT); else hq.identity(); if (k === 1) hp.z += parts.pump.position.z - parts.pump.userData.home.z; }
  else { hp.set(-0.14, -0.42, 0.2); hq.copy(HAND_UPRIGHT); }
  let tilt = 0;
  if (r.on) {
    if (k === 1) reloadShells(dt, w, parts, hp, hq); else if (k === 3) reloadLance(dt, w, parts, hp, hq); else if (w.belt) reloadBelt(dt, w, parts, hp, hq); else reloadMag(dt, k, w, parts, hp, hq);
    const T = r.T || 1e9, rt = r.t;
    tilt = k === 1 ? (r.ph === 'in' ? sm(rt, 0, 0.3) : r.ph === 'out' ? 1 - sm(rt, 0, 0.3) : 1) : sm(rt, 0, 0.18 * T) * (1 - sm(rt, 0.84 * T, T));
    if (!r.on) tilt = 0;
  }
  vm.hand.position.copy(hp); vm.hand.quaternion.copy(hq); vm.hand.scale.setScalar(hd ? hd.s : 0.9);
  vm.hand.visible = !!hd || r.on;

  // ---- gun pose: hip or aimed, with kick, bob, sway, and the tilt of a reload ----
  vm.kick = damp(vm.kick, 0, 14, dt);
  const loose = 1 - 0.88 * e;
  vm.swayX = damp(vm.swayX, -I.mdx * 0.0006 * loose, 10, dt); vm.swayY = damp(vm.swayY, I.mdy * 0.0006 * loose, 10, dt);
  const lower = vm.next >= 0 ? Math.sin(Math.min(1, vm.sw) * Math.PI) : 0;
  const bobAmt = Math.min(1, Math.hypot(P.vx, P.vz) / 7) * (P.grounded ? 1 : 0.2) * loose;
  const vw = w.view, ad = w.ads, tl = w.tilt, lf = w.lift;
  vm.root.position.set(
    lerp(0.23 + vw[0], -ad.x, e) + Math.cos(P.bob) * 0.012 * bobAmt + vm.swayX + lf[0] * tilt,
    lerp(-0.21 + vw[1], -ad.y, e) - Math.abs(Math.sin(P.bob)) * 0.014 * bobAmt - lower * 0.3 - P.land * 0.25 * loose + vm.swayY + (P.dead ? -0.5 : 0) + lf[1] * tilt,
    lerp(-0.56 + vw[2], ad.z, e) + vm.kick * 0.055 * (1 - 0.5 * e) + lf[2] * tilt);
  vm.root.rotation.set(vm.kick * 0.09 * (1 - 0.65 * e) - lower * 0.6 + tl[0] * tilt, (0.05 + vm.swayX * 1.5) * (1 - e) + tl[1] * tilt, -0.035 * (1 - e) + tl[2] * tilt);
  vm.root.visible = !scoped;
  // the kick: the gun swings aside while the leg comes through
  const dip = vm.boot >= 0 ? Math.sin(Math.min(1, vm.boot / KICK.T) * Math.PI) : 0;
  if (dip) { vm.root.position.x += 0.035 * dip; vm.root.position.y -= 0.05 * dip; vm.root.rotation.z -= 0.16 * dip; vm.root.rotation.x += 0.07 * dip; }
  vm.leg.visible = vm.boot >= 0 && !scoped;
  if (vm.leg.visible) poseLeg(vm.boot);

  const L = G.level, zc = _zc.setHex(ZONES[L.zone[L.i(Math.floor(P.x / 2), Math.floor(P.z / 2))] || 0].trim).lerp(_sun, G.outK || 0);
  vm.room.color.lerp(zc, Math.min(1, dt * 3));
  const cc = w.col;
  drawCounter(r.on && !r.done ? '--' : String(P.clip[k]).padStart(2, '0'), `rgb(${cc[0] * 255 | 0},${cc[1] * 255 | 0},${cc[2] * 255 | 0})`);
  vm.flashT -= dt;
  vm.flash.visible = vm.flashT > 0;
  vm.light.intensity = damp(vm.light.intensity, 0, 25, dt);

  // spent cases fall away in the view's own space
  const gy = -9.8 * Math.cos(P.pitch), gz = 9.8 * Math.sin(P.pitch);
  for (const c of vm.cases) {
    if (c.t <= 0) continue;
    c.t -= dt; if (c.t <= 0) { c.m.visible = false; continue; }
    c.v.y += gy * dt; c.v.z += gz * dt; c.m.position.addScaledVector(c.v, dt);
    c.m.rotation.x += c.w.x * dt; c.m.rotation.y += c.w.y * dt; c.m.rotation.z += c.w.z * dt;
  }
}

const eye = { x: 0, y: 0, z: 0 };
function fire(w) {
  const P = G.player, L = G.level;
  const k = P.cur, e = vm.ads * vm.ads * (3 - 2 * vm.ads);
  vm.cd = w.rate; vm.kick = Math.min(3, vm.kick + w.kick * (1 - 0.3 * e)); vm.shotT = 0; vm.ev = 0;
  P.clip[k]--; if (w.ammo) P.ammo[w.ammo]--;
  if (k === 0) { vm.lock = P.clip[0] === 0; eject(w); } else if (k === 2 || k === 5) eject(w, 1.2); else if (k === 6) { eject(w, 1.1); vm.heat = Math.min(1.25, vm.heat + 0.075); }
  G.stats.shots++;
  A.play(w.id);
  G.shake = Math.min(1, G.shake + w.kick * 0.04);

  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), sp = Math.sin(P.pitch), cp = Math.cos(P.pitch);
  const fx = -sy * cp, fy = sp, fz = -cy * cp;            // forward
  const rx = cy, rz = -sy;                                // right
  const ux = sy * sp, uy = cp, uz = cy * sp;              // up
  P.pitch = Math.min(1.5, P.pitch + w.kick * 0.004);      // the muzzle climbs only after the shot has left along the sight line
  eye.x = P.x; eye.y = P.y + P.eye + P.eyeOff; eye.z = P.z;
  const mr = 0.2 * (1 - e), md = 0.14 - 0.09 * e;         // the muzzle: low and to the right from the hip, close under the eye when aimed
  const mx = eye.x + fx * 0.55 + rx * mr - ux * md, my = eye.y + fy * 0.55 - uy * md, mz = eye.z + fz * 0.55 + rz * mr - uz * md;
  const c = w.col;

  vm.flash.position.set(0, w.mu, -w.len - 0.05); vm.flash.rotation.z = Math.random() * 6.28;
  vm.flash.material.color.setRGB(c[0] * 1.1, c[1] * 1.1, c[2] * 1.1); vm.flash.scale.setScalar(0.4 + w.kick * 0.26); vm.flashT = 0.045;
  vm.light.color.setRGB(c[0], c[1], c[2]); vm.light.intensity = 3;
  FX.muzzleFlash(mx, my, mz, c[0], c[1], c[2], 14 + w.kick * 10);
  G.noise(P.x, P.z, 18);

  if (w.proj) {
    // aim the rocket from the muzzle at whatever the crosshair is on
    const far = L.raycast(eye.x, eye.y, eye.z, fx, fy, fz, 80);
    const tx = far.x - mx, ty = far.y - my, tz = far.z - mz, tl = Math.hypot(tx, ty, tz) || 1;
    const use = far.t > 2.5;
    spawnProjectile({ x: mx, y: my, z: mz, dx: use ? tx / tl : fx, dy: use ? ty / tl : fy, dz: use ? tz / tl : fz, speed: 34, r: 0.16, dmg: LANCE.dmg, team: 'p', col: c, splash: LANCE.radius, splashDmg: LANCE.blast });
    // backblast out of the rear of the tube
    const bx = eye.x - fx * 0.7 + rx * mr, by = eye.y - fy * 0.7 - 0.1, bz = eye.z - fz * 0.7 + rz * mr;
    FX.burst(bx, by, bz, 14, 5, 0.9, 0.7, 0.5, 0.3, 0.5, 0); FX.flash(bx, by, bz, 1, 0.7, 0.4, 30, 0.2);
    return;
  }
  if (w.pierce) {
    // one straight beam that goes through every machine in its path, shields included
    const wall = L.raycast(eye.x, eye.y, eye.z, fx, fy, fz, 160);
    const wt = wall.t, wx = wall.x, wy = wall.y, wz = wall.z, wh = wall.hit, nx = wall.nx, ny = wall.ny, nz = wall.nz;
    const hits = rayEnemiesAll(eye.x, eye.y, eye.z, fx, fy, fz, wt);
    for (const h of hits) {
      const hx = eye.x + fx * h.t, hy = eye.y + fy * h.t, hz = eye.z + fz * h.t;
      FX.impact(hx, hy, hz, -fx, -fy, -fz, 2.4, 0.8, 1.4, 10);
      damageEnemy(h.e, w.dmg, h.crit, fx, fz, 'pierce');
    }
    FX.tracer(mx, my, mz, wx, wy, wz, c[0] * 2.2, c[1] * 2.2, c[2] * 2.2, 0.07, 0.32);
    FX.tracer(mx, my, mz, wx, wy, wz, 3, 3, 3, 0.022, 0.2);
    for (let t = 2; t < Math.min(wt, 70); t += 1.3) FX.spark(eye.x + fx * t, eye.y + fy * t - 0.1, eye.z + fz * t, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 0.35 + Math.random() * 0.3, 0.09, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6);
    if (wh) { FX.impact(wx, wy, wz, nx, ny, nz, c[0] * 2, c[1] * 2, c[2] * 2, 14); FX.flash(wx + nx * 0.3, wy + ny * 0.3, wz + nz * 0.3, c[0], c[1], c[2], 40, 0.25); FX.scorch(wx, wy, wz, nx, ny, nz, 0.5); }
    if (hits.length) G.stats.hits++;
    G.shake = Math.min(1, G.shake + 0.25);
    return;
  }
  let any = false;
  for (let k = 0; k < w.pellets; k++) {
    const sp = w.spread * (1 + (w.ads.spread - 1) * e), a = (Math.random() + Math.random() - 1) * sp, b = (Math.random() + Math.random() - 1) * sp;
    let dx = fx + rx * a + ux * b, dy = fy + uy * b, dz = fz + rz * a + uz * b;
    const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
    const wall = L.raycast(eye.x, eye.y, eye.z, dx, dy, dz, 140);
    const wt = wall.t, wx = wall.x, wy = wall.y, wz = wall.z, wh = wall.hit, nx = wall.nx, ny = wall.ny, nz = wall.nz;
    const h = rayEnemies(eye.x, eye.y, eye.z, dx, dy, dz, wt);
    if (h.e) {
      const hx = eye.x + dx * h.t, hy = eye.y + dy * h.t, hz = eye.z + dz * h.t;
      const fall = w.pellets > 1 ? Math.max(0.4, 1 - h.t / 36) : 1; // shotgun fades with range
      FX.impact(hx, hy, hz, -dx, -dy, -dz, h.crit ? 2.4 : 1.6, h.crit ? 2.0 : 0.7, h.crit ? 0.6 : 0.3, h.crit ? 8 : 4);
      FX.tracer(mx, my, mz, hx, hy, hz, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3);
      damageEnemy(h.e, w.dmg * fall, h.crit, dx, dz);
      any = true;
    } else {
      if (wh) { FX.impact(wx, wy, wz, nx, ny, nz, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, 4); FX.scorch(wx, wy, wz, nx, ny, nz, w.pellets > 1 ? 0.16 : 0.2); }
      FX.tracer(mx, my, mz, wx, wy, wz, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3);
    }
  }
  if (any) G.stats.hits++;
}
