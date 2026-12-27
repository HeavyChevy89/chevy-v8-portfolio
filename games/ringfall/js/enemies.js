// enemies.js — the machines: stats, models built from simple shapes, and their behaviour.
import * as THREE from '../vendor/three.module.min.js';
import { G } from './state.js';
import { A } from './audio.js';
import { damp, angDiff, yawTo, clamp, toward } from './util.js';
import { F } from './level.js';
import * as FX from './fx.js';
import { damagePlayer, spawnProjectile, scrap, explode } from './combat.js';
import { armorTex } from './levelmesh.js';
import { BUILD } from './machines.js';

export const DEFS = {
  skitter: { hp: 30, radius: 0.45, height: 0.75, speed: 6.0, sight: 26, eye: 0.4, glow: [1, 0.35, 0.2], spheres: [{ y: 0.4, r: 0.52 }] },
  drone: { hp: 38, radius: 0.5, height: 0.8, speed: 4.6, sight: 30, eye: 0.4, fly: true, glow: [1, 0.3, 0.8], spheres: [{ y: 0.4, r: 0.56 }] },
  trooper: { hp: 75, radius: 0.45, height: 1.9, speed: 3.4, sight: 32, eye: 1.6, glow: [1, 0.45, 0.2], spheres: [{ y: 0.85, r: 0.56 }, { y: 1.64, r: 0.27, crit: true }] },
  hauler: { hp: 2800, radius: 1.3, height: 3.5, speed: 2.5, sight: 80, eye: 2.4, boss: true, glow: [1, 0.5, 0.15], spheres: [{ y: 1.6, r: 1.4 }, { y: 3.2, r: 0.6, crit: true }] },
  node: { hp: 90, radius: 0.6, height: 2.2, static: true, glow: [0.6, 0.5, 1], spheres: [{ y: 1.55, r: 0.62 }, { y: 0.6, r: 0.5 }] },
  barrel: { hp: 14, radius: 0.45, height: 1.1, static: true, glow: [1, 0.5, 0.2], spheres: [{ y: 0.55, r: 0.56 }] },
  // Mission 2
  turret: { hp: 110, radius: 0.6, height: 1.5, speed: 0, sight: 36, eye: 1.15, fixed: true, glow: [1, 0.8, 0.25], spheres: [{ y: 1.1, r: 0.55 }, { y: 0.45, r: 0.5 }] },
  warden: { hp: 260, radius: 0.62, height: 2.3, speed: 2.5, sight: 34, eye: 1.9, shield: 140, heavy: true, glow: [0.35, 0.75, 1], spheres: [{ y: 1.25, r: 0.72 }, { y: 2.13, r: 0.28, crit: true }] },
  custodian: { hp: 560, radius: 0.78, height: 2.9, speed: 2.3, sight: 40, eye: 2.4, shield: 240, heavy: true, mini: true, model: 'warden', scale: 1.25, glow: [1, 0.8, 0.3], spheres: [{ y: 1.56, r: 0.9 }, { y: 2.66, r: 0.36, crit: true }] },
  // Mission 3. ANVIL cannot move. Its armour turns most damage away until its shutters open; the third sphere is the
  // core behind them, moved each frame to wherever the head is pointing. `wreck` is what is left standing when it dies.
  mind: { hp: 5200, radius: 3.0, height: 8, speed: 0, sight: 0, eye: 5.46, boss: true, fixed: true, armor: 0.22, wreck: true, scale: 1.3, glow: [1, 0.45, 0.16],
    spheres: [{ y: 5.46, r: 2.2 }, { y: 2.2, r: 1.6 }, { y: 5.46, r: 1.1, crit: true, x: 0, z: 0 }] },
  wreck: { hp: 1e9, radius: 3.0, height: 8, static: true, scale: 1.3, glow: [1, 0.45, 0.16], spheres: [{ y: -60, r: 0.01 }] },
};
// Bodies that nothing shoves around.
const rooted = (e) => e.def.static || e.def.boss || e.def.fixed;

const wp = [0, 0];
const mat = (c, r = 0.55, m = 0.45) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
// Worn industrial paint, one colour per kind of machine.
const BODY_COL = { skitter: 0xb5531f, drone: 0x56616b, trooper: 0x5c646b, hauler: 0xa07a2c, node: 0x4b5364, barrel: 0x8c3324, turret: 0x66706c, warden: 0x5d6c7c, custodian: 0x94805a, mind: 0x565c66 };

export function spawnEnemy(type, x, z, o = {}) {
  const def = DEFS[type], L = G.level;
  const e = {
    type, def, x, z, y: L.floorAt(x, z), vx: 0, vy: 0, vz: 0, yaw: o.yaw ?? Math.random() * 6.28,
    hp: def.hp, maxHp: def.hp, radius: def.radius, height: def.height, avoid: def.fly ? 0 : F.HAZARD | F.VOID,
    shield: def.shield || 0, maxShield: def.shield || 0, shieldDown: 0, shieldFlash: 0, wind: 0,
    alert: false, los: false, losT: Math.random() * 0.3, cd: 0.6 + Math.random() * 1.2, t: 1.5, state: 'walk',
    flash: 0, phase: Math.random() * 6, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 1, spawnT: 0,
    dead: false, burst: 0, burstT: 0, home: { x, z }, bumped: false, enraged: false, shots: 0, cx: 0, cz: 0, anim: 0,
  };
  if (def.fly) e.y = (e.y < -20 ? G.player.y : e.y) + 2.1;   // over open space: come in at the player's height
  if (type === 'mind') { e.state = 'idle'; e.m = { ph: 1, open: 0, want: 0, n: 0, marks: [], beam: 0, dir: 1, left: 0, hot: 0, two: false, len: [0, 0], hitT: 0, near: 0, pulseCd: 0, humT: 0, deadT: -1, drop: 0 }; }
  e.group = new THREE.Group();
  e.body = mat(BODY_COL[type], 0.55, 0.5); e.body.map = armorTex();
  e.parts = BUILD[def.model || type](e.group, e.body);
  e.group.scale.setScalar(def.scale || 1);
  e.group.position.set(e.x, e.y, e.z); e.group.rotation.y = e.yaw;

  G.scene.add(e.group); G.enemies.push(e);
  if (o.warp) {
    e.spawnT = 0.6; e.alert = true; e.group.scale.setScalar(0.01);
    FX.ring(x, e.y + 0.1, z, def.radius * 3.5, 1, 0.4, 0.9, 0.6);
    FX.burst(x, e.y + def.height / 2, z, 16, 4, 2, 0.6, 1.8, 0.2, 0.5, 0);
    A.play('warp', { x, z });
  }
  return e;
}

