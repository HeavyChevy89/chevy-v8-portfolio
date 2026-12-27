// mission.js — the parts every mission shares: stages and objectives, pickups, doors, triggers, checkpoints.
// What actually happens in each mission lives in script1.js (Cold Dock), script2.js (Ring Core) and script3.js (Last Shift).
import * as THREE from '../vendor/three.module.min.js';
import { G } from './state.js';
import { A } from './audio.js';
import { CS, F } from './level.js';
import { toward } from './util.js';
import * as FX from './fx.js';
import { spawnEnemy } from './enemies.js';
import { explode, clearProjectiles, killEnemy } from './combat.js';
import { WEAPONS, AMMO_MAX, AMMO_PICK, AMMO_WITH_GUN, GUN_OF, buildGunModel, selectWeapon, loadClip, fillClips } from './weapons.js';
import { box, glow, KEYCOL } from './levelmesh.js';
import coldDock from './script1.js';
import ringCore from './script2.js';
import lastShift from './script3.js';

// n = which mission, v = that mission's own counters, bar = the wide bar at the top of the screen ({ name, k: 0..1 }) or null
export const M = { n: 0, script: null, stage: 0, objective: '', target: null, done: new Set(), checkpoint: null, bar: null, denyT: 0, v: {} };

function setStage(n) {
  if (n <= M.stage && M.objective) return;
  const st = M.script.stages[n];
  M.stage = n; M.objective = st.text; M.target = st.target;
  G.hud.objective(objectiveText());
}
export const objectiveText = () => (M.script.objective ? M.script.objective() : M.objective);
const say = (text) => G.hud.say('VESPER', text);

function spawnGroup(name) {
  let delay = 0;
  for (const s of G.level.spawns) {
    if (s.group !== name) continue;
    G.after(delay, () => spawnEnemy(s.type, s.x, s.z, Object.assign({ warp: true }, s.o)));
    delay += 0.18;
  }
}
function checkpoint() {
  const P = G.player;
  M.checkpoint = { x: P.x, y: P.y, z: P.z, yaw: P.yaw };
  G.hud.toast('Checkpoint');
}
// Lock or release a door and set its light to match.
function lockDoor(d, on) {
  d.locked = on;
  if (on) d.lightMat.color.set(0xff9a2e).multiplyScalar(2.2);
  else if (d.key) d.lightMat.color.set(KEYCOL[d.key]).multiplyScalar(2.2);
  else d.lightMat.color.setRGB(1.9, 2.1, 2.2);
}
// Every machine still standing shuts down, one after another.
function killAll(except = null) {
  for (const o of G.enemies) if (!o.dead && !o.def.static && o !== except) G.after(0.2 + Math.random() * 0.9, () => killEnemy(o));
}

// What the mission scripts are given to work with.
const H = { G, M, A, FX, say, setStage, spawnGroup, checkpoint, lockDoor, killAll, addPickup, refresh: () => G.hud.objective(objectiveText()) };
export const MISSIONS = [coldDock(H), ringCore(H), lastShift(H)];

export function initMission(n) {
  const L = G.level, P = G.player;
  M.n = n; M.script = MISSIONS[n];
  M.stage = 0; M.done = new Set(); M.bar = null; M.objective = ''; M.denyT = 0; M.v = {};
  P.x = L.start.x; P.z = L.start.z; P.y = 0; P.yaw = L.start.yaw;
  M.checkpoint = { x: P.x, y: 0, z: P.z, yaw: P.yaw };
  for (const s of L.spawns) if (!s.group) spawnEnemy(s.type, s.x, s.z, s.o || {});
  for (const p of L.pickups) addPickup(p.type, p.x, p.z);
  setStage(0);
  M.script.start();
}

