// level.js — the world as a grid of 2 m cells, each with a floor and ceiling height.
// Holds collision, ray tests, enemy path fields and the Mission 1 layout (Mission 2 is in level2.js).
// No rendering code here, so this file also runs in Node for the layout checks.
import { clamp } from './util.js';

export const CS = 2; // cell size in metres
// VOID = open space you fall into. SKY = outdoors: no ceiling, low gravity, no air.
export const F = { CRATE: 1, BLOCK: 2, HAZARD: 4, WINDOW: 8, PLANT: 16, VOID: 32, SKY: 64 };
export const DEEP = -40;          // "floor" height of a void cell
export const GRAVITY = 20, LOW_GRAVITY = 6.5;
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Level {
  constructor(w, h) {
    this.w = w; this.h = h;
    const n = w * h;
    this.floor = new Float32Array(n);
    this.ceil = new Float32Array(n);
    this.solid = new Uint8Array(n).fill(1);
    this.zone = new Uint8Array(n);
    this.flags = new Uint8Array(n);
    this.doorAt = new Int16Array(n).fill(-1);
    this.roof = new Float32Array(n);            // outside height of a building, 0 = not drawn from outside
    this.flow = new Int32Array(n).fill(-1);     // steps to the player for walkers
    this.flowFly = new Int32Array(n).fill(-1);  // same for flyers
    this.queue = new Int32Array(n);
    this.doors = []; this.lamps = []; this.spawns = []; this.pickups = [];
    this.triggers = []; this.decor = []; this.jumps = [];
    this.start = { x: 0, z: 0, yaw: 0 };
    this.name = ''; this.sky = null; this.vista = null;
    this.hit = { hit: false, t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
  }

  // ---- building -------------------------------------------------------
  i(x, z) { return z * this.w + x; }
  inb(x, z) { return x >= 0 && z >= 0 && x < this.w && z < this.h; }
  each(x0, z0, x1, z1, fn) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) fn(this.i(x, z), x, z);
  }
  carve(x0, z0, x1, z1, o = {}) {
    this.each(x0, z0, x1, z1, (i) => {
      this.solid[i] = 0; this.floor[i] = o.floor ?? 0; this.ceil[i] = o.ceil ?? 4;
      this.zone[i] = o.zone ?? 0; this.flags[i] = o.flags ?? 0;
    });
  }
  raise(x0, z0, x1, z1, h, flags = 0) {
    this.each(x0, z0, x1, z1, (i) => { this.floor[i] = h; this.flags[i] |= flags; });
  }
  wall(x0, z0, x1, z1) {
    this.each(x0, z0, x1, z1, (i) => { this.solid[i] = 1; this.flags[i] = 0; });
  }
  // Open space: nothing to stand on, nothing drawn.
  space(x0, z0, x1, z1, zone = 0) {
    this.each(x0, z0, x1, z1, (i) => {
      this.solid[i] = 0; this.floor[i] = DEEP; this.ceil[i] = 60; this.zone[i] = zone; this.flags[i] = F.VOID | F.SKY;
    });
  }
  // A piece of outer hull to walk on.
  deck(x0, z0, x1, z1, o = {}) {
    this.each(x0, z0, x1, z1, (i) => {
      this.solid[i] = 0; this.floor[i] = o.floor ?? 0; this.ceil[i] = 60; this.zone[i] = o.zone ?? 0; this.flags[i] = F.SKY | (o.flags ?? 0);
    });
  }
  // A solid block that is drawn from outside as a building `h` metres tall. Rooms are carved into it afterwards.
  building(x0, z0, x1, z1, h) {
    this.each(x0, z0, x1, z1, (i) => { this.solid[i] = 1; this.flags[i] = 0; this.roof[i] = h; });
  }
  door(cells, axis, o = {}) {
    const n = cells.length;
    const d = {
      id: this.doors.length, cells: cells.map(([x, z]) => this.i(x, z)), axis, n,
      key: o.key || null, locked: !!o.locked, open: 0, moving: false,
      neg: o.neg || '', pos: o.pos || '',
      x: cells.reduce((s, c) => s + c[0] + 0.5, 0) / n * CS,
      z: cells.reduce((s, c) => s + c[1] + 0.5, 0) / n * CS,
    };
    for (const [x, z] of cells) {
      this.carve(x, z, x, z, { ceil: 2.9, zone: o.zone ?? 1 });
      this.doorAt[this.i(x, z)] = d.id;
    }
    this.doors.push(d);
    return d;
  }

  // ---- queries (world units) -------------------------------------------
  floorAt(wx, wz) {
    const x = Math.floor(wx / CS), z = Math.floor(wz / CS);
    return this.inb(x, z) ? this.floor[this.i(x, z)] : 0;
  }
  flagsAt(wx, wz) {
    const x = Math.floor(wx / CS), z = Math.floor(wz / CS);
    return this.inb(x, z) ? this.flags[this.i(x, z)] : 0;
  }
  gravityAt(wx, wz) { return this.flagsAt(wx, wz) & F.SKY ? LOW_GRAVITY : GRAVITY; }
  // Can a body with feet at y and this height stand in / pass into the cell?
  // `avoid` is a mask of cell flags this body refuses to enter (machines stay out of the slag).
  blocked(cx, cz, y, h, step, avoid = 0) {
    if (cx < 0 || cz < 0 || cx >= this.w || cz >= this.h) return true;
    const i = cz * this.w + cx;
    if (this.solid[i] || (this.flags[i] & (F.BLOCK | avoid))) return true;
    const d = this.doorAt[i];
    if (d >= 0 && this.doors[d].open < 0.7) return true;
    if (this.floor[i] > y + step) return true;
    if (this.ceil[i] < y + h - 0.02) return true;
    return false;
  }
  // Move a circle (e.x, e.z, e.radius) and push it out of anything solid. Returns true on contact.
  move(e, dx, dz, step = 0.45) {
    const r = e.radius, ox = e.x, oz = e.z;
    e.x += dx; e.z += dz;
    let touched = false;
    for (let it = 0; it < 2; it++) {
      const x0 = Math.floor((e.x - r) / CS), x1 = Math.floor((e.x + r) / CS);
      const z0 = Math.floor((e.z - r) / CS), z1 = Math.floor((e.z + r) / CS);
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
        if (!this.blocked(cx, cz, e.y, e.height, step, e.avoid)) continue;
        const px = clamp(e.x, cx * CS, cx * CS + CS), pz = clamp(e.z, cz * CS, cz * CS + CS);
        const ddx = e.x - px, ddz = e.z - pz, d2 = ddx * ddx + ddz * ddz;
        if (d2 >= r * r) continue;
        touched = true;
        if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; e.x += ddx * k; e.z += ddz * k; }
        else { e.x = ox; e.z = oz; }
      }
    }
    return touched;
  }
  // Highest floor under the body's footprint.
  ground(e, step = 0.45) {
    const r = e.radius * 0.9;
    const x0 = Math.floor((e.x - r) / CS), x1 = Math.floor((e.x + r) / CS);
    const z0 = Math.floor((e.z - r) / CS), z1 = Math.floor((e.z + r) / CS);
    let g = -Infinity;
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      if (this.blocked(cx, cz, e.y, e.height, step, e.avoid)) continue;
      const px = clamp(e.x, cx * CS, cx * CS + CS), pz = clamp(e.z, cz * CS, cz * CS + CS);
      const ddx = e.x - px, ddz = e.z - pz;
      if (ddx * ddx + ddz * ddz >= r * r) continue;
      const f = this.floor[cz * this.w + cx];
      if (f > g) g = f;
    }
    return g === -Infinity ? e.y : g;
  }
  // Lowest ceiling over the body's footprint.
  ceilOver(e) {
    const r = e.radius * 0.9;
    const x0 = Math.floor((e.x - r) / CS), x1 = Math.floor((e.x + r) / CS);
    const z0 = Math.floor((e.z - r) / CS), z1 = Math.floor((e.z + r) / CS);
    let c = Infinity;
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      if (!this.inb(cx, cz)) continue;
      const i = cz * this.w + cx;
      if (!this.solid[i] && this.ceil[i] < c) c = this.ceil[i];
    }
    return c;
  }
  pointSolid(x, y, z) {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    if (cx < 0 || cz < 0 || cx >= this.w || cz >= this.h) return true;
    const i = cz * this.w + cx;
    if (this.solid[i]) return true;
    if (y < this.floor[i] || y > this.ceil[i]) return true;
    const d = this.doorAt[i];
    if (d >= 0 && this.doors[d].open < 0.7) return true;
    if ((this.flags[i] & F.BLOCK) && y < 3.6) return true;
    return false;
  }
  // March a ray through the world. The result object is reused, so read it straight away.
  raycast(ox, oy, oz, dx, dy, dz, max, step = 0.12) {
    const H = this.hit;
    let t = 0;
    while (t < max) {
      t = Math.min(max, t + step);
      if (!this.pointSolid(ox + dx * t, oy + dy * t, oz + dz * t)) continue;
      let lo = t - step, hi = t;
      for (let k = 0; k < 6; k++) {
        const m = (lo + hi) / 2;
        if (this.pointSolid(ox + dx * m, oy + dy * m, oz + dz * m)) hi = m; else lo = m;
      }
      const ax = ox + dx * lo, az = oz + dz * lo, bx = ox + dx * hi, bz = oz + dz * hi;
      const cax = Math.floor(ax / CS), cbx = Math.floor(bx / CS);
      const caz = Math.floor(az / CS), cbz = Math.floor(bz / CS);
      H.nx = H.ny = H.nz = 0;
      if (cax !== cbx) H.nx = Math.sign(cax - cbx);
      else if (caz !== cbz) H.nz = Math.sign(caz - cbz);
      else H.ny = dy < 0 ? 1 : -1;
      H.hit = true; H.t = lo; H.x = ax; H.y = oy + dy * lo; H.z = az;
      return H;
    }
    H.hit = false; H.t = max; H.x = ox + dx * max; H.y = oy + dy * max; H.z = oz + dz * max;
    return H;
  }
  // Clear line of sight between two points?
  los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.01) return true;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d, 0.35).hit;
  }

  // ---- path fields ------------------------------------------------------
  // Breadth-first flood from a world position. field[i] = steps to reach it, -1 = cannot.
  flood(field, wx, wz, fly, openLocked = false) {
    const { w, h, queue: q } = this;
    field.fill(-1);
    const sx = Math.floor(wx / CS), sz = Math.floor(wz / CS);
    if (!this.inb(sx, sz)) return;
    let head = 0, tail = 0;
    const s = this.i(sx, sz);
    field[s] = 0; q[tail++] = s;
    while (head < tail) {
      const c = q[head++], x = c % w, z = (c / w) | 0, d = field[c] + 1;
      for (const [ax, az] of DIR4) {
        const nx = x + ax, nz = z + az;
        if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        const n = nz * w + nx;
        if (field[n] >= 0 || this.solid[n] || (this.flags[n] & F.BLOCK)) continue;
        const dr = this.doorAt[n];
        if (dr >= 0 && !openLocked && (this.doors[dr].locked || this.doors[dr].key)) {
          if (this.doors[dr].open < 0.7) continue;
        }
        if (this.ceil[n] - this.floor[n] < 1.3) continue;
        if (!fly) {
          if (this.flags[n] & (F.HAZARD | F.VOID)) continue;
          // the walker goes from n to c: small step up, or a drop
          if (c !== s && (this.floor[c] - this.floor[n] > 0.55 || this.floor[n] - this.floor[c] > 3.2)) continue;
        }
        field[n] = d; q[tail++] = n;
      }
    }
  }
  // Next cell centre to walk to on the way to the player, or null.
  waypoint(field, wx, wz, fly, out) {
    const { w } = this;
    const x = Math.floor(wx / CS), z = Math.floor(wz / CS);
    if (!this.inb(x, z)) return null;
    const here = field[z * w + x];
    if (here < 0) return null;
    if (here <= 1) return null; // close: caller steers straight at the target
    let best = here, bx = -1, bz = -1;
    const f0 = this.floor[z * w + x];
    for (const [ax, az] of DIR8) {
      const nx = x + ax, nz = z + az;
      if (!this.inb(nx, nz)) continue;
      const v = field[nz * w + nx];
      if (v < 0 || v >= best) continue;
      if (ax && az) { // no corner cutting, and never diagonally past a ledge
        const a = z * w + nx, b = nz * w + x;
        if (field[a] < 0 || field[b] < 0) continue;
        if (!fly && (Math.abs(this.floor[a] - f0) > 0.55 || Math.abs(this.floor[b] - f0) > 0.55)) continue;
      }
      if (!fly && this.floor[nz * w + nx] - f0 > 0.55) continue;
      best = v; bx = nx; bz = nz;
    }
    if (bx < 0) return null;
    out[0] = (bx + 0.5) * CS; out[1] = (bz + 0.5) * CS;
    return out;
  }
}