export function alertEnemy(e, spread = true) {
  if (e.alert || e.dead || e.def.static) return;
  e.alert = true;
  A.play('alert', { x: e.x, z: e.z, vol: 0.7 });
  if (!spread) return;
  for (const o of G.enemies) {
    if (o.alert || o.dead || o.def.static) continue;
    if ((o.x - e.x) ** 2 + (o.z - e.z) ** 2 < 14 * 14 && Math.abs(o.y - e.y) < 5) alertEnemy(o, false);
  }
}
// Gunfire wakes anything within r metres.
export function noise(x, z, r) {
  for (const e of G.enemies) {
    if (e.alert || e.dead || e.def.static) continue;
    if ((e.x - x) ** 2 + (e.z - z) ** 2 < r * r) alertEnemy(e, false);
  }
}

function steer(e, tx, tz, speed, dt, k = 8) {
  let dx = tx - e.x, dz = tz - e.z;
  const d = Math.hypot(dx, dz) || 1;
  e.vx = damp(e.vx, dx / d * speed, k, dt); e.vz = damp(e.vz, dz / d * speed, k, dt);
}
function stop(e, dt, k = 8) { e.vx = damp(e.vx, 0, k, dt); e.vz = damp(e.vz, 0, k, dt); }
// Walk the path field toward the player. Returns false when there is no path.
function chase(e, speed, dt) {
  const L = G.level, P = G.player, fly = !!e.def.fly;
  const w = L.waypoint(fly ? L.flowFly : L.flow, e.x, e.z, fly, wp);
  if (w) { steer(e, w[0], w[1], speed, dt); return true; }
  steer(e, P.x, P.z, speed, dt);
  return false;
}
function face(e, dx, dz, dt, k = 9) { e.yaw += angDiff(e.yaw, yawTo(dx, dz)) * Math.min(1, dt * k); }
function integrate(e, dt) {
  const L = G.level;
  e.bumped = L.move(e, e.vx * dt, e.vz * dt, 0.5);
  if (e.def.fly) {
    const f = L.floorAt(e.x, e.z), cx = Math.floor(e.x / 2), cz = Math.floor(e.z / 2);
    const top = L.inb(cx, cz) ? L.ceil[L.i(cx, cz)] : 4;
    const want = clamp(Math.max(f, G.player.y) + 2.0 + Math.sin(e.phase * 0.7) * 0.35, f + 0.6, top - 1.1);
    e.y = damp(e.y, want, 2.5, dt);
  } else {
    const g = L.ground(e, 0.5);
    if (e.y <= g) { e.y = g; e.vy = 0; } else { e.vy -= L.gravityAt(e.x, e.z) * dt; e.y = Math.max(g, e.y + e.vy * dt); }
  }
}
// kind: ebolt (trooper), dbolt (drone), rocket (Hauler), wbolt (Warden, `ang` fans it out), tbolt (turret: flies where the barrels point)
function shoot(e, y, kind, lead, err, ang = 0) {
  const P = G.player, c = e.def.glow;
  const speed = kind === 'dbolt' ? 26 : kind === 'rocket' ? 13 : kind === 'tbolt' ? 30 : kind === 'wbolt' ? 19 : 22;
  const sx = e.x - Math.sin(e.yaw) * (e.radius + 0.2), sz = e.z - Math.cos(e.yaw) * (e.radius + 0.2), sy = e.y + y;
  const d0 = Math.hypot(P.x - sx, P.z - sz), tt = d0 / speed * lead;
  let dx = P.x + P.vx * tt - sx, dy = P.y + (kind === 'rocket' ? 0.4 : 1.15) - sy, dz = P.z + P.vz * tt - sz;
  const d = Math.hypot(dx, dy, dz) || 1;
  if (kind === 'tbolt') { const pt = e.parts.head.rotation.x, cp = Math.cos(pt); dx = -Math.sin(e.yaw) * cp * d; dy = Math.sin(pt) * d; dz = -Math.cos(e.yaw) * cp * d; }
  if (ang) { const cs = Math.cos(ang), sn = Math.sin(ang), rx = dx * cs - dz * sn; dz = dx * sn + dz * cs; dx = rx; }
  dx = dx / d + (Math.random() - 0.5) * err; dy = dy / d + (Math.random() - 0.5) * err; dz = dz / d + (Math.random() - 0.5) * err;
  const n = Math.hypot(dx, dy, dz);
  if (kind === 'rocket') spawnProjectile({ x: sx, y: sy, z: sz, dx: dx / n, dy: dy / n, dz: dz / n, speed, r: 0.22, dmg: 0, team: 'e', col: [1, 0.35, 0.15], splash: 3.4, splashDmg: 24 });
  else spawnProjectile({ x: sx, y: sy, z: sz, dx: dx / n, dy: dy / n, dz: dz / n, speed, r: kind === 'dbolt' || kind === 'tbolt' ? 0.1 : kind === 'wbolt' ? 0.16 : 0.12, dmg: kind === 'wbolt' ? 10 : kind === 'ebolt' ? 7 : 6, team: 'e', col: c });
  FX.flash(sx, sy, sz, c[0], c[1], c[2], 12, 0.1);
  A.play(kind, { x: e.x, z: e.z });
}

