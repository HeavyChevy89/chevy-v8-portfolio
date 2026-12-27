// level3.js — the layout of Mission 3: Last Shift. Same grid rules as level.js; runs in Node for the layout checks.
// A short mission: the tram stop, one gallery of guards, a lock full of supplies, then the core chamber and ANVIL.
import { Level, F, tools } from './level.js';

// Coordinates are in cells (x east, z south). 1 cell = 2 m.
export function buildMission3() {
  const L = new Level(64, 64);
  const { lamp, sp, pk, crate, trig } = tools(L);
  const STN = 11, GAL = 12, LOCK = 13, CORE = 14, VAULT = 15;
  const WHITE = 0xd4ecff, TEAL = 0x7ff0e0, AMBER = 0xffc070, EMBER = 0xff8a5a, GREEN = 0xa8ffc0;
  const block = (x, z) => { L.flags[L.i(x, z)] |= F.BLOCK; };
  L.name = 'Last Shift';
  L.sky = { bg: 0x020304 };
  L.vista = { x: 56, y: 3.3, z: 62.5, yaw: -0.66, pitch: 0.16 };

  // Hub station: where Mission 2's tram lets you out.
  L.carve(28, 54, 35, 59, { ceil: 5, zone: STN });
  lamp(30, 57, 4.6, WHITE, 0.8, 'ceil'); lamp(34, 57, 4.6, WHITE, 0.8, 'ceil');
  L.decor.push({ kind: 'tramstop', x: 64, z: 119.4 });
  L.start = { x: 64, z: 115.5, yaw: 0 };
  crate(28, 54); crate(35, 54, 35, 55);
  pk('hp', 28.6, 59.4); pk('cells', 35.4, 59.4); pk('belt', 28.6, 56.5); pk('rounds', 35.4, 57.5); pk('shells', 29.6, 54.6);

  // Coolant gallery: the mind's last guard detail.
  L.door([[31, 53], [32, 53]], 'z', { neg: 'HUB STATION', pos: 'COOLANT GALLERY', zone: GAL });
  L.carve(26, 40, 37, 52, { ceil: 6.5, zone: GAL });
  for (const [x, z] of [[28, 43], [35, 43], [28, 49], [35, 49]]) L.wall(x, z, x, z);
  for (const z of [41, 45, 47, 51]) { block(26, z); block(37, z); }
  L.decor.push({ kind: 'tanks', list: [41, 45, 47, 51].flatMap((z) => [[53, z * 2 + 1], [75, z * 2 + 1]]) });
  L.decor.push({ kind: 'pipe', x0: 53, z0: 81, x1: 53, z1: 105, y: 5.2 }, { kind: 'pipe', x0: 75, z0: 81, x1: 75, z1: 105, y: 5.2 });
  crate(29, 50); crate(33, 47, 33, 47, 2.4); crate(33, 48); crate(30, 44, 30, 45); crate(34, 41);
  lamp(29.5, 50.5, 5.2, TEAL, 0.9); lamp(34.5, 50.5, 5.2, TEAL, 0.9); lamp(29.5, 42, 5.2, TEAL, 0.9); lamp(34.5, 42, 5.2, TEAL, 0.9); lamp(32, 46.5, 5.2, TEAL, 0.8);
  sp('trooper', 29.5, 46.5); sp('trooper', 34.5, 45.5); sp('trooper', 32, 42); sp('warden', 32, 44.5, null, { yaw: Math.PI });
  sp('drone', 27.5, 43); sp('drone', 36.5, 48); sp('turret', 36.4, 40.6);
  for (const [x, z] of [[27.5, 50.5], [36.5, 51.5], [29.5, 41.5], [33.5, 51.5]]) sp('skitter', x, z, 'gal');
  pk('hp', 27.6, 52.4); pk('hp', 36.4, 44); pk('cells', 27.6, 40.6); pk('shells', 36.4, 52.4); pk('slugs', 31, 46.5); pk('belt', 27.6, 46.5);
  trig('gallery', 30, 50, 33, 52);
  // Between two coolant tanks on the west wall, a service crawlway leads to a sealed store: both heavy guns again,
  // for anyone who missed them on the way here.
  L.carve(24, 43, 25, 43, { ceil: 1.85, zone: GAL });
  L.carve(20, 41, 23, 45, { ceil: 2.8, zone: GAL });
  lamp(22, 43.5, 2.6, TEAL, 0.5, 'ceil');
  pk('w6', 21.5, 42); pk('w3', 21.5, 45); pk('belt', 20.6, 43.5); pk('rockets', 23, 45.4); pk('hpL', 23, 41.6);
  trig('secret', 20, 41, 23, 45);

  // Core lock: everything you can carry, and the last checkpoint before the door.
  L.door([[31, 39], [32, 39]], 'z', { neg: 'COOLANT GALLERY', pos: 'CORE LOCK', zone: LOCK });
  L.carve(30, 35, 33, 38, { ceil: 3.6, zone: LOCK });
  lamp(32, 37, 3.4, AMBER, 0.7, 'ceil');
  pk('hpL', 30.5, 38.5); pk('hpL', 33.5, 38.5); pk('rockets', 30.5, 37.3); pk('slugs', 33.5, 37.3); pk('belt', 30.5, 36.2); pk('cells', 33.5, 36.2); pk('rounds', 30.5, 35.4); pk('shells', 33.5, 35.4);
  trig('lock', 30, 37, 33, 38);

  // The core chamber: eight walls, four pillars, and ANVIL in the middle (world 64, 46).
  L.door([[31, 34], [32, 34]], 'z', { neg: 'CORE LOCK', pos: 'ANVIL CORE', zone: CORE });
  L.carve(21, 12, 42, 33, { ceil: 15, zone: CORE });
  for (let a = 0; a < 5; a++) for (let b = 0; b < 5 - a; b++) {
    L.wall(21 + a, 12 + b, 21 + a, 12 + b); L.wall(42 - a, 12 + b, 42 - a, 12 + b);
    L.wall(21 + a, 33 - b, 21 + a, 33 - b); L.wall(42 - a, 33 - b, 42 - a, 33 - b);
  }
  for (const [x, z] of [[26, 17], [37, 17], [26, 28], [37, 28]]) L.wall(x, z, x, z);
  crate(27, 22, 27, 23); crate(36, 22, 36, 23); crate(31, 17, 32, 17); crate(31, 28, 32, 28);
  crate(22, 20, 22, 20, 2.4); crate(22, 21); crate(41, 25, 41, 25, 2.4); crate(41, 24); crate(29, 13); crate(34, 32);
  lamp(27, 19.5, 9, EMBER, 1); lamp(37, 19.5, 9, EMBER, 1); lamp(27, 26.5, 9, EMBER, 1); lamp(37, 26.5, 9, EMBER, 1);
  lamp(32, 14.5, 9, EMBER, 0.9); lamp(32, 31.5, 9, EMBER, 0.9); lamp(23.5, 23, 9, EMBER, 0.9); lamp(40.5, 23, 9, EMBER, 0.9);
  lamp(32, 20.4, 2.6, 0xff9a70, 0.8, 'none'); lamp(32, 25.6, 2.6, 0xff9a70, 0.8, 'none');
  const banks = [];
  for (const x of [54, 58, 70, 74]) banks.push([x, 24.45, 0, 1], [x, 67.55, 0, -1]);
  for (const z of [37, 43, 49, 55]) banks.push([42.45, z, 1, 0], [85.55, z, -1, 0]);
  L.decor.push({ kind: 'banks', list: banks, h: 7.5 }, { kind: 'umbilical', x: 64, z: 46, y0: 8.45, y1: 15 }, { kind: 'floorRings', x: 64, z: 46, r: [6.5, 15.5] });
  sp('mind', 32, 23, null, { yaw: Math.PI });
  pk('hp', 21.6, 17.5); pk('hp', 42.4, 17.5); pk('hp', 21.6, 28.5); pk('hp', 42.4, 28.5); pk('hpL', 26.5, 12.6); pk('hpL', 37.5, 33.4);
  pk('cells', 24.5, 15.6); pk('belt', 39.5, 15.6); pk('rounds', 24.5, 30.4); pk('shells', 39.5, 30.4);
  pk('rockets', 21.6, 23); pk('slugs', 42.4, 23); pk('belt', 28.5, 33.4); pk('cells', 35.5, 12.6);
  pk('cells', 28.5, 12.6); pk('rounds', 35.5, 33.4);
  trig('core', 29, 30, 34, 33);
  // what ANVIL calls in when it loses a stack
  for (const [x, z] of [[23.5, 19], [40.5, 19], [23.5, 27], [40.5, 27]]) sp('skitter', x, z, 'ph2');
  sp('drone', 28, 14, 'ph2'); sp('drone', 36, 14, 'ph2');
  for (const [x, z] of [[24, 16.5], [40, 16.5]]) sp('trooper', x, z, 'ph3');
  for (const [x, z] of [[24, 29.5], [40, 29.5], [32, 14]]) sp('skitter', x, z, 'ph3');
  sp('drone', 23, 23, 'ph3'); sp('drone', 41, 23, 'ph3');

  // The storm vault, behind the mind.
  L.door([[31, 11], [32, 11]], 'z', { locked: true, neg: 'ANVIL CORE', pos: 'STORM VAULT', zone: VAULT });
  L.carve(29, 5, 34, 10, { ceil: 4.2, zone: VAULT });
  lamp(32, 8, 4, GREEN, 0.8, 'ceil');
  L.decor.push({ kind: 'berths', x0: 58.75, x1: 69.25, zs: [11.6, 14.2, 16.8, 19.4], hatch: { x: 64, z: 10.12 } });
  trig('vault', 30, 7, 33, 9, true);

  return L;
}
