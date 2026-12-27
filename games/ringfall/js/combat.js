// combat.js — damage rules, explosions, projectiles, and "which enemy does this ray hit".
import * as THREE from '../vendor/three.module.min.js';
import { G } from './state.js';
import { A } from './audio.js';
import * as FX from './fx.js';

// ---- ray against enemy hit spheres -------------------------------------------
const rayHit = { e: null, t: 0, crit: false };
export function rayEnemies(ox, oy, oz, dx, dy, dz, maxT) {
  rayHit.e = null; rayHit.t = maxT; rayHit.crit = false;
  for (const e of G.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    for (const s of e.def.spheres) {
      const cx = ox - e.x - (s.x || 0), cy = oy - (e.y + s.y), cz = oz - e.z - (s.z || 0);
      const b = cx * dx + cy * dy + cz * dz, c = cx * cx + cy * cy + cz * cz - s.r * s.r;
      const disc = b * b - c;
      if (disc < 0) continue;
      let t = -b - Math.sqrt(disc);
      if (t < 0) { if (c < 0) t = 0; else continue; }
      // the weak point wins a near tie so that aiming at it is rewarded
      if (t < rayHit.t - (s.crit ? -0.15 : 0)) { rayHit.e = e; rayHit.t = t; rayHit.crit = !!s.crit; }
    }
  }
  return rayHit;
}

