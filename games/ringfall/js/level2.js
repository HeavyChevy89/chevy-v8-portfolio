// level2.js — the layout of Mission 2: Ring Core. Same grid rules as level.js; runs in Node for the layout checks.
import { Level, F, tools } from './level.js';

// Coordinates are in cells (x east, z south). 1 cell = 2 m.
export function buildMission2() {
  const L = new Level(64, 64);
  const { lamp, sp, pk, crate, trig } = tools(L);
  const LIFT = 5, HULL = 6, LOCK = 7, HALL = 8, CTRL = 9, RELAY = 10;
  const WHITE = 0xd4ecff, AMBER = 0xffc070, BLUE = 0x7fc4ff, GOLD = 0xffd27a, CRIMSON = 0xff6a80;
  const block = (x, z) => { L.flags[L.i(x, z)] |= F.BLOCK; };
  L.name = 'Ring Core';
  L.sky = {
    stars: 'all', cx: 56, cz: 60, bg: 0x010204, sun: 2.4, sunDir: [-0.55, 0.62, 0.56],
    planet: { x: -560, y: 150, z: -330, r: 230 },
    ring: { R: 420, drop: 14, x: 56, z: 60, width: 150 },
  };
  L.vista = { x: 43, y: 3.4, z: 57, yaw: 0.62, pitch: 0.16 };

  // Everything west of x=41 is open space; buildings and hull plates are placed into it.
  L.space(1, 1, 40, 62, HULL);
  L.building(3, 26, 14, 35, 9);      // lift head and airlock A
  L.building(22, 16, 29, 42, 11);    // radiator housing: blocks the short cut straight across
  L.building(41, 1, 62, 62, 13);     // spoke C: transit hall, tram control, core relay

  // Lift head: where Mission 1's lift lets you out.
  L.carve(4, 28, 9, 33, { ceil: 5, zone: LIFT });
  lamp(6.5, 31, 4.6, WHITE, 0.9, 'ceil');
  L.decor.push({ kind: 'lift', x: 13, z: 60 });
  L.start = { x: 13, z: 62, yaw: -Math.PI / 2 };
  pk('hp', 4.6, 28.6); pk('shells', 4.6, 33.4); pk('cells', 9.4, 33.4); pk('belt', 8.4, 30.5); pk('rounds', 9.4, 28.6);

  // Airlock A.
  L.door([[10, 30], [10, 31]], 'x', { neg: 'AIRLOCK A', pos: 'LIFT HEAD', zone: LOCK });
  L.carve(11, 30, 13, 31, { ceil: 3.2, zone: LOCK });
  lamp(12.5, 31, 3.0, AMBER, 0.6, 'ceil');
  L.door([[14, 30], [14, 31]], 'x', { neg: 'OUTER HULL', pos: 'AIRLOCK A', zone: LOCK });

  // ---- the outer hull: low gravity, no air, and a long way down ----
  L.deck(15, 27, 20, 34, { zone: HULL });                 // landing pad outside airlock A
  crate(17, 28); crate(18, 33);
  lamp(20.5, 27.5, 3.4, AMBER, 0.9, 'post'); lamp(15.6, 34.4, 3.4, AMBER, 0.9, 'post');
  trig('hull', 15, 29, 16, 32);
  for (const [x, z] of [[19, 24.5], [19.8, 22.5], [18.6, 23]]) sp('skitter', x, z, 'hull1');
  pk('cells', 16, 27.6);

  L.deck(18, 15, 20, 26, { zone: HULL });                 // gantry north
  crate(19, 21);
  lamp(18.4, 18, 3.4, AMBER, 0.8, 'post');
  sp('drone', 19.5, 18); sp('drone', 18.6, 15.6);

  L.deck(16, 8, 25, 14, { zone: HULL });                  // north platform, under the solar boom
  crate(18, 12, 19, 12); crate(22, 10); crate(22, 11, 22, 11, 2.4);
  block(17, 9); L.decor.push({ kind: 'dish', x: 35, z: 19 });
  L.decor.push({ kind: 'solar', x: 41, z: 16 });
  lamp(16.5, 13.5, 3.4, AMBER, 0.9, 'post'); lamp(25.5, 8.5, 3.4, AMBER, 0.9, 'post');
  sp('turret', 24.5, 9.5); sp('trooper', 21, 12.6); sp('trooper', 23.6, 13.2);
  sp('skitter', 17.5, 13.5); sp('skitter', 20.5, 9.5);
  pk('hp', 16.6, 8.6); pk('shells', 24.5, 13.5); pk('belt', 16.6, 13.4);
  trig('north', 18, 13, 20, 14);

  // The breach: 8 m of nothing. In this gravity a running jump clears it easily.
  L.jumps.push({ from: [51, 22.5], to: [61.5, 22.5] });
  L.decor.push({ kind: 'girders', x: 52, z: 22, dir: 1 }, { kind: 'girders', x: 60, z: 22, dir: -1 });

  L.deck(30, 8, 39, 15, { zone: HULL });                  // north-east platform with the wrecked pod
  block(35, 9); block(36, 9); block(35, 10); block(36, 10);
  L.decor.push({ kind: 'pod', x: 72, z: 20 });
  lamp(30.5, 14.5, 3.4, AMBER, 0.9, 'post'); lamp(39.5, 8.5, 3.4, AMBER, 0.9, 'post');
  sp('drone', 33, 10); sp('drone', 37.5, 13); sp('skitter', 38, 9); sp('skitter', 32, 14);
  pk('w4', 33.5, 11.5); pk('slugs', 38.5, 11.5); pk('hp', 38.5, 14.5);
  trig('breach', 30, 9, 31, 14);
  for (const z of [17.5, 21.5, 24.5]) sp('trooper', 36.5, z, 'rail');   // lined up for the Railer

  L.deck(31, 3, 33, 5, { zone: HULL, floor: -2 });        // maintenance ledge below the north edge (secret)
  pk('w3', 32.5, 4.4); pk('rockets', 33.5, 3.6); pk('hpL', 31.5, 3.6); pk('slugs', 31.5, 5.2);   // the Lancer: the reward for the drop
  trig('secret', 31, 3, 33, 5);

  L.deck(35, 16, 38, 29, { zone: HULL });                 // the spine south
  block(36, 20); L.decor.push({ kind: 'dish', x: 73, z: 41 });
  block(37, 25); L.decor.push({ kind: 'dish', x: 75, z: 51 });
  lamp(35.4, 22.5, 3.4, AMBER, 0.8, 'post'); lamp(38.6, 28.5, 3.4, AMBER, 0.8, 'post');
  sp('warden', 36.5, 27.5, null, { yaw: 0 }); sp('skitter', 35.6, 26); sp('skitter', 37.6, 28.4);
  trig('spine', 35, 16, 38, 17);

  L.deck(30, 30, 40, 40, { zone: HULL });                 // collar round airlock B
  crate(34, 35, 34, 36); crate(37, 32); crate(36, 38);
  lamp(30.6, 30.6, 3.4, AMBER, 0.9, 'post'); lamp(30.6, 40.4, 3.4, AMBER, 0.9, 'post'); lamp(40.4, 37.5, 3.4, AMBER, 0.9, 'post');
  sp('turret', 39.5, 31.5); sp('turret', 39.5, 39.5); sp('trooper', 33, 33); sp('trooper', 33, 38);
  pk('hp', 31, 31.4); pk('cells', 31, 39.6); pk('shells', 38.5, 36.6); pk('hpL', 39.5, 33.4); pk('belt', 31, 35.5); pk('rounds', 36.5, 39.6);
  trig('collar', 34, 30, 39, 31);

  // Airlock B into the spoke.
  L.door([[41, 34], [41, 35]], 'x', { neg: 'SPOKE C', pos: 'OUTER HULL', zone: LOCK });
  L.carve(42, 34, 44, 35, { ceil: 3.2, zone: LOCK });
  lamp(43.5, 35, 3.0, AMBER, 0.6, 'ceil');
  L.door([[45, 34], [45, 35]], 'x', { neg: 'TRANSIT HALL', pos: 'AIRLOCK B', zone: LOCK });

  // Transit hall: the tram stop. Doors north (tram control) and south (core relay).
  L.carve(46, 30, 61, 39, { ceil: 7, zone: HALL });
  for (const [x, z] of [[50, 32], [50, 37], [56, 32], [56, 37]]) L.wall(x, z, x, z);
  L.each(60, 32, 61, 37, (i) => { L.flags[i] |= F.BLOCK; });
  L.decor.push({ kind: 'tram', x: 122, z: 70, len: 11.6 }, { kind: 'rails', x: 122, z0: 60.2, z1: 79.8 });
  crate(48, 31); crate(48, 38); crate(53, 34, 53, 35);
  lamp(49, 35, 5, BLUE, 1); lamp(55, 35, 5, BLUE, 1); lamp(59, 31, 5, BLUE, 0.8); lamp(59, 39, 5, BLUE, 0.8);
  sp('turret', 58.6, 35); sp('trooper', 54.5, 31.5); sp('trooper', 54.5, 38.5); sp('warden', 57, 37.5, null, { yaw: Math.PI / 2 });
  pk('hp', 46.6, 30.6); pk('cells', 46.6, 39.4); pk('shells', 51.5, 30.6); pk('hp', 59.4, 39.4); pk('belt', 59.4, 30.6); pk('rounds', 53, 39.4);
  trig('hall', 46, 33, 47, 36);
  for (const [x, z] of [[47, 32], [47, 37], [51, 35], [58, 31]]) sp('skitter', x, z, 'control');
  sp('drone', 49, 35, 'control'); sp('drone', 57, 35, 'control');

  // Tram control, north. The Custodian carries the relay pass.
  L.door([[52, 29], [53, 29]], 'z', { neg: 'TRANSIT HALL', pos: 'TRAM CONTROL', zone: CTRL });
  L.carve(52, 25, 53, 28, { ceil: 3.2, zone: CTRL });
  lamp(53, 27, 3.0, GOLD, 0.6, 'ceil');
  L.carve(46, 14, 59, 24, { ceil: 5.5, zone: CTRL });
  for (const [x, z] of [[47, 20], [58, 20], [47, 16], [58, 16]]) L.wall(x, z, x, z);
  for (const [x, z] of [[49, 18], [50, 18], [55, 18], [56, 18]]) block(x, z);
  L.decor.push({ kind: 'desk', x: 100, z: 37, len: 4 }, { kind: 'desk', x: 112, z: 37, len: 4 }, { kind: 'screens', x0: 96, x1: 116, z: 28.1, y: 3.1 });
  lamp(49.5, 21.5, 5.2, GOLD, 0.9, 'ceil'); lamp(56.5, 21.5, 5.2, GOLD, 0.9, 'ceil'); lamp(53, 16, 5.2, GOLD, 0.9, 'ceil');
  sp('custodian', 53, 16, null, { yaw: Math.PI }); sp('trooper', 48.5, 22.5); sp('trooper', 57.5, 22.5);
  pk('slugs', 46.6, 14.6); pk('slugs', 59.4, 14.6); pk('hpL', 53, 23.2); pk('cells', 46.6, 24.4); pk('rockets', 59.4, 24.4); pk('shells', 53, 14.6); pk('belt', 53, 24.4); pk('rounds', 46.6, 19.5);
  trig('control', 50, 22, 55, 24);

  // Core relay, south: the uplink spire and the hold-out.
  L.door([[52, 40], [53, 40]], 'z', { key: 'gold', neg: 'CORE RELAY', pos: 'TRANSIT HALL', zone: RELAY });
  L.carve(44, 41, 61, 58, { ceil: 12, zone: RELAY });
  L.raise(50, 47, 55, 52, 0.3);
  L.wall(52, 49, 53, 50);
  for (const [x, z] of [[47, 44], [58, 44], [47, 55], [58, 55]]) L.wall(x, z, x, z);
  crate(45, 49, 45, 50); crate(60, 49, 60, 50); crate(50, 55); crate(55, 55); crate(49, 44); crate(56, 44, 56, 44, 2.4);
  lamp(48, 45.5, 6, CRIMSON, 1); lamp(58, 45.5, 6, CRIMSON, 1); lamp(48, 54.5, 6, CRIMSON, 1); lamp(58, 54.5, 6, CRIMSON, 1);
  lamp(53, 46.4, 2.8, 0xff8fa0, 0.9, 'none'); lamp(53, 53.6, 2.8, 0xff8fa0, 0.9, 'none');
  L.decor.push({ kind: 'spire', x: 106, z: 100, h: 12 }, { kind: 'console', x: 106, z: 95.3 });
  for (const [x, z] of [[44.6, 41.6], [61.4, 41.6], [44.6, 58.4], [61.4, 58.4]]) sp('barrel', x, z);
  pk('hp', 44.6, 45); pk('hp', 61.4, 45); pk('hp', 44.6, 54); pk('hp', 61.4, 54); pk('hpL', 48, 58.4); pk('hpL', 58, 58.4);
  pk('cells', 50, 42); pk('cells', 56, 42); pk('shells', 44.6, 52); pk('shells', 61.4, 47.5); pk('rockets', 61.4, 52); pk('rockets', 44.6, 47.5);
  pk('slugs', 50.5, 51.5); pk('slugs', 55.5, 51.5); pk('belt', 46, 46.5); pk('belt', 60, 46.5); pk('rounds', 53, 57);
  trig('relay', 51, 41, 54, 43);
  trig('purge', 52, 47, 53, 48, true);
  // waves of the hold-out, called in by the mission script
  for (const [x, z] of [[45.5, 43], [60.5, 43], [45.5, 56.5], [60.5, 56.5]]) sp('skitter', x, z, 'p1');
  sp('drone', 49, 57, 'p1'); sp('drone', 57, 57, 'p1');
  for (const [x, z] of [[46, 46.5], [60, 46.5], [53, 57]]) sp('trooper', x, z, 'p2');
  sp('skitter', 49, 42.5, 'p2'); sp('skitter', 57, 42.5, 'p2');
  sp('warden', 53, 56.5, 'p3'); sp('drone', 46, 52, 'p3'); sp('drone', 60, 52, 'p3'); sp('drone', 53, 43, 'p3');
  for (const [x, z] of [[45.5, 46], [60.5, 46], [45.5, 53.5], [60.5, 53.5]]) sp('skitter', x, z, 'p4');
  sp('trooper', 48.5, 57.5, 'p4'); sp('trooper', 57.5, 57.5, 'p4');
  sp('warden', 46, 57, 'p5'); sp('warden', 60, 57, 'p5'); sp('drone', 49, 43, 'p5'); sp('drone', 57, 43, 'p5');

  // The core tram out.
  L.door([[52, 59], [53, 59]], 'z', { locked: true, neg: 'CORE TRAM', pos: 'CORE RELAY', zone: LIFT });
  L.carve(50, 60, 55, 62, { ceil: 5, zone: LIFT });
  lamp(53, 61.5, 4.6, WHITE, 0.55, 'ceil');
  L.decor.push({ kind: 'tramstop', x: 106, z: 125.4 });
  trig('tram', 51, 61, 54, 62, true);

  return L;
}