const AI = {
  skitter(e, dt, dist, dx, dz) {
    const P = G.player;
    if (e.los && dist < 5) steer(e, P.x + Math.sin(e.phase * 3) * 0.8, P.z + Math.cos(e.phase * 3) * 0.8, e.def.speed * 1.1, dt, 6);
    else chase(e, e.def.speed, dt);
    face(e, e.vx, e.vz, dt);
    e.cd -= dt;
    if (dist < 1.35 && Math.abs(P.y - e.y) < 1.4 && e.cd <= 0) {
      e.cd = 0.75; damagePlayer(8, e.x, e.z); A.play('bite', { x: e.x, z: e.z });
      e.vx -= dx / dist * 4; e.vz -= dz / dist * 4;
    }
  },
  drone(e, dt, dist, dx, dz) {
    const P = G.player;
    if (e.los && dist < 26) {
      e.strafeT -= dt;
      if (e.strafeT <= 0 || e.bumped) { e.strafeT = 1.5 + Math.random() * 2; e.strafe = -e.strafe; }
      const nx = dx / dist, nz = dz / dist, radial = dist > 12 ? 1 : dist < 7 ? -1 : 0;
      steer(e, e.x + (-nz * e.strafe + nx * radial) * 4, e.z + (nx * e.strafe + nz * radial) * 4, e.def.speed, dt, 3);
      face(e, dx, dz, dt);
      e.cd -= dt;
      if (e.cd <= 0) { e.cd = 1.3 + Math.random() * 0.8; shoot(e, 0.3, 'dbolt', 0.55, 0.035); }
    } else { chase(e, e.def.speed, dt); face(e, e.vx, e.vz, dt); }
  },
  trooper(e, dt, dist, dx, dz) {
    if (e.los && dist < 26) {
      e.strafeT -= dt;
      if (e.strafeT <= 0 || e.bumped) { e.strafeT = 1 + Math.random() * 1.6; e.strafe = Math.random() < 0.3 ? 0 : -Math.sign(e.strafe || 1); }
      const nx = dx / dist, nz = dz / dist, radial = dist > 15 ? 1 : dist < 5 ? -1 : 0;
      if (e.burst > 0) stop(e, dt);
      else steer(e, e.x + (-nz * e.strafe + nx * radial) * 4, e.z + (nx * e.strafe + nz * radial) * 4, 2.3, dt, 5);
      face(e, dx, dz, dt, 12);
      e.cd -= dt;
      if (e.cd <= 0 && e.burst === 0) { e.burst = 3; e.burstT = 0.38; e.cd = 2.0 + Math.random() * 1.0; }
      if (e.burst > 0) {
        e.burstT -= dt;
        if (e.burstT <= 0) { shoot(e, 1.25, 'ebolt', 0, 0.045); e.burst--; e.burstT = 0.15; }
      }
    } else { e.burst = 0; chase(e, e.def.speed, dt); face(e, e.vx, e.vz, dt); }
    const hot = e.burst > 0 ? 6 : 2.5;
    e.parts.visor.material.color.setRGB(hot, hot * 0.35, hot * 0.16);
  },
  hauler(e, dt, dist, dx, dz) {
    const P = G.player, fast = e.enraged ? 1.35 : 1;
    e.t -= dt;
    if (e.state === 'walk') {
      if (dist > 3) chase(e, e.def.speed * fast, dt); else stop(e, dt);
      face(e, dx, dz, dt, 4);
      if (e.t <= 0) {
        if (dist < 7.5) { e.state = 'windSlam'; e.t = 0.85; A.play('wind', { x: e.x, z: e.z }); }
        else if (e.los && Math.random() < 0.55) { e.state = 'volley'; e.t = 0.5; e.shots = e.enraged ? 5 : 3; }
        else if (e.los) { e.state = 'windCharge'; e.t = 0.8; A.play('roar', { x: e.x, z: e.z }); }
        else e.t = 0.6;
      }
    } else if (e.state === 'windSlam') {
      stop(e, dt); e.anim = e.t > 0.12 ? damp(e.anim, 1, 8, dt) : damp(e.anim, 0.22, 32, dt);      // arms up, then down hard as the slam lands
      if (e.t <= 0) {
        FX.ring(e.x, e.y + 0.12, e.z, 9, 2.4, 1.0, 0.3, 0.45); FX.burst(e.x, e.y + 0.3, e.z, 40, 9, 2, 1, 0.4, 0.3, 0.5, 8);
        A.play('slam', { x: e.x, z: e.z }); G.shake = Math.min(1.2, G.shake + 0.8);
        if (dist < 8.5 && P.grounded && Math.abs(P.y - e.y) < 1.3) { damagePlayer(28, e.x, e.z); P.vy = 5.5; P.grounded = false; P.vx += dx / dist * 9; P.vz += dz / dist * 9; }
        e.state = 'walk'; e.t = (e.enraged ? 1.6 : 2.4) + Math.random();
      }
    } else if (e.state === 'volley') {
      stop(e, dt); face(e, dx, dz, dt, 6);
      if (e.t <= 0) {
        if (e.shots > 0) { shoot(e, 3.2, 'rocket', 0.5, 0.07); e.shots--; e.t = 0.3; }
        else { e.state = 'walk'; e.t = (e.enraged ? 1.4 : 2.2) + Math.random(); }
      }
    } else if (e.state === 'windCharge') {
      stop(e, dt); face(e, dx, dz, dt, 7); e.anim = damp(e.anim, -1, 8, dt);
      if (e.t <= 0) { e.state = 'charge'; e.t = 1.4; e.cx = dx / dist; e.cz = dz / dist; }
    } else if (e.state === 'charge') {
      e.vx = e.cx * 11 * fast; e.vz = e.cz * 11 * fast; e.anim = damp(e.anim, 0.6, 10, dt);
      if (dist < 2.4 && Math.abs(P.y - e.y) < 2.5) {
        damagePlayer(32, e.x, e.z); P.vx += e.cx * 14; P.vz += e.cz * 14; P.vy = 4; P.grounded = false;
        e.state = 'walk'; e.t = 1.6;
      } else if (e.bumped && e.t < 1.25) {
        e.state = 'stagger'; e.t = 1.3; G.shake = Math.min(1.2, G.shake + 0.5); A.play('slam', { x: e.x, z: e.z, vol: 0.6 });
        FX.burst(e.x + e.cx * 1.4, e.y + 1.5, e.z + e.cz * 1.4, 24, 6, 1.5, 1.2, 0.8, 0.25, 0.5, 9);
      } else if (e.t <= 0) { e.state = 'walk'; e.t = 1.2; }
    } else if (e.state === 'stagger') {
      stop(e, dt, 12); e.anim = damp(e.anim, 0.5, 6, dt);
      if (e.t <= 0) { e.state = 'walk'; e.t = 1; }
    }
    if (e.state === 'walk' || e.state === 'volley') e.anim = damp(e.anim, 0, 6, dt);
    if (!e.enraged && e.hp < e.maxHp * 0.5) { e.enraged = true; if (G.onBossHalf) G.onBossHalf(e); }
    const k = e.state === 'windCharge' || e.state === 'charge' ? 5 : e.state === 'stagger' ? 1 : 2.6;
    e.parts.core.material.color.setRGB(k, k * 0.72, k * 0.28);
  },
};