// Every enemy the ray passes through (the Railer does not stop at the first one). Nearest first.
export function rayEnemiesAll(ox, oy, oz, dx, dy, dz, maxT) {
  const out = [];
  for (const e of G.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    let best = -1, crit = false;
    for (const s of e.def.spheres) {
      const cx = ox - e.x - (s.x || 0), cy = oy - (e.y + s.y), cz = oz - e.z - (s.z || 0);
      const b = cx * dx + cy * dy + cz * dz, c = cx * cx + cy * cy + cz * cz - s.r * s.r;
      const disc = b * b - c;
      if (disc < 0) continue;
      let t = -b - Math.sqrt(disc);
      if (t < 0) { if (c < 0) t = 0; else continue; }
      if (t > maxT) continue;
      if (best < 0 || t < best) best = t;
      if (s.crit) crit = true;
    }
    if (best >= 0) out.push({ e, t: best, crit });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ---- damage ----------------------------------------------------------------------
let blockT = 0;
// kind: 'bullet', 'blast' (explosions wrap round a shield) or 'pierce' (the Railer ignores shields).
// (dx, dz) is the direction the shot was travelling.
export function damageEnemy(e, dmg, crit = false, dx = 0, dz = 0, kind = 'bullet') {
  if (e.dead) return;
  if (e.shield > 0 && kind !== 'pierce') {
    const dl = Math.hypot(dx, dz) || 1;
    const frontal = kind === 'blast' || (dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / dl > 0.34;
    if (frontal) {
      e.shield -= dmg * (kind === 'blast' ? 1.5 : 1); e.shieldFlash = 1;
      if (!e.alert) G.alertEnemy(e);
      if (e.shield <= 0) {
        e.shield = 0; e.shieldDown = 6; e.state = 'stagger'; e.t = 1.3;
        FX.burst(e.x, e.y + 1.3, e.z, 30, 7, 0.6, 1.4, 2.4, 0.2, 0.5, 2); A.play('shieldBreak', { x: e.x, z: e.z, vol: 1.5 });
      } else A.play('block', { x: e.x, z: e.z });
      G.hud.hitMarker('block');
      if (kind !== 'blast') return;
      dmg *= 0.35; crit = false;
    }
  }
  // Armour (the foundry mind with its shutters closed) turns most of a hit away, and there is no weak point to find.
  let armoured = false;
  if (e.def.armor && !(e.m && e.m.open > 0.5)) { armoured = true; crit = false; dmg *= kind === 'pierce' ? 0.6 : kind === 'blast' ? 0.5 : e.def.armor; }
  e.hp -= dmg * (crit ? 2 : 1);
  e.flash = armoured ? 0.3 : 1;
  if (!e.def.static) {
    if (!e.alert) G.alertEnemy(e);
    if (!e.def.boss && !e.def.fixed) { const k = e.def.heavy ? 0.5 : 2.2; e.vx += dx * k; e.vz += dz * k; }
  }
  G.hud.hitMarker(armoured ? 'block' : crit);
  if (armoured) { if (Math.abs(G.time - blockT) > 0.09) { blockT = G.time; A.play('block', { x: e.x, z: e.z, vol: 1.6 }); } }
  else A.play(crit ? 'crit' : 'hit');
  if (e.hp <= 0) killEnemy(e);
}
// Each machine's meshes are welded for it alone, so free them when it goes.
export function scrap(e) {
  e.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  if (e.body) e.body.dispose();
}
export function killEnemy(e) {
  if (e.dead) return;
  if (e.def.wreck && G.wreck) { G.wreck(e); return; }   // the mind does not vanish: it dies where it stands
  e.dead = true;
  G.scene.remove(e.group); scrap(e);
  const c = e.def.glow, y = e.y + e.def.spheres[0].y;
  FX.burst(e.x, y, e.z, e.def.boss ? 140 : 26, e.def.boss ? 14 : 7, c[0] * 2, c[1] * 2, c[2] * 2, e.def.boss ? 0.5 : 0.24, 0.7, 9);
  FX.burst(e.x, y, e.z, e.def.boss ? 60 : 12, 4, 0.5, 0.5, 0.5, 0.35, 0.9, 5);
  FX.flash(e.x, y, e.z, c[0], c[1], c[2], e.def.boss ? 300 : 50, e.def.boss ? 0.8 : 0.25);
  A.play(e.def.boss ? 'explode' : 'kill', { x: e.x, z: e.z });
  if (G.debris) G.debris(e);
  if (G.onEnemyKilled) G.onEnemyKilled(e);
}
// How much of the listed damage the player takes at each difficulty setting.
export const DIFFICULTY = { easy: 0.55, normal: 1, hard: 1.5 };
export function damagePlayer(dmg, sx, sz) {
  const P = G.player;
  if (P.dead || G.god || G.state !== 'play') return;
  dmg *= DIFFICULTY[G.settings.diff] ?? 1;
  P.sinceHurt = 0; G.stats.hurt += dmg;
  const s = Math.min(P.shield, dmg);
  if (s > 0) { P.shield -= s; dmg -= s; if (P.shield <= 0) A.play('shieldBreak'); }
  if (dmg > 0) P.hp -= dmg;
  G.shake = Math.min(1, G.shake + 0.25 + dmg * 0.02);
  G.hud.hurt(dmg > 0, sx, sz);
  A.play('hurt');
  if (P.hp <= 0) { P.hp = 0; P.dead = true; A.play('dead'); if (G.onPlayerDead) G.onPlayerDead(); }
}
// Blast damage with linear falloff. Player-made blasts hurt the player much less.
export function explode(x, y, z, radius, dmg, byPlayer) {
  FX.explosionFx(x, y, z, radius);
  A.play('explode', { x, z, vol: 1.4 });
  const P = G.player;
  const pd = Math.hypot(P.x - x, P.y + 0.9 - y, P.z - z);
  G.shake = Math.min(1.2, G.shake + Math.max(0, 0.9 - pd / 18));
  if (pd < radius) damagePlayer(dmg * (1 - pd / radius) * (byPlayer ? 0.3 : 1), x, z);
  for (const e of G.enemies.slice()) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - x, e.y + e.def.spheres[0].y - y, e.z - z) - e.radius;
    if (d >= radius) continue;
    const k = 1 - Math.max(0, d) / radius, dd = Math.hypot(e.x - x, e.z - z) || 1;
    damageEnemy(e, dmg * k * (byPlayer ? 1 : 0.5), false, (e.x - x) / dd * 2, (e.z - z) / dd * 2, 'blast');
  }
}

// ---- projectiles -----------------------------------------------------------------
const pool = [];
export function initProjectiles(scene) {
  const g = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 64; i++) {
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    m.visible = false; scene.add(m);
    pool.push({ on: false, m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.1, dmg: 0, team: 'e', splash: 0, splashDmg: 0, life: 0, col: [1, 1, 1], sx: 0, sz: 0 });
  }
}
export function clearProjectiles() { for (const p of pool) { p.on = false; p.m.visible = false; } }
// o: {x,y,z, dx,dy,dz (unit), speed, r, dmg, team, col:[r,g,b], splash, splashDmg}
export function spawnProjectile(o) {
  const p = pool.find((q) => !q.on);
  if (!p) return;
  p.on = true; p.x = p.sx = o.x; p.y = o.y; p.z = p.sz = o.z;
  p.vx = o.dx * o.speed; p.vy = o.dy * o.speed; p.vz = o.dz * o.speed;
  p.r = o.r; p.dmg = o.dmg; p.team = o.team; p.col = o.col; p.splash = o.splash || 0; p.splashDmg = o.splashDmg || 0; p.life = 6;
  p.m.material.color.setRGB(o.col[0] * 3, o.col[1] * 3, o.col[2] * 3);
  p.m.scale.setScalar(o.r); p.m.position.set(p.x, p.y, p.z); p.m.visible = true;
}
function endProjectile(p, nx = 0, ny = 1, nz = 0) {
  p.on = false; p.m.visible = false;
  if (p.splash) explode(p.x, p.y, p.z, p.splash, p.splashDmg, p.team === 'p');
  else FX.impact(p.x, p.y, p.z, nx, ny, nz, p.col[0] * 2, p.col[1] * 2, p.col[2] * 2, 5);
}
export function updateProjectiles(dt) {
  const L = G.level, P = G.player;
  for (const p of pool) {
    if (!p.on) continue;
    p.life -= dt;
    if (p.life <= 0) { endProjectile(p); continue; }
    const speed = Math.hypot(p.vx, p.vy, p.vz), steps = Math.max(1, Math.ceil(speed * dt / 0.3)), h = dt / steps;
    for (let s = 0; s < steps && p.on; s++) {
      p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
      if (L.pointSolid(p.x, p.y, p.z)) { p.x -= p.vx * h; p.y -= p.vy * h; p.z -= p.vz * h; endProjectile(p, -p.vx / speed, 0.3, -p.vz / speed); break; }
      if (p.team === 'e') {
        const dx = p.x - P.x, dz = p.z - P.z, rr = P.radius + p.r;
        if (!P.dead && dx * dx + dz * dz < rr * rr && p.y > P.y - 0.1 && p.y < P.y + P.height + 0.1) {
          if (!p.splash) damagePlayer(p.dmg, p.sx, p.sz);
          endProjectile(p);
        }
      } else {
        for (const e of G.enemies) {
          if (e.dead || e.spawnT > 0) continue;
          let touched = false;
          for (const sp of e.def.spheres) {
            const rr = sp.r + p.r;
            if ((p.x - e.x - (sp.x || 0)) ** 2 + (p.y - e.y - sp.y) ** 2 + (p.z - e.z - (sp.z || 0)) ** 2 < rr * rr) { touched = true; break; }
          }
          if (!touched) continue;
          damageEnemy(e, p.dmg, false, p.vx / speed, p.vz / speed);
          endProjectile(p);
          break;
        }
      }
    }
    if (p.on) {
      p.m.position.set(p.x, p.y, p.z);
      FX.spark(p.x, p.y, p.z, (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.25, p.r * 2.4, p.col[0] * 1.5, p.col[1] * 1.5, p.col[2] * 1.5);
    }
  }
}
