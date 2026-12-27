// player.js — first-person movement: run, jump, dash, stairs, shield regen.
import { G } from './state.js';
import { I } from './input.js';
import { F, CS, GRAVITY } from './level.js';
import { clamp, damp } from './util.js';
import { A } from './audio.js';
import { damagePlayer } from './combat.js';

export const SPEED = 7.2;

export function newPlayer() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
    radius: 0.38, height: 1.75, eye: 1.58,
    hp: 100, maxHp: 100, shield: 50, maxShield: 50, sinceHurt: 99,
    grounded: true, coyote: 0, dashT: 0, dashCd: 0, dashX: 0, dashZ: 0,
    eyeOff: 0, bob: 0, land: 0, hazT: 0, dead: false,
    keys: {}, has: [true, false, false, false, false, false, false], cur: 0,
    ammo: { shells: 0, cells: 0, rockets: 0, slugs: 0, rounds: 0, belt: 0 }, clip: [12, 0, 0, 0, 0, 0, 0], ads: 0, safe: null,
  };
}

export function updatePlayer(dt) {
  const P = G.player, L = G.level;
  if (P.dead) { P.eyeOff = damp(P.eyeOff, -1.1, 3, dt); P.vx = P.vz = 0; return; }

  const s = 0.0022 * G.settings.sens / (G.zoom || 1);        // a zoomed view turns more slowly
  P.yaw -= I.mdx * s;
  P.pitch = clamp(P.pitch - I.mdy * s, -1.5, 1.5);
  if (I.keys.ArrowLeft) P.yaw += 2.4 * dt;
  if (I.keys.ArrowRight) P.yaw -= 2.4 * dt;

  const f = (I.keys.KeyW || I.keys.ArrowUp ? 1 : 0) - (I.keys.KeyS || I.keys.ArrowDown ? 1 : 0);
  const r = (I.keys.KeyD ? 1 : 0) - (I.keys.KeyA ? 1 : 0);
  const sn = Math.sin(P.yaw), cs = Math.cos(P.yaw);
  let wx = -sn * f + cs * r, wz = -cs * f - sn * r;
  const wl = Math.hypot(wx, wz);
  if (wl > 0) { wx /= wl; wz /= wl; }

  P.dashCd -= dt;
  if ((I.pressed.ShiftLeft || I.pressed.ShiftRight) && P.dashCd <= 0) {
    P.dashT = 0.17; P.dashCd = 1.1;
    if (wl > 0) { P.dashX = wx; P.dashZ = wz; } else { P.dashX = -sn; P.dashZ = -cs; }
    A.play('dash');
  }
  if (P.dashT > 0) {
    P.dashT -= dt; P.vx = P.dashX * 19; P.vz = P.dashZ * 19;
    if (P.dashT <= 0) { P.vx = P.dashX * SPEED; P.vz = P.dashZ * SPEED; }
  } else {
    const k = P.grounded ? 14 : 3;
    const sp = SPEED * (1 - 0.4 * P.ads);                     // slower while aiming
    P.vx = damp(P.vx, wx * sp, k, dt); P.vz = damp(P.vz, wz * sp, k, dt);
  }

  P.coyote = P.grounded ? 0.1 : P.coyote - dt;
  // outdoors the pull is a third of normal: jumps are slow and very long
  const grav = L.gravityAt(P.x, P.z);
  if (I.pressed.Space && P.coyote > 0) { P.vy = grav < GRAVITY ? 6.2 : 6.7; P.grounded = false; P.coyote = 0; A.play('jump'); }

  const n = Math.max(1, Math.ceil(Math.hypot(P.vx, P.vz) * dt / 0.25));
  for (let i = 0; i < n; i++) L.move(P, P.vx * dt / n, P.vz * dt / n);

  if (!P.grounded) { P.vy -= grav * dt; P.y += P.vy * dt; }
  const c = L.ceilOver(P);
  if (P.y + P.height > c) { P.y = c - P.height; if (P.vy > 0) P.vy = 0; }
  const g = L.ground(P);
  if (P.y <= g) {
    if (g > P.y) P.eyeOff -= g - P.y;               // stepped up: let the camera catch up smoothly
    if (!P.grounded) { P.land = Math.min(0.3, -P.vy * 0.025); if (P.vy < -7) A.play('land'); }
    P.y = g; P.vy = 0; P.grounded = true;
  } else if (P.grounded) {
    if (P.y - g <= 0.5) { P.eyeOff += P.y - g; P.y = g; }   // walk down a step
    else { P.grounded = false; P.vy = 0; }
  }
  // remember the last solid footing; fall into open space and the suit tether hauls you back to it
  if (P.grounded && !(L.flagsAt(P.x, P.z) & F.VOID)) {
    if (!P.safe) P.safe = { x: 0, y: 0, z: 0 };
    P.safe.x = (Math.floor(P.x / CS) + 0.5) * CS; P.safe.z = (Math.floor(P.z / CS) + 0.5) * CS; P.safe.y = P.y;
  } else if (P.y < -9 && P.safe) {
    P.x = P.safe.x; P.y = P.safe.y; P.z = P.safe.z; P.vx = P.vy = P.vz = 0; P.grounded = true; P.dashT = 0;
    damagePlayer(15, P.x, P.z); A.play('warp'); G.hud.toast('Tether recovery');
  }
  P.eyeOff = clamp(damp(P.eyeOff, 0, 13, dt), -1.2, 1.2);
  P.land = damp(P.land, 0, 9, dt);

  const speed = Math.hypot(P.vx, P.vz);
  if (P.grounded && speed > 1.5) {
    const before = Math.floor(P.bob / Math.PI);
    P.bob += speed * dt * 1.45;
    if (Math.floor(P.bob / Math.PI) !== before) A.play('step');
  }

  P.sinceHurt += dt;
  if (P.sinceHurt > 4 && P.shield < P.maxShield) {
    const was = P.shield;
    P.shield = Math.min(P.maxShield, P.shield + 20 * dt);
    if (was <= 0) A.play('shieldUp');
  }
  if (P.shield > P.maxShield) P.shield = Math.max(P.maxShield, P.shield - 2 * dt); // overcharge bleeds off

  P.hazT -= dt;
  if (P.grounded && (L.flagsAt(P.x, P.z) & F.HAZARD) && P.hazT <= 0) { P.hazT = 0.35; damagePlayer(9, P.x, P.z); }
}