function onEnemyKilled(e) {
  const P = G.player;
  if (e.type === 'barrel') { G.after(0.08, () => explode(e.x, e.y + 0.6, e.z, 4.6, 85, true)); return; }
  if (M.script.killed && M.script.killed(e)) return;
  G.stats.kills++;
  // drops: mostly ammo for a gun the player owns, sometimes health
  const chance = { trooper: 0.6, drone: 0.4, turret: 0.5, warden: 1 }[e.type] ?? 0.22;
  if (Math.random() < chance) {
    const opts = [];
    if (P.hp < 60) opts.push('hp', 'hp');
    if (P.has[1]) opts.push('shells'); if (P.has[2]) opts.push('cells', 'cells'); if (P.has[3] && P.ammo.rockets < 2 && Math.random() < 0.12) opts.push('rockets');
    if (P.has[4] && (e.type === 'warden' || Math.random() < 0.25)) opts.push('slugs');
    if (P.has[5]) opts.push('rounds'); if (P.has[6]) opts.push('belt');
    if (!opts.length) opts.push('hp');
    // a machine that died over a crate (a drone, mostly) drops beside it, towards the player, where it can be picked up
    let x = e.x, z = e.z; const L = G.level, dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz) || 1;
    for (let k = 0; k < 8 && (L.flagsAt(x, z) & F.CRATE); k++) { x += dx / d * 0.5; z += dz / d * 0.5; }
    addPickup(opts[(Math.random() * opts.length) | 0], x, z);
  }
}