// Sentry turret: cannot move, turns slowly, fires a four-bolt burst straight down its barrels after a warning tone.
AI.turret = (e, dt, dist, dx, dz) => {
  const P = G.player, p = e.parts;
  if (e.los && dist < 36) {
    const diff = angDiff(e.yaw, yawTo(dx, dz));
    e.yaw += clamp(diff, -1.5 * dt, 1.5 * dt);
    p.head.rotation.x = damp(p.head.rotation.x, Math.atan2(P.y + 1.1 - (e.y + 1.12), dist), 6, dt);
    e.cd -= dt;
    if (e.burst > 0) {
      e.burstT -= dt;
      if (e.burstT <= 0) { shoot(e, 1.08, 'tbolt', 0, 0.02); e.burst--; e.burstT = 0.11; if (!e.burst) e.cd = 1.9 + Math.random() * 0.7; }
    } else if (e.wind > 0) {
      e.wind -= dt;
      if (e.wind <= 0) { e.burst = 4; e.burstT = 0; }
    } else if (e.cd <= 0 && Math.abs(diff) < 0.16) { e.wind = 0.55; A.play('lock', { x: e.x, z: e.z }); }
  } else { e.wind = 0; e.burst = 0; e.yaw += dt * 0.5; p.head.rotation.x = damp(p.head.rotation.x, 0, 3, dt); }
  const k = e.wind > 0 || e.burst > 0 ? 6 : 2;
  p.eye.material.color.setRGB(k, k * 0.75, k * 0.2);
};
// Warden: a walking shield. Slow to turn, so the way in is round the back, a blast, or a rail slug.
AI.warden = (e, dt, dist, dx, dz) => {
  const P = G.player;
  if (e.shieldDown > 0) {
    e.shieldDown -= dt;
    if (e.shieldDown <= 0) { e.shield = e.maxShield; A.play('shieldUp', { x: e.x, z: e.z }); }
  }
  e.t -= dt;
  if (e.state === 'stagger') { stop(e, dt, 12); if (e.t <= 0) { e.state = 'walk'; e.t = 0.6; } }
  else if (e.state === 'bash') {
    stop(e, dt); face(e, dx, dz, dt, 3);
    if (e.t <= 0) {
      const ahead = -(Math.sin(e.yaw) * dx + Math.cos(e.yaw) * dz) / dist > 0.3;
      FX.ring(e.x - Math.sin(e.yaw) * 1.2, e.y + 1.2, e.z - Math.cos(e.yaw) * 1.2, 2.6, 0.5, 1.2, 2, 0.3); A.play('bash', { x: e.x, z: e.z });
      if (dist < 3.4 * (e.def.scale || 1) && Math.abs(P.y - e.y) < 2.2 && ahead) { damagePlayer(22, e.x, e.z); P.vx += dx / dist * 11; P.vz += dz / dist * 11; P.vy = 3; P.grounded = false; }
      e.state = 'walk'; e.t = 1.1;
    }
  } else if (e.state === 'aim') {
    stop(e, dt); face(e, dx, dz, dt, 4);
    if (e.t <= 0) {
      for (const a of e.def.mini ? [-0.24, -0.12, 0, 0.12, 0.24] : [-0.13, 0, 0.13]) shoot(e, 1.1 * (e.def.scale || 1), 'wbolt', 0.3, 0.02, a);
      e.state = 'walk'; e.t = (e.def.mini ? 1.5 : 1.9) + Math.random() * 0.8;
    }
  } else {
    if (dist > 5.5 || !e.los) chase(e, e.def.speed, dt); else stop(e, dt);
    face(e, dx, dz, dt, 2.6);
    if (e.t <= 0) {
      if (dist < 2.9 * (e.def.scale || 1)) { e.state = 'bash'; e.t = 0.5; A.play('wind', { x: e.x, z: e.z, vol: 0.5 }); }
      else if (e.los && dist < 28) { e.state = 'aim'; e.t = 0.45; }
      else e.t = 0.4;
    }
  }
  const hot = e.state === 'aim' ? 6 : e.state === 'bash' ? 4 : 2.2, c = e.def.glow;
  e.parts.visor.material.color.setRGB(hot * c[0], hot * c[1], hot * c[2]);
};
AI.custodian = AI.warden;