// Short-hands the layout files use. Positions are in cells; they are stored in metres.
const soften = (hex, k = 0.55) => { const m = (v) => Math.round(v + (255 - v) * k); return (m(hex >> 16) << 16) | (m((hex >> 8) & 255) << 8) | m(hex & 255); };
export function tools(L) {
  return {
    // Lamps are close to white (build 0.6): a room's colour comes from its small accent lights, not from tinted light.
    lamp: (cx, cz, y, color, power, fixture = 'hang') => L.lamps.push({ x: cx * CS, y, z: cz * CS, color: soften(color), power, fixture }),
    sp: (type, cx, cz, group = null, o = null) => L.spawns.push({ type, x: cx * CS, z: cz * CS, group, o }),
    pk: (type, cx, cz) => L.pickups.push({ type, x: cx * CS, z: cz * CS }),
    crate: (x0, z0, x1 = x0, z1 = z0, h = 1.2) => L.raise(x0, z0, x1, z1, h, F.CRATE),
    trig: (id, x0, z0, x1, z1, repeat = false) => L.triggers.push({ id, x0, z0, x1, z1, repeat }),
  };
}

// ---- Mission 1: Cold Dock ------------------------------------------------
// Coordinates below are in cells (x east, z south). 1 cell = 2 m.
export function buildMission1() {
  const L = new Level(64, 64);
  const { lamp, sp, pk, crate, trig } = tools(L);
  const WHITE = 0xd4ecff, WARM = 0xffe2b0, PINK = 0xff6fd0, GREEN = 0x9dffb8, VIOLET = 0xa98bff, ORANGE = 0xff8a3a;
  L.name = 'Cold Dock';
  L.sky = { stars: 'west', cx: 8, cz: 96, planet: { x: -640, y: 70, z: -200, r: 110 }, bg: 0x030b0d };
  L.vista = { x: 31.5, y: 2.3, z: 104.5, yaw: 1.55, pitch: 0.12 };

  // Dock 7: tall hangar, open to space on the west side, the dropship parked on the pad.
  L.carve(4, 40, 17, 55, { ceil: 9, zone: 0 });
  L.each(3, 42, 3, 53, (i) => { L.flags[i] |= F.WINDOW; });
  L.each(7, 47, 10, 48, (i) => { L.flags[i] |= F.BLOCK; });
  crate(14, 42, 15, 42); crate(15, 43); crate(15, 42, 15, 42, 2.4);
  crate(12, 53, 13, 53); crate(13, 54, 13, 54, 2.4); crate(16, 52);
  crate(5, 41, 6, 41); crate(5, 54); crate(10, 54, 10, 55);
  lamp(8, 44, 5.6, WHITE, 1); lamp(14.5, 44, 5.6, WHITE, 1);
  lamp(8, 52, 5.6, WHITE, 1); lamp(14.5, 52, 5.6, WHITE, 1);
  L.decor.push({ kind: 'ship', x: 17, z: 96 }, { kind: 'window', x: 8, z0: 84, z1: 108, y0: 1, y1: 6.5 }, { kind: 'padMarks', x: 18, z: 96 });
  for (const [x0, z0, x1, z1, y] of [[38, 94.5, 51, 94.5, 3.0], [58.6, 72, 58.6, 84, 3.0], [70, 97.4, 83, 97.4, 3.0], [98.5, 62, 98.5, 78, 3.2]]) L.decor.push({ kind: 'pipe', x0, z0, x1, z1, y });
  L.start = { x: 25, z: 96, yaw: -Math.PI / 2 };
  sp('skitter', 16.5, 40.6, 'dock'); sp('skitter', 12.5, 40.6, 'dock'); sp('skitter', 16.5, 55.4, 'dock');
  pk('hp', 16.5, 54.5);
  trig('dock', 14, 45, 17, 50);

  // Corridor and the Security checkpoint (hub).
  L.door([[18, 47], [18, 48]], 'x', { neg: 'SECURITY', pos: 'DOCK 7' });
  L.carve(19, 47, 25, 48, { ceil: 3.2, zone: 1 });
  lamp(22, 48, 3.0, WARM, 0.6, 'ceil');
  L.carve(26, 43, 33, 52, { ceil: 4.6, zone: 1 });
  crate(29, 46, 29, 46, 1.1); crate(29, 49, 29, 49, 1.1); crate(32, 43); crate(27, 52);
  lamp(28.5, 45.5, 4.3, WARM, 0.9, 'ceil'); lamp(31.5, 50.5, 4.3, WARM, 0.9, 'ceil');
  sp('trooper', 31.5, 45.5); sp('trooper', 31.5, 50.5); sp('skitter', 27.5, 51);
  pk('w5', 32.5, 48); pk('rounds', 32.5, 46); pk('hp', 27.5, 44.5);            // the Hornet: the first gun you find
  trig('security', 26, 46, 27, 49);

  // North: corridor, a vent with a hidden store room, then Hydroponics.
  L.door([[29, 42], [30, 42]], 'z', { neg: 'SECURITY', pos: 'HYDROPONICS' });
  L.carve(29, 36, 30, 41, { ceil: 3.2, zone: 1 });
  lamp(30, 39, 3.0, WARM, 0.6, 'ceil');
  pk('rounds', 30, 38.8);
  L.carve(26, 39, 28, 39, { ceil: 1.85, zone: 1 });
  L.carve(23, 38, 25, 40, { ceil: 2.8, zone: 1 });
  lamp(24.5, 39.5, 2.6, GREEN, 0.5, 'ceil');
  pk('hpL', 24.5, 39.5); pk('rounds', 23.5, 38.5); pk('rounds', 23.5, 40.5); pk('hp', 25.3, 38.5);
  trig('secret', 23, 38, 25, 40);

  L.carve(21, 18, 38, 35, { ceil: 8, zone: 2 });
  L.raise(21, 18, 38, 21, 3);                                   // upper deck
  for (let z = 22; z <= 31; z++) L.raise(21, z, 22, z, 0.3 * (32 - z)); // stairs up the west wall
  for (const [x, z] of [[24, 29], [32, 29], [24, 24], [32, 24]]) L.raise(x, z, x + 3, z + 1, 0.9, F.PLANT);
  lamp(26, 30, 3.6, PINK, 0.9); lamp(34, 30, 3.6, PINK, 0.9);
  lamp(26, 25, 3.6, PINK, 0.9); lamp(34, 25, 3.6, PINK, 0.9);
  lamp(26, 20, 6.6, GREEN, 0.55); lamp(34, 20, 6.6, GREEN, 0.55);
  sp('drone', 26, 27.5); sp('drone', 34, 27.5); sp('drone', 30, 23);
  sp('skitter', 23.5, 27.5); sp('skitter', 36.5, 27.5); sp('skitter', 30, 31.5);
  sp('trooper', 26.5, 20); sp('trooper', 33.5, 20);
  pk('w1', 30, 27.5); pk('shells', 30, 33); pk('rounds', 37, 33); pk('hp', 23.5, 34.5); pk('shells', 36.5, 22.5); pk('rounds', 23, 33);   // the Breaker
  pk('keyBlue', 37.5, 19.5); pk('hp', 24, 19.5);
  for (const [x, z] of [[24.5, 33], [35.5, 33], [30, 32.5], [30, 26]]) sp('skitter', x, z, 'hydro');
  sp('drone', 26, 23, 'hydro'); sp('drone', 34, 23, 'hydro');
  trig('hydro', 29, 34, 30, 35);

  // East: the blue door, then the Reactor Annex with three coolant regulators.
  L.door([[34, 47], [34, 48]], 'x', { key: 'blue', neg: 'REACTOR ANNEX', pos: 'SECURITY' });
  L.carve(35, 47, 41, 48, { ceil: 3.2, zone: 3 });
  lamp(38, 48, 3.0, VIOLET, 0.6, 'ceil');
  trig('reactorHall', 38, 47, 39, 48);
  L.carve(42, 40, 57, 55, { ceil: 11, zone: 3 });
  L.raise(46, 44, 53, 51, 0.3); L.raise(47, 45, 52, 50, 0.6);  // stepped dais round the core
  L.wall(49, 47, 50, 48);
  for (const [x, z] of [[44, 42], [55, 42], [44, 53], [55, 53]]) L.wall(x, z, x, z);
  crate(43, 45); crate(56, 50); crate(48, 54, 49, 54); crate(51, 41, 52, 41);
  lamp(46, 43, 5.2, VIOLET, 1); lamp(54, 43, 5.2, VIOLET, 1);
  lamp(46, 53, 5.2, VIOLET, 1); lamp(54, 53, 5.2, VIOLET, 1);
  lamp(50, 44.3, 2.6, 0x7fd8ff, 0.9, 'none'); lamp(50, 51.7, 2.6, 0x7fd8ff, 0.9, 'none');
  L.decor.push({ kind: 'core', x: 100, z: 96, h: 11 });
  sp('node', 56.5, 41); sp('node', 56.5, 55); sp('node', 43.3, 55);
  sp('trooper', 52.5, 42.5); sp('trooper', 52.5, 53.5); sp('trooper', 55.5, 47.5);
  sp('drone', 47.5, 42); sp('drone', 47.5, 54); sp('skitter', 45, 47); sp('skitter', 45, 49);
  sp('barrel', 46.5, 41.2); sp('barrel', 53.5, 54.6); sp('barrel', 57.2, 47.5);
  pk('w2', 47.5, 48); pk('cells', 47.5, 46.5); pk('cells', 52.5, 49.5);        // the Arc Carbine
  pk('hp', 43, 41); pk('hpL', 53.5, 48); pk('cells', 50, 52.5); pk('shells', 50, 43.5); pk('rounds', 45, 52.5);
  sp('skitter', 47.5, 41.5, 'node1'); sp('skitter', 52.5, 54.5, 'node1'); sp('skitter', 43.5, 44, 'node1'); sp('drone', 50, 42, 'node1');
  sp('trooper', 43.5, 51.5, 'node2'); sp('trooper', 56.5, 45, 'node2'); sp('drone', 47.5, 54, 'node2'); sp('drone', 53.5, 42, 'node2');
  for (const [x, z] of [[47.5, 41.5], [53.5, 41.5], [47.5, 54.5], [53.5, 54.5]]) sp('skitter', x, z, 'node3');
  sp('trooper', 43.5, 47, 'node3'); sp('trooper', 56.5, 52, 'node3');

  // A vent in the annex's north-east corner, behind the regulator, leads to the quartermaster's cage: the Bulwark.
  L.carve(57, 38, 57, 39, { ceil: 1.85, zone: 3 });
  L.carve(55, 34, 57, 37, { ceil: 2.8, zone: 3 });
  lamp(56.5, 36, 2.6, GREEN, 0.5, 'ceil');
  pk('w6', 56.5, 35.4); pk('belt', 55.5, 34.5); pk('belt', 57.5, 34.5); pk('hpL', 55.5, 37.2);
  trig('secret2', 55, 34, 57, 37);

  // North of the annex: the gate, an armoury alcove, then the Foundry and its Hauler.
  L.door([[49, 39], [50, 39]], 'z', { locked: true, neg: 'REACTOR ANNEX', pos: 'FOUNDRY', zone: 4 });
  L.carve(49, 31, 50, 38, { ceil: 4.2, zone: 4 });  // tall enough for the Hauler to follow you in
  lamp(50, 35, 4.0, ORANGE, 0.6, 'ceil');
  L.carve(51, 34, 53, 36, { ceil: 3, zone: 4 });
  pk('hpL', 52.5, 35.5); pk('belt', 53.5, 34.5); pk('cells', 53.5, 36.5); pk('shells', 52.5, 34.5); pk('rounds', 52.5, 36.5);
  trig('armoury', 49, 33, 50, 36);
  L.carve(41, 10, 58, 30, { ceil: 13, zone: 4 });
  L.each(41, 19, 58, 20, (i) => { L.floor[i] = -0.6; L.flags[i] |= F.HAZARD; });  // slag channel
  for (const x0 of [45, 53]) L.each(x0, 19, x0 + 1, 20, (i) => { L.floor[i] = 0; L.flags[i] &= ~F.HAZARD; }); // bridges
  for (const [x, z] of [[45, 25], [54, 25], [45, 14], [54, 14]]) L.wall(x, z, x, z);
  crate(43, 27, 43, 28); crate(56, 22, 56, 23); crate(48, 16); crate(51, 16); crate(42, 13);
  crate(57, 27, 57, 27, 2.4); crate(49, 24, 50, 24);
  lamp(45.5, 23.5, 6, ORANGE, 1); lamp(54.5, 23.5, 6, ORANGE, 1);
  lamp(45.5, 15.5, 6, ORANGE, 1); lamp(54.5, 15.5, 6, ORANGE, 1);
  lamp(49, 20, 1.2, 0xff5a1e, 1.2, 'none'); lamp(57, 20, 1.2, 0xff5a1e, 1.0, 'none'); lamp(42.5, 20, 1.2, 0xff5a1e, 1.0, 'none');
  L.decor.push({ kind: 'crucibles', x0: 88, x1: 112, z: 40, y: 9 });
  sp('hauler', 50, 13, 'boss');
  for (const [x, z] of [[43.5, 12], [56.5, 12], [43.5, 17], [56.5, 17]]) sp('skitter', x, z, 'bossAdds');
  sp('barrel', 47.5, 22.5); sp('barrel', 53, 22.5); sp('barrel', 44.5, 11); sp('barrel', 55.5, 11);
  pk('hp', 42.5, 29.5); pk('hp', 57.5, 29.5); pk('hpL', 42.5, 10.5); pk('belt', 57.5, 10.5);
  pk('cells', 42.5, 22.5); pk('cells', 57.5, 16.5); pk('shells', 41.5, 16.5); pk('cells', 50, 29); pk('rounds', 57.5, 22.5); pk('rounds', 43.5, 13.5);
  pk('cells', 57.5, 26.5); pk('rounds', 42.5, 26.5);
  trig('foundry', 47, 27, 52, 30);

  // The lift out.
  L.door([[49, 9], [50, 9]], 'z', { key: 'red', neg: 'FOUNDRY', pos: 'LIFT', zone: 5 });
  L.carve(47, 4, 52, 8, { ceil: 5, zone: 5 });
  lamp(50, 6.5, 4.6, WHITE, 0.9, 'ceil');
  L.decor.push({ kind: 'lift', x: 100, z: 12 });
  trig('lift', 49, 5, 50, 6, true);

  return L;
}