// ---- pickups ---------------------------------------------------------------------
const PICK = {
  hp: { col: 0x6dff9c, text: '+20 health' }, hpL: { col: 0x6dff9c, text: '+50 health' },
  shells: { col: 0xffb347, text: '+8 shells' }, cells: { col: 0x55d8ff, text: '+40 cells' }, rockets: { col: 0xa07bff, text: '+1 lance' }, slugs: { col: 0xff5fa8, text: '+3 rail slugs' },
  rounds: { col: 0xd8ff5a, text: '+45 Hornet rounds' }, belt: { col: 0xff6a3a, text: '+40 belt' },
  w1: { col: 0xffb347, text: 'BREAKER acquired' }, w2: { col: 0x55d8ff, text: 'ARC CARBINE acquired' }, w3: { col: 0xa07bff, text: 'LANCER acquired' }, w4: { col: 0xff5fa8, text: 'RAILER acquired' }, w5: { col: 0xd8ff5a, text: 'HORNET acquired' }, w6: { col: 0xff6a3a, text: 'BULWARK acquired' },
  keyBlue: { col: 0x3aa0ff, text: 'Blue pass' }, keyRed: { col: 0xff4444, text: 'Lift pass' }, keyGold: { col: 0xffc94a, text: 'Relay pass' },
};
export function addPickup(type, x, z) {
  const def = PICK[type], g = new THREE.Group(), y = G.level.floorAt(x, z);
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23292e, roughness: 0.6 });
  const gm = glow(def.col, 2.4), item = new THREE.Group();
  g.add(item);
  if (type === 'hp' || type === 'hpL') {
    const s = type === 'hpL' ? 1.5 : 1;
    box(item, white, 0.34 * s, 0.26 * s, 0.34 * s, 0, 0, 0);
    box(item, gm, 0.36 * s, 0.08 * s, 0.14 * s, 0, 0, 0); box(item, gm, 0.14 * s, 0.08 * s, 0.36 * s, 0, 0, 0);
    box(item, gm, 0.08 * s, 0.28 * s, 0.14 * s, 0, 0, 0);
  } else if (type === 'shells') {
    box(item, new THREE.MeshStandardMaterial({ color: 0xb9a56c, roughness: 0.7 }), 0.4, 0.2, 0.26, 0, 0, 0); box(item, gm, 0.42, 0.05, 0.28, 0, 0.03, 0);
  } else if (type === 'cells') {
    for (const s of [-0.11, 0.11]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 10), gm); c.position.x = s; item.add(c); }
    box(item, dark, 0.44, 0.08, 0.22, 0, -0.17, 0); box(item, dark, 0.44, 0.08, 0.22, 0, 0.17, 0);
  } else if (type === 'rockets') {
    for (const s of [-0.12, 0, 0.12]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8), gm); c.position.x = s; c.rotation.z = Math.PI / 2 * 0; item.add(c); }
    box(item, dark, 0.42, 0.12, 0.16, 0, -0.12, 0);
  } else if (type === 'slugs') {
    for (const s of [-0.1, 0.1]) box(item, gm, 0.05, 0.05, 0.4, s, 0, 0);
    box(item, dark, 0.32, 0.1, 0.14, 0, -0.06, 0);
  } else if (type === 'rounds') {
    for (const s of [-0.1, 0, 0.1]) box(item, dark, 0.06, 0.34, 0.12, s, 0, 0);                      // three stick magazines in a clip
    box(item, gm, 0.34, 0.05, 0.14, 0, 0.02, 0);
  } else if (type === 'belt') {
    box(item, new THREE.MeshStandardMaterial({ color: 0x566049, roughness: 0.7 }), 0.26, 0.28, 0.4, 0, 0, 0); box(item, dark, 0.28, 0.04, 0.42, 0, 0.15, 0);
    box(item, gm, 0.27, 0.05, 0.41, 0, 0.02, 0);
  } else if (type[0] === 'w') {
    const m = buildGunModel(WEAPONS[+type[1]].id); m.scale.setScalar(1.7); m.rotation.y = Math.PI / 2; m.position.x = -0.25; item.add(m);
  } else {
    box(item, gm, 0.36, 0.5, 0.03, 0, 0, 0); box(item, white, 0.26, 0.1, 0.035, 0, 0.12, 0);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 28), gm);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
  g.position.set(x, y, z);
  G.scene.add(g);
  const p = { type, x, y, z, g, item, t: Math.random() * 6, taken: false };
  G.pickups.push(p);
  return p;
}
function take(p) {
  const P = G.player, t = p.type;
  if (t === 'hp' || t === 'hpL') { if (P.hp >= P.maxHp) return false; P.hp = Math.min(P.maxHp, P.hp + (t === 'hp' ? 20 : 50)); }
  else if (t in AMMO_MAX) {
    if (P.ammo[t] >= AMMO_MAX[t]) return false;
    P.ammo[t] = Math.min(AMMO_MAX[t], P.ammo[t] + AMMO_PICK[t]);
  } else if (t[0] === 'w') {
    const k = +t[1], w = WEAPONS[k];
    const isNew = !P.has[k];
    P.has[k] = true; P.ammo[w.ammo] = Math.min(AMMO_MAX[w.ammo], P.ammo[w.ammo] + AMMO_WITH_GUN[w.ammo]);
    if (isNew) loadClip(k);                                   // a new gun comes with a full magazine
    selectWeapon(k);
  } else if (t.startsWith('key')) P.keys[t.slice(3).toLowerCase()] = true;
  A.play(t[0] === 'w' ? 'weapon' : t.startsWith('key') ? 'key' : 'pickup');
  G.hud.toast(PICK[t].text);
  if (M.script.pickup) M.script.pickup(t);
  return true;
}
export function updatePickups(dt) {
  const P = G.player;
  for (let k = G.pickups.length - 1; k >= 0; k--) {
    const p = G.pickups[k];
    p.t += dt;
    // ammunition for a gun the player does not carry stays out of sight until they find the gun
    // a gun the player already carries is never offered again: its pickup turns into ammunition for it
    if (p.type[0] === 'w' && P.has[+p.type[1]]) { G.scene.remove(p.g); G.pickups.splice(k, 1); addPickup(WEAPONS[+p.type[1]].ammo, p.x, p.z); continue; }
    const gun = GUN_OF[p.type];
    if (gun !== undefined) { const own = P.has[gun]; if (p.g.visible !== own) p.g.visible = own; if (!own) continue; }
    p.item.position.y = 0.75 + Math.sin(p.t * 2) * 0.1; p.item.rotation.y = p.t * 1.4;
    if (P.dead) continue;
    const dx = P.x - p.x, dz = P.z - p.z;
    if (dx * dx + dz * dz < 1.25 * 1.25 && Math.abs(P.y - p.y) < 1.6 && take(p)) {
      G.scene.remove(p.g); G.pickups.splice(k, 1);
      const c = new THREE.Color(PICK[p.type].col);
      FX.burst(p.x, p.y + 0.8, p.z, 10, 2.5, c.r * 2, c.g * 2, c.b * 2, 0.14, 0.4, 0);
    }
  }
}
export function clearPickups() { for (const p of G.pickups) G.scene.remove(p.g); G.pickups.length = 0; }