// ANVIL, the foundry mind. It stands still and works through a list of attacks, harder at each third of its health:
//   fan    the shutters open, the core charges, then volleys of bolts in a fan. The core is exposed throughout.
//   strike marks on the floor round the player, each hit from above a moment later. Shutters closed.
//   sweep  a cutting beam just above the floor turns once round the room (two beams in the last phase). Jump it or
//          stand behind a pillar or a crate. The shutters are open while it runs.
//   pulse  anyone inside the inner ring for more than a moment is thrown back out.
// Losing a stack staggers it open for a few seconds.
const MIND_Y = 5.46, BEAM_Y = 0.47, BEAM_R0 = 2.8;        // head height, beam height and where the beam leaves the plinth (the model is drawn at 1.3)
const MIND_LIST = [null, ['fan', 'strike'], ['fan', 'sweep', 'strike'], ['sweep', 'fan', 'strike', 'fan']];
function mindBolt(e, ang) {
  const P = G.player, c = e.def.glow, fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), speed = 21;
  const sx = e.x + fx * 2.75, sy = e.y + MIND_Y, sz = e.z + fz * 2.75;
  const tt = Math.hypot(P.x - sx, P.z - sz) / speed * 0.35;
  let dx = P.x + P.vx * tt - sx, dz = P.z + P.vz * tt - sz; const dy = P.y + 1.1 - sy;
  const cs = Math.cos(ang), sn = Math.sin(ang), rx = dx * cs - dz * sn; dz = dx * sn + dz * cs; dx = rx;
  const n = Math.hypot(dx, dy, dz) || 1;
  spawnProjectile({ x: sx, y: sy, z: sz, dx: dx / n, dy: dy / n, dz: dz / n, speed, r: 0.17, dmg: 9, team: 'e', col: c });
}
function mindIdle(e, t) { e.state = 'idle'; e.t = t; e.m.want = 0; e.m.left = 0; e.m.hot = 0; }
AI.mind = (e, dt, dist, dx, dz) => {
  const P = G.player, m = e.m, L = G.level;
  const ph = Math.max(m.ph, e.hp > e.maxHp * 0.66 ? 1 : e.hp > e.maxHp * 0.33 ? 2 : 3);
  e.yaw += clamp(angDiff(e.yaw, yawTo(dx, dz)), -1.4 * dt, 1.4 * dt);
  e.t -= dt; m.hitT -= dt; m.pulseCd -= dt;
  if (e.state === 'walk') { mindIdle(e, 1.5); m.marks.length = 0; }   // after a redeploy: start the list again from rest
  if (ph > m.ph) {                                          // a stack has burnt out
    m.ph = ph; m.left = 0; m.hot = 0; m.want = 1; e.state = 'stagger'; e.t = 3.8; m.marks.length = 0;
    const sg = e.parts.stacks[ph - 2].g, a = sg.rotation.y, x = e.x + Math.sin(a) * 2.1, z = e.z + Math.cos(a) * 2.1;
    FX.explosionFx(x, e.y + 2.6, z, 3.2, 1, 0.6, 0.25); FX.burst(x, e.y + 2.6, z, 50, 9, 2, 1.1, 0.4, 0.3, 0.7, 9);
    A.play('explode', { x: e.x, z: e.z, vol: 1.5 }); A.play('shieldBreak', { x: e.x, z: e.z, vol: 1.6 }); G.shake = Math.min(1.2, G.shake + 0.9);
    if (G.onBossPhase) G.onBossPhase(e, ph);
  }
  // strikes already called fall whatever else it is doing
  for (let k = m.marks.length - 1; k >= 0; k--) {
    const q = m.marks[k]; q.t -= dt;
    if (q.t <= 0) { m.marks.splice(k, 1); FX.tracer(q.x, 15, q.z, q.x, 0, q.z, 3, 1.4, 0.6, 0.28, 0.22); explode(q.x, 0.5, q.z, 3.5, 30, false); }
  }
  if (e.state === 'idle') {
    // too close for too long: throw them back
    m.near = dist < 6.5 ? m.near + dt : 0;
    if (m.near > 0.45 && m.pulseCd <= 0) { e.state = 'pulse'; e.t = 0.7; A.play('wind', { x: e.x, z: e.z }); FX.ring(e.x, e.y + 0.1, e.z, 7.5, 2.2, 0.5, 0.2, 0.7); }
    else if (e.t <= 0) {
      const list = MIND_LIST[ph], a = list[m.n++ % list.length];
      if (a === 'fan') { e.state = 'fanCharge'; e.t = 0.9; m.want = 1; m.shots = 2 + ph; A.play('mindOpen', { x: e.x, z: e.z }); }
      else if (a === 'strike') { e.state = 'strike'; e.t = 0.35; m.shots = 3 + ph; A.play('lock', { x: e.x, z: e.z, vol: 1.4 }); }
      else {
        e.state = 'sweepWarn'; e.t = 1.15; m.want = 1; m.two = ph >= 3; m.dir = -m.dir;
        m.beam = yawTo(dx, dz) - m.dir * (m.two ? 1.35 : 1.9); m.left = Math.PI * 2 + (m.two ? 0 : 0.7); m.hot = 0;
        A.play('mindOpen', { x: e.x, z: e.z }); A.play('alarm', { x: e.x, z: e.z, vol: 0.8 });
      }
    }
  } else if (e.state === 'pulse') {
    if (e.t <= 0) {
      FX.ring(e.x, e.y + 0.15, e.z, 9, 2.6, 1.0, 0.3, 0.4); FX.burst(e.x, e.y + 0.5, e.z, 40, 10, 2, 0.9, 0.3, 0.3, 0.5, 6);
      A.play('slam', { x: e.x, z: e.z }); G.shake = Math.min(1.2, G.shake + 0.6);
      if (dist < 7.6) { damagePlayer(20, e.x, e.z); P.vx += dx / dist * 15; P.vz += dz / dist * 15; P.vy = 4.5; P.grounded = false; }
      m.pulseCd = 2.5; m.near = 0; mindIdle(e, 0.9);
    }
  } else if (e.state === 'fanCharge') {
    if (e.t <= 0) { e.state = 'fan'; e.t = 0; }
  } else if (e.state === 'fan') {
    if (e.t <= 0) {
      if (m.shots > 0) {
        const n = ph === 1 ? 5 : 7, w = ph === 1 ? 0.11 : 0.1, off = (m.shots % 2) * w * 0.5 * (ph > 1 ? 1 : 0);
        for (let k = 0; k < n; k++) mindBolt(e, (k - (n - 1) / 2) * w + off);
        FX.flash(e.x - Math.sin(e.yaw) * 2.75, e.y + MIND_Y, e.z - Math.cos(e.yaw) * 2.75, 1, 0.5, 0.2, 40, 0.14);
        A.play('mbolt', { x: e.x, z: e.z, vol: 1.3 }); m.shots--; e.t = 0.6;
      } else { e.state = 'vent'; e.t = 1.5; }
    }
  } else if (e.state === 'strike') {
    if (e.t <= 0) {
      if (m.shots > 0) {
        const lead = 0.5 + Math.random() * 0.5, sp = m.shots % 2 ? 0.8 : 3.2;
        let x = P.x + P.vx * lead + (Math.random() - 0.5) * sp, z = P.z + P.vz * lead + (Math.random() - 0.5) * sp;
        const cx = Math.floor(x / 2), cz = Math.floor(z / 2);
        if (!L.inb(cx, cz) || L.solid[L.i(cx, cz)]) { x = P.x; z = P.z; }
        m.marks.push({ x, z, t: 1.25 });
        FX.ring(x, 0.06, z, 3.3, 2.4, 0.45, 0.15, 1.25); FX.ring(x, 0.06, z, 1.1, 2.4, 0.45, 0.15, 1.25); FX.tracer(x, 15, z, x, 0, z, 2.2, 0.35, 0.12, 0.02, 1.25);
        A.play('mark', { x, z, vol: 1.2 }); m.shots--; e.t = 0.3;
      } else mindIdle(e, 2.3 - ph * 0.35);
    }
  } else if (e.state === 'sweepWarn') {
    if (e.t <= 0) { e.state = 'sweep'; m.hot = 1; m.humT = 0; }
  } else if (e.state === 'sweep') {
    const w = (m.two ? 1.5 : 1.3) * dt * m.dir;
    m.beam += w; m.left -= Math.abs(w);
    m.humT -= dt; if (m.humT <= 0) { m.humT = 0.5; A.play('beam', { x: e.x, z: e.z, vol: 1.2 }); }
    // did a beam pass over the player's bearing this frame, low enough and with nothing in between?
    const bear = yawTo(dx, dz), margin = Math.asin(Math.min(1, 0.5 / dist)), low = P.y - L.floorAt(P.x, P.z) < 0.72;
    for (let b = 0; b < (m.two ? 2 : 1); b++) {
      const rel = angDiff(m.beam + b * Math.PI, bear) * m.dir;        // how far ahead of the beam the player is, in the way it turns
      if (rel > margin || rel < -Math.abs(w) - margin || m.hitT > 0 || !low || dist > m.len[b] + 0.3 || P.dead) continue;
      damagePlayer(24, e.x, e.z); m.hitT = 0.8; P.vx += dx / dist * 5; P.vz += dz / dist * 5;
      FX.burst(P.x, P.y + 0.5, P.z, 14, 5, 2, 0.9, 0.3, 0.2, 0.4, 6);
    }
    if (m.left <= 0) { m.hot = 0; e.state = 'vent'; e.t = 1.3; }
  } else if (e.state === 'vent') {
    if (Math.random() < dt * 14) { const a = Math.random() * 6.28; FX.spark(e.x + Math.cos(a) * 2, e.y + MIND_Y + 1.6, e.z + Math.sin(a) * 2, Math.cos(a) * 1.5, 2 + Math.random() * 2, Math.sin(a) * 1.5, 0.8, 0.5, 0.8, 0.8, 0.9); }
    if (e.t <= 0) mindIdle(e, 2.2 - ph * 0.4);
  } else if (e.state === 'stagger') {
    if (Math.random() < dt * 22) { const a = Math.random() * 6.28; FX.spark(e.x + Math.cos(a) * 2.2, e.y + 2 + Math.random() * 5, e.z + Math.sin(a) * 2.2, Math.cos(a) * 3, 3 * Math.random(), Math.sin(a) * 3, 0.5, 0.28, 2.4, 1.2, 0.4, 6); }
    if (e.t <= 0) mindIdle(e, 1.0);
  } else mindIdle(e, 1);
  // how far each beam reaches before a pillar, a crate or a wall stops it
  if (e.state === 'sweep' || e.state === 'sweepWarn') for (let b = 0; b < 2; b++) {
    const a = m.beam + b * Math.PI, bx = -Math.sin(a), bz = -Math.cos(a);
    m.len[b] = BEAM_R0 + L.raycast(e.x + bx * BEAM_R0, e.y + BEAM_Y, e.z + bz * BEAM_R0, bx, 0, bz, 60, 0.2).t;
  }
};
// What is left of the mind when it dies: it stays where it stood, dark, as a thing to walk round.
G.wreck = (e) => {
  const def = e.def, m = e.m;
  m.deadT = 0; m.marks.length = 0; m.hot = 0; m.left = 0; e.state = 'dead';
  e.type = 'wreck'; e.def = DEFS.wreck; e.hp = 1e9; e.alert = false; e.flash = 0; e.body.emissive.setScalar(0);
  A.play('mindDie', { x: e.x, z: e.z, vol: 1.6 }); G.shake = 1.2;
  if (G.onEnemyKilled) G.onEnemyKilled({ type: 'mind', def, x: e.x, y: e.y, z: e.z });
};

function animate(e, dt, moving) {
  const p = e.parts, sp = Math.hypot(e.vx, e.vz);
  e.phase += dt * (1.5 + sp * 1.6);
  if (e.type === 'skitter') p.legs.forEach((l, k) => { l.rotation.x = Math.sin(e.phase * 2.2 + k * 2.1) * 0.6 * Math.min(1, sp / 2); });
  else if (e.type === 'drone') { p.ring.rotation.z += dt * 5; e.group.rotation.z = clamp(-(e.vx * Math.cos(e.yaw) - e.vz * Math.sin(e.yaw)) * 0.05, -0.4, 0.4); }
  else if (e.type === 'trooper') { const a = Math.sin(e.phase * 1.3) * 0.55 * Math.min(1, sp / 2); p.legs[0].rotation.x = a; p.legs[1].rotation.x = -a; }
  else if (e.type === 'hauler') {
    const a = Math.sin(e.phase * 0.8) * 0.35 * Math.min(1, sp / 1.5); p.legs[0].rotation.x = a; p.legs[1].rotation.x = -a;
    // e.anim above 0 lifts the arms forward and overhead (the wind-up for a slam, or held out as a ram in a charge); below 0 draws them back
    const sw = e.anim > 0 ? e.anim * 2.5 : e.anim * 0.7;
    p.arms[0].rotation.x = sw - a * 0.6; p.arms[1].rotation.x = sw + a * 0.6;
    e.group.rotation.x = e.state === 'charge' ? -0.18 : 0;
  } else if (p.shield) {
    const a = Math.sin(e.phase * 1.1) * 0.45 * Math.min(1, sp / 1.5); p.legs[0].rotation.x = a; p.legs[1].rotation.x = -a;
    e.shieldFlash = Math.max(0, e.shieldFlash - dt * 5);
    const up = e.shield > 0 || (e.shieldDown > 0 && e.shieldDown < 0.8 && Math.sin(G.time * 40) > 0);
    p.shield.visible = p.grid.visible = up;
    p.shield.material.opacity = 0.45 + e.shieldFlash * 0.55; p.grid.material.opacity = 0.1 + e.shieldFlash * 0.5; p.shield.material.map.offset.y = G.time * 0.12;
    e.group.rotation.x = toward(e.group.rotation.x, e.state === 'stagger' ? 0.25 : e.state === 'bash' ? -0.2 : 0, dt * 2);
  } else if (p.petals) animateMind(e, dt);
  else if (e.type === 'node') { p.ring.rotation.x += dt * 1.5; p.ring.rotation.y += dt * 2.1; const k = 1.5 + Math.sin(G.time * 4 + e.phase) * 0.35; p.orb.material.color.setRGB(k * 0.55, k * 0.48, k); }
}