// ---- doors and triggers ----------------------------------------------------------
export function updateDoors(dt) {
  const P = G.player;
  M.denyT -= dt;
  for (const d of G.level.doors) {
    const pd = Math.hypot(P.x - d.x, P.z - d.z);
    const can = !d.locked && (!d.key || P.keys[d.key]);
    let want = 0;
    if (pd < 3.6 && can && !P.dead) want = 1;
    else if (pd < 3.6 && !can && M.denyT <= 0 && !P.dead) { M.denyT = 2.5; A.play('deny'); G.hud.toast(M.script.deny(d)); }
    if (!want && can) for (const e of G.enemies) {
      if (!e.dead && e.alert && !e.def.static && !e.def.fixed && Math.hypot(e.x - d.x, e.z - d.z) < 3) { want = 1; break; }
    }
    if (want !== (d.open > 0.5 ? 1 : 0) && !d.moving) { d.moving = true; A.play('door', { x: d.x, z: d.z }); }
    d.open = toward(d.open, want, dt * 2.4);
    if (d.open === want) d.moving = false;
    d.mesh.position.y = d.open * 2.86;
  }
}
export function updateMission(dt) {
  const P = G.player, L = G.level;
  if (P.dead) return;
  const cx = Math.floor(P.x / CS), cz = Math.floor(P.z / CS);
  for (const t of L.triggers) {
    if (M.done.has(t.id) && !t.repeat) continue;
    if (cx >= t.x0 && cx <= t.x1 && cz >= t.z0 && cz <= t.z1) { M.done.add(t.id); M.script.fire(t.id); }
  }
  if (M.script.tick) M.script.tick(dt);
}

// Back to the last checkpoint. The world keeps its state: what is dead stays dead.
export function respawn() {
  const P = G.player, c = M.checkpoint;
  P.x = c.x; P.y = c.y; P.z = c.z; P.yaw = c.yaw; P.pitch = 0; P.vx = P.vy = P.vz = 0;
  P.hp = P.maxHp; P.shield = P.maxShield; P.dead = false; P.grounded = true; P.eyeOff = 0; P.sinceHurt = 99; P.safe = null;
  if (P.has[1]) P.ammo.shells = Math.max(P.ammo.shells, 12);
  if (P.has[2]) P.ammo.cells = Math.max(P.ammo.cells, 80);
  if (P.has[3]) P.ammo.rockets = Math.max(P.ammo.rockets, 1);
  if (P.has[4]) P.ammo.slugs = Math.max(P.ammo.slugs, 3);
  if (P.has[5]) P.ammo.rounds = Math.max(P.ammo.rounds, 90);
  if (P.has[6]) P.ammo.belt = Math.max(P.ammo.belt, 75);
  fillClips();
  clearProjectiles();
  for (const e of G.enemies) {
    if (e.def.static) continue;
    e.alert = false; e.vx = e.vz = 0; e.burst = 0; e.wind = 0; e.state = 'walk'; e.t = 2;
    e.x = e.home.x; e.z = e.home.z; e.y = G.level.floorAt(e.x, e.z) + (e.def.fly ? 2.1 : 0);
    if (e.def.boss) { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.25); e.alert = true; }
  }
  if (M.script.respawn) M.script.respawn();
}
G.onEnemyKilled = onEnemyKilled;
G.onBossHalf = (e) => { if (M.script.bossHalf) M.script.bossHalf(e); };
G.onBossPhase = (e, n) => { if (M.script.bossPhase) M.script.bossPhase(n, e); };