function animateMind(e, dt) {
  const p = e.parts, m = e.m, t = G.time, c = e.def.glow;
  p.base.rotation.y = -e.yaw;                               // plinth, stacks and beams do not turn with the head
  if (m.deadT >= 0) {
    // dying: a few seconds of fires and failing light, then the head drops and everything goes dark
    const d0 = m.deadT; m.deadT += dt; const d = m.deadT;
    if (d < 3) {
      m.drop -= dt;
      if (m.drop <= 0) {
        m.drop = 0.22 + Math.random() * 0.2;
        const a = Math.random() * 6.28, y = 1.3 + Math.random() * 6;
        FX.explosionFx(e.x + Math.cos(a) * 2.1, e.y + y, e.z + Math.sin(a) * 2.1, 1.8, 1, 0.55, 0.2); A.play('explode', { x: e.x, z: e.z, vol: 0.7 });
        G.shake = Math.min(1.2, G.shake + 0.25);
      }
      const k = Math.random() < 0.5 ? 3 : 0.2; p.core.material.color.setRGB(k, k * 0.6, k * 0.3); p.iris.material.color.setRGB(k, k * 0.4, k * 0.1);
      p.petals.forEach((q, i) => { q.rotation.y = -1.9 * (0.5 + 0.5 * Math.sin(t * 23 + i * 1.7)); });
      p.ringLit.color.setRGB(k * 0.6, k * 0.25, k * 0.08);
    }
    if (d0 < 3 && d >= 3) {
      FX.explosionFx(e.x, e.y + MIND_Y, e.z, 6, 1, 0.7, 0.35); FX.burst(e.x, e.y + MIND_Y, e.z, 140, 14, 2, 1, 0.4, 0.5, 0.9, 9); FX.flash(e.x, e.y + MIND_Y, e.z, 1, 0.6, 0.3, 400, 0.9);
      A.play('explode', { x: e.x, z: e.z, vol: 1.6 }); A.play('slam', { x: e.x, z: e.z, vol: 1.4 }); G.shake = 1.2;
      if (G.debris) G.debris({ def: DEFS.mind, radius: 3, x: e.x, y: e.y, z: e.z, body: e.body });
      p.core.material.color.setRGB(0.02, 0.02, 0.025); p.iris.material.color.setRGB(0.03, 0.02, 0.02); p.ringLit.color.setRGB(0.03, 0.02, 0.02);
      for (const s of p.stacks) { s.g.visible = false; }
      p.petals.forEach((q, i) => { q.rotation.y = -[0.5, 1.7, 0.2, 1.1, 1.9, 0.8][i]; });
    }
    if (d >= 3) {
      p.head.rotation.x = damp(p.head.rotation.x, -0.42, 2.2, dt); p.head.rotation.z = damp(p.head.rotation.z, 0.12, 2.2, dt);
      p.rings.forEach((r, i) => { r.tg.rotation.x = damp(r.tg.rotation.x, i ? -1.05 : 0.9, 1.2, dt); r.g.position.y = damp(r.g.position.y, i ? 3.5 : 3.9, 1.2, dt); });
      // a wisp of smoke and the odd spark for as long as anyone is looking
      if (Math.random() < dt * 5) FX.spark(e.x + (Math.random() - 0.5) * 2, e.y + 6.5 + Math.random(), e.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 0.4, 0.8 + Math.random(), (Math.random() - 0.5) * 0.4, 2.2, 0.9, 0.12, 0.12, 0.13);
      if (Math.random() < dt * 0.9) FX.burst(e.x + (Math.random() - 0.5) * 4, e.y + 2 + Math.random() * 4.5, e.z + (Math.random() - 0.5) * 4, 8, 4, 2.2, 1.3, 0.5, 0.14, 0.4, 9);
    }
    for (const b of p.beams) b.g.visible = false;
    return;
  }
  const awake = e.alert ? 1 : 0, st = e.state;
  m.open = damp(m.open, m.want, m.want ? 7 : 5, dt);
  p.petals.forEach((q, i) => { q.rotation.y = -1.9 * clamp(m.open * 1.15 - i * 0.03, 0, 1) - (st === 'stagger' ? Math.sin(t * 19 + i * 2) * 0.12 : 0); });
  // the core: dull behind closed shutters, white hot while it charges or fires
  const hot = st === 'fanCharge' ? 2.2 + (1 - Math.max(0, e.t) / 0.9) * 3 : st === 'fan' ? 4.6 : st === 'sweep' ? 4 + Math.sin(t * 30) * 0.6 : st === 'sweepWarn' ? 2.6 : st === 'stagger' ? 1.2 + Math.random() * 2.4 : st === 'vent' ? 1.6 : 0.5 + awake * 0.5;
  p.core.material.color.setRGB(hot * c[0], hot * 0.62, hot * 0.34); p.iris.material.color.setRGB(hot * 0.9, hot * 0.4, hot * 0.12);
  const rk = (0.5 + awake * 1.3) * (0.85 + 0.15 * Math.sin(t * 5)) * (st === 'pulse' ? 2.4 : 1);
  p.ringLit.color.setRGB(rk * c[0], rk * c[1], rk * c[2]);
  p.rings.forEach((r, i) => { r.g.rotation.y += dt * (i ? -0.5 : 0.75) * (0.35 + awake * (0.65 + (m.ph - 1) * 0.5)) * (st === 'stagger' ? 0.2 : 1); r.tg.rotation.x = r.tilt + Math.sin(t * 0.7 + i * 2) * 0.06; });
  p.head.rotation.z = st === 'stagger' ? Math.sin(t * 27) * 0.035 : 0;
  p.stacks.forEach((s, i) => {
    const gone = i < m.ph - 1, k = gone ? 0.03 : (1.2 + awake * 1.2) * (0.8 + 0.2 * Math.sin(t * 6 + i * 2.1));
    s.lit.color.setRGB(k * c[0], k * c[1], k * c[2]);
    if (gone && s.g.rotation.z === 0) { s.g.rotation.z = 0.16 + i * 0.05; s.g.rotation.x = -0.1; s.g.position.y = 0.9; }   // burnt out: knocked askew and dark
  });
  const on = st === 'sweep' || st === 'sweepWarn';
  p.beams.forEach((b, i) => {
    b.g.visible = on && (i === 0 || m.two);
    if (!b.g.visible) return;
    b.g.rotation.y = m.beam + i * Math.PI;
    const len = Math.max(0.1, m.len[i] - BEAM_R0), w = m.hot ? 0.11 + Math.sin(t * 60) * 0.015 : 0.025;
    b.thread.scale.set(w, w, len); b.glow.scale.set(m.hot ? 0.5 : 0.1, m.hot ? 0.3 : 0.06, len);
    if (m.hot && Math.random() < dt * 40) { const a = m.beam + i * Math.PI, R = m.len[i]; FX.spark(e.x - Math.sin(a) * R, e.y + BEAM_Y, e.z - Math.cos(a) * R, (Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5, 0.35, 0.2, 2.4, 1.3, 0.5, 8); }
  });
  p.beamMat.color.setRGB(m.hot ? 3 : 1.4, m.hot ? 1.9 : 0.35, m.hot ? 1.1 : 0.12); p.beamMat.opacity = m.hot ? 1 : 0.55 + 0.35 * Math.sin(t * 22);
  p.sheath.opacity = m.hot ? 0.34 : 0.1;
  // the weak point is wherever the open eye is looking
  const S = e.def.spheres[2]; S.x = -Math.sin(e.yaw) * 1.45; S.z = -Math.cos(e.yaw) * 1.45;
}

export function updateEnemies(dt) {
  const P = G.player, L = G.level;
  G.flowT = (G.flowT || 0) - dt;
  if (G.flowT <= 0) { G.flowT = 0.25; L.flood(L.flow, P.x, P.z, false); L.flood(L.flowFly, P.x, P.z, true); }
  let alertN = 0;
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (e.flash > 0) { e.flash = Math.max(0, e.flash - dt * 9); e.body.emissive.setScalar(e.flash * 0.9); }
    if (e.spawnT > 0) {
      e.spawnT -= dt;
      e.group.scale.setScalar(clamp(1 - e.spawnT / 0.6, 0.01, 1) * (e.def.scale || 1));
      e.group.position.set(e.x, e.y, e.z);
      continue;
    }
    if (e.def.static) { animate(e, dt); continue; }
    const dx = P.x - e.x, dz = P.z - e.z, dist = Math.hypot(dx, dz) || 0.001;
    e.losT -= dt;
    if (e.losT <= 0) {
      e.losT = 0.2 + Math.random() * 0.1;
      e.los = !P.dead && dist < 70 && L.los(e.x, e.y + e.def.eye, e.z, P.x, P.y + 1.3, P.z);
      if (!e.alert && e.los && dist < e.def.sight) alertEnemy(e);
    }
    if (e.reel > 0) { e.reel -= dt; stop(e, dt, 3); if (e.alert) alertN++; }      // kicked: it slides back and takes a moment to gather itself
    else if (e.alert && !P.dead) { AI[e.type](e, dt, dist, dx, dz); alertN++; }
    else { stop(e, dt); e.burst = 0; e.wind = 0; }
    if (!e.def.fixed) integrate(e, dt);
    animate(e, dt);
    e.group.position.set(e.x, e.y, e.z); e.group.rotation.y = e.yaw;
  }
  // keep bodies from stacking on each other or on the player
  const list = G.enemies;
  for (let a = 0; a < list.length; a++) {
    const e = list[a];
    if (e.dead || e.spawnT > 0) continue;
    for (let b = a + 1; b < list.length; b++) {
      const o = list[b];
      if (o.dead || o.spawnT > 0 || (e.def.static && o.def.static)) continue;
      if (Math.abs(e.y - o.y) > 2.2) continue;
      const dx = o.x - e.x, dz = o.z - e.z, r = e.radius + o.radius, d2 = dx * dx + dz * dz;
      if (d2 >= r * r || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), push = (r - d) / d;
      const we = rooted(e) ? 0 : rooted(o) ? 1 : 0.5;
      const wo = rooted(o) ? 0 : rooted(e) ? 1 : 0.5;
      if (we) L.move(e, -dx * push * we, -dz * push * we, 0.5);
      if (wo) L.move(o, dx * push * wo, dz * push * wo, 0.5);
    }
    if (e.def.fly) continue;
    const dx = P.x - e.x, dz = P.z - e.z, r = e.radius + P.radius, d2 = dx * dx + dz * dz;
    if (d2 < r * r && d2 > 1e-6 && Math.abs(P.y - e.y) < e.height) {
      const d = Math.sqrt(d2), push = (r - d) / d;
      if (rooted(e)) L.move(P, dx * push, dz * push); else L.move(e, -dx * push, -dz * push, 0.5);
    }
  }
  for (let k = list.length - 1; k >= 0; k--) if (list[k].dead) list.splice(k, 1);
  G.alertCount = alertN;
}

export function clearEnemies() {
  for (const e of G.enemies) if (!e.dead) { G.scene.remove(e.group); scrap(e); }
  G.enemies.length = 0;
}
G.alertEnemy = alertEnemy;
G.noise = noise;
