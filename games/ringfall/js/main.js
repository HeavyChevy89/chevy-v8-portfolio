// main.js — start-up, the frame loop, menus and settings. Ties every other module together.
import * as THREE from '../vendor/three.module.min.js';
import { G, newStats } from './state.js';
import { damp, lerp } from './util.js';
import { buildMission1, F } from './level.js';
import { buildMission2 } from './level2.js';
import { buildMission3 } from './level3.js';
import { buildWorld, SUN } from './levelmesh.js';
import { I, initInput, lock, unlock, endFrame } from './input.js';
import { A } from './audio.js';
import * as FX from './fx.js';
import * as GFX from './gfx.js';
import { newPlayer, updatePlayer } from './player.js';
import { initWeapons, updateWeapons, resetWeapons, hideWeapons, AMMO_MAX, SLOTS, SLOT_OF } from './weapons.js';
import { buildMarshal } from './marshal.js';
import { updateEnemies, clearEnemies } from './enemies.js';
import { initProjectiles, updateProjectiles, clearProjectiles } from './combat.js';
import { M, MISSIONS, initMission, updateMission, updateDoors, updatePickups, clearPickups, respawn } from './mission.js';
import { hud, initHud, resetHud, updateHud } from './hud.js';

const $ = (id) => document.getElementById(id);
const app = $('app'), canvas = $('view');
const SAVE = 'ringfall.v1';
const BUILDERS = [buildMission1, buildMission2, buildMission3];
// What you carry if you start Mission 2 without having played Mission 1 in this browser.
const KIT2 = { has: [true, true, true, false, false, true, false], ammo: { shells: 16, cells: 120, rockets: 0, slugs: 0, rounds: 135, belt: 0 } };
// The same for Mission 3. The Bulwark and the Lancer are rewards for finding the secrets, so neither kit has them:
// Mission 3 hides both again for anyone who starts there or missed them.
const KIT3 = { has: [true, true, true, false, true, true, false], ammo: { shells: 24, cells: 200, rockets: 0, slugs: 8, rounds: 225, belt: 0 } };
const KITS = [null, KIT2, KIT3];
// The first mission not yet finished in this browser (the one the menu's big button and Enter start).
const nextMission = () => { const n = BUILDERS.findIndex((b, k) => !G.best[k]); return n < 0 ? 0 : n; };
let marshal = null;
let renderer, scene, camera, vmScene, vmCamera, world = null, loaded = -1, last = 0, slowT = 0, frames = 0, viewH = 720;
let hemi, sun;

function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE) || '{}');
    Object.assign(G.settings, s.settings || {});
    G.best = s.best && s.best.time ? [s.best] : Array.isArray(s.best) ? s.best : [];   // older saves held one record
    G.carry = s.carry || null;
  } catch (e) { G.best = []; G.carry = null; /* storage can be off */ }
  if (!['ultra', 'high', 'low'].includes(G.settings.fx)) G.settings.fx = 'ultra';
}
function saveSave() {
  try { localStorage.setItem(SAVE, JSON.stringify({ settings: G.settings, best: G.best, carry: G.carry })); } catch (e) { /* fine */ }
}

async function boot() {
  loadSave();
  const params = new URLSearchParams(location.search);
  if (params.get('fx')) G.settings.fx = params.get('fx');
  // the door signs are drawn with the web font, so give it a moment to arrive
  try { await Promise.race([document.fonts.load('600 50px "Chakra Petch"'), new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* fall back */ }

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x040506); scene.fog = new THREE.FogExp2(0x0a0d10, 0.012);
  camera = new THREE.PerspectiveCamera(G.settings.fov, 1, 0.08, 2500); camera.rotation.order = 'YXZ';
  vmScene = new THREE.Scene(); vmCamera = new THREE.PerspectiveCamera(52, 1, 0.01, 10);
  hemi = new THREE.HemisphereLight(0xc9d6e0, 0x34322f, 0.44); scene.add(hemi);
  scene.add(new THREE.AmbientLight(0x8a94a0, 0.14));
  sun = new THREE.DirectionalLight(0xfff0dc, 0); sun.position.copy(SUN).multiplyScalar(120); scene.add(sun); scene.add(sun.target);
  G.scene = scene; G.camera = camera; G.lampPower = 95;

  FX.initFx(scene); initProjectiles(scene); initWeapons(vmScene);
  marshal = buildMarshal(); marshal.visible = false; vmScene.add(marshal);
  G.hud = hud; initHud(); initInput(canvas);
  GFX.init(renderer, scene, camera, vmScene, vmCamera, sun);
  loadMission(params.get('m') === '3' ? 2 : params.get('m') === '2' ? 1 : 0);
  G.player = newPlayer(); G.stats = newStats();

  new ResizeObserver(resize).observe(app); resize();
  wireUi();
  $('loading').hidden = true;
  setState('menu');
  requestAnimationFrame(frame);
}

// Swap the world for another mission's. Only one is ever built at a time.
function loadMission(n) {
  if (loaded === n) return;
  clearEnemies(); clearPickups(); clearProjectiles(); FX.clearScorches(); G.timers.length = 0;
  if (world) world.dispose();
  G.level = BUILDERS[n]();
  world = G.world = buildWorld(G.level, scene);
  for (const d of G.level.doors) { d.locked0 = d.locked; d.col0 = d.lightMat.color.clone(); }
  scene.background.set(G.level.sky?.bg ?? 0x040506);
  FX.resetLamps(); GFX.levelChanged(G.level, world);
  loaded = n; G.outK = 0;
  resetHud();
}

function resize() {
  const w = Math.max(2, app.clientWidth), h = Math.max(2, app.clientHeight);
  const pr = G.settings.fx === 'low' ? 1 : Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  GFX.resize(w, h, pr);
  camera.aspect = vmCamera.aspect = w / h; camera.fov = G.settings.fov;
  camera.updateProjectionMatrix(); vmCamera.updateProjectionMatrix();
  viewH = h * pr;
  FX.setParticleScale(viewH / (2 * Math.tan(camera.fov * Math.PI / 360)));
}
// Aiming narrows the view: G.zoom is 1 from the hip and more through a sight or a scope.
function applyZoom() {
  const f = 2 * Math.atan(Math.tan(G.settings.fov * Math.PI / 360) / (G.zoom || 1)) * 180 / Math.PI;
  if (Math.abs(f - camera.fov) < 0.01) return;
  camera.fov = f; camera.updateProjectionMatrix();
  FX.setParticleScale(viewH / (2 * Math.tan(f * Math.PI / 360)));
}

// ---- states -----------------------------------------------------------------------
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function setState(s) {
  G.state = s;
  $('menu').hidden = s !== 'menu'; $('pause').hidden = s !== 'pause'; $('win').hidden = s !== 'win';
  $('dead').hidden = true;
  $('hud').hidden = s === 'menu' || s === 'win' || s === 'boot';
  $('hint').hidden = !(I.fallback && s === 'play');
  if (s !== 'play' && s !== 'dead' && s !== 'pause') { G.zoom = 1; G.scope = null; applyZoom(); }
  if (s === 'menu') {
    // point the big button at the mission the player has not finished yet
    const next = nextMission();
    $('btnPlay').classList.toggle('go', next === 0); $('btnPlay2').classList.toggle('go', next === 1); $('btnPlay3').classList.toggle('go', next === 2);
    $('bestLine').textContent = MISSIONS.map((m, k) => (G.best[k] ? `${m.name}: best ${fmtTime(G.best[k].time)}` : '')).filter(Boolean).join('.  ');
  }
  if (s === 'play') A.resume(); else if (s === 'pause') A.suspend();
}
function newGame(n, carry = null) {
  loadMission(n);
  clearEnemies(); clearPickups(); clearProjectiles(); FX.clearScorches(); GFX.clear(); G.timers.length = 0;
  for (const d of G.level.doors) { d.open = 0; d.moving = false; d.locked = d.locked0; d.lightMat.color.copy(d.col0); d.mesh.position.y = 0; }
  world.resetSpire();
  const P = G.player = newPlayer();
  if (n > 0) {
    // later missions start with at least the standard kit, or what you finished the last mission with if that is more
    const kit = KITS[n], c = carry || G.carry || kit;
    P.has = kit.has.map((v, k) => v || !!c.has[k]);
    for (const a in AMMO_MAX) P.ammo[a] = Math.min(AMMO_MAX[a], Math.max(kit.ammo[a], c.ammo[a] || 0));
  }
  G.stats = newStats(); G.time = 0; G.shake = 0; G.flowT = 0; G.mission = n;
  resetHud(); resetWeapons(); initMission(n);
  setState('play');
}
function pause() { if (G.state === 'play') { setState('pause'); unlock(); } }
function resume() { if (G.state === 'pause') { setState('play'); lock(); } }
G.onLock = (locked) => { if (!locked && G.state === 'play' && !I.fallback) pause(); };
G.onFallback = () => { $('hint').hidden = G.state !== 'play'; };
G.onKey = (code) => {
  if (code === 'KeyP' || (code === 'Escape' && (I.fallback || !I.locked))) { if (G.state === 'play') pause(); else if (G.state === 'pause') resume(); }
  if (code === 'Enter') { if (G.state === 'menu') start(nextMission()); else if (G.state === 'pause') resume(); else if (G.state === 'dead' && !$('dead').hidden) redeploy(); }
};
G.onPlayerDead = () => {
  G.stats.deaths++; setState('dead');
  G.after(1.4, () => { if (G.state === 'dead') { $('dead').hidden = false; unlock(); } });
};
G.win = () => {
  if (G.state !== 'play') return;
  const s = G.stats, P = G.player, sc = M.script, n = M.n;
  A.play('win'); hud.say('VESPER', sc.winLine);
  if (!G.best[n] || s.time < G.best[n].time) G.best[n] = { time: s.time, kills: s.kills };
  G.carry = { has: [...P.has], ammo: { ...P.ammo } };
  saveSave();
  const acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0;
  $('winKicker').textContent = sc.winKicker || `Mission ${n + 1} complete`; $('winTitle').textContent = sc.winTitle; $('winNote').textContent = sc.winNote;
  $('winStats').innerHTML = [[fmtTime(s.time), 'Time'], [s.kills, 'Machines destroyed'], [acc + '%', 'Accuracy'], [s.deaths, 'Redeploys'], [`${s.secrets}/${sc.secrets}`, 'Secrets']]
    .filter((row) => sc.secrets || row[1] !== 'Secrets')
    .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  const more = n + 1 < MISSIONS.length;
  $('btnNext').hidden = !more; if (more) $('btnNext').textContent = `Continue: ${MISSIONS[n + 1].name}`;
  $('btnAgain').classList.toggle('go', !more);
  setState('win'); unlock();
};
function start(n) { A.resume(); A.play('ui'); $('loading').hidden = true; newGame(n); lock(); }
function redeploy() { respawn(); $('dead').hidden = true; setState('play'); lock(); }
function toMenu() { A.resume(); A.play('ui'); clearEnemies(); clearPickups(); clearProjectiles(); setState('menu'); unlock(); }

function wireUi() {
  $('btnPlay').onclick = () => start(0);
  $('btnPlay2').onclick = () => start(1);
  $('btnPlay3').onclick = () => start(2);
  $('btnNext').onclick = () => start(M.n + 1);
  $('btnAgain').onclick = () => start(M.n);
  $('btnMenu').onclick = toMenu;
  $('btnResume').onclick = resume;
  $('btnRestart').onclick = () => start(M.n);
  $('btnQuit').onclick = toMenu;
  $('btnRespawn').onclick = redeploy;
  $('btnSet').onclick = () => { const p = $('menuSettings'); p.hidden = !p.hidden; A.resume(); A.play('ui'); };
  addEventListener('pointerdown', () => { if (G.state === 'menu' || G.state === 'win') A.resume(); });   // the menu theme starts with the first click anywhere
  for (const id of ['menuSettings', 'pauseSettings']) mountSettings($(id));
}
function mountSettings(root) {
  const S = G.settings, grid = document.createElement('div');
  grid.className = 'settings';
  const slider = (label, key, min, max, step, show, apply) => {
    const l = document.createElement('label'), r = document.createElement('input'), o = document.createElement('output');
    l.textContent = label; r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = S[key]; r.setAttribute('aria-label', label);
    o.textContent = show(S[key]);
    r.oninput = () => { S[key] = +r.value; o.textContent = show(S[key]); if (apply) apply(); saveSave(); syncSettings(); };
    r.dataset.key = key; o.dataset.key = key;
    o._show = show;
    grid.append(l, r, o);
  };
  const choice = (label, key, options, apply) => {
    const l = document.createElement('label'), seg = document.createElement('div');
    l.textContent = label; seg.className = 'seg';
    for (const [v, t] of options) {
      const b = document.createElement('button'); b.textContent = t; b.dataset.key = key; b.dataset.v = v; b.className = S[key] === v ? 'on' : '';
      b.onclick = () => { S[key] = v; if (apply) apply(); saveSave(); syncSettings(); };
      seg.append(b);
    }
    grid.append(l, seg);
  };
  slider('Mouse sensitivity', 'sens', 0.3, 3, 0.05, (v) => v.toFixed(2));
  slider('Volume', 'vol', 0, 1, 0.05, (v) => Math.round(v * 100), () => A.setVol(S.vol));
  choice('Gun sounds', 'guns', [['rec', 'Recorded'], ['synth', 'Synthesised']], () => { A.resume(); A.play('carbine'); });
  slider('Field of view', 'fov', 60, 100, 1, (v) => v, resize);
  choice('Difficulty', 'diff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]);
  choice('Graphics', 'fx', [['ultra', 'Ultra'], ['high', 'High'], ['low', 'Fast']], resize);
  root.append(grid);
}
function syncSettings() {
  for (const r of document.querySelectorAll('.settings input')) r.value = G.settings[r.dataset.key];
  for (const o of document.querySelectorAll('.settings output')) o.textContent = o._show(G.settings[o.dataset.key]);
  for (const b of document.querySelectorAll('.seg button')) b.className = G.settings[b.dataset.key] === b.dataset.v ? 'on' : '';
}

// ---- the loop ---------------------------------------------------------------------
function sim(dt) {
  G.time += dt;
  if (G.state === 'play') G.stats.time += dt;
  for (let k = G.timers.length - 1; k >= 0; k--) { const t = G.timers[k]; t.t -= dt; if (t.t <= 0) { G.timers.splice(k, 1); t.fn(); } }
  updatePlayer(dt); updateWeapons(dt); updateDoors(dt); updateMission(dt);
  updateEnemies(dt); updateProjectiles(dt); updatePickups(dt);
  G.shake = damp(G.shake, 0, 6, dt);
  const P = G.player, sh = G.shake, r = () => (Math.random() - 0.5) * sh;
  const bob = Math.abs(Math.sin(P.bob)) * 0.04 * Math.min(1, Math.hypot(P.vx, P.vz) / 7) * (P.grounded ? 1 : 0);
  camera.position.set(P.x + r() * 0.1, P.y + P.eye + P.eyeOff - P.land * 0.5 + bob + r() * 0.1, P.z + r() * 0.1);
  camera.rotation.set(P.pitch + r() * 0.03, P.yaw + r() * 0.03, r() * 0.03 + (P.dead ? 0.5 : 0));
  applyZoom();
  updateHud(dt);
  G.musicK = damp(G.musicK || 0, G.alertCount > 0 ? 1 : 0, G.alertCount > 0 ? 3 : 0.5, dt); A.setIntensity(G.musicK);
  A.setTrack(M.bar ? (G.mission === 2 ? 'final' : 'boss') : ['m1', 'm2', 'm3'][G.mission]);   // a boss or a hold-out has its own music
  endFrame();
}
function step(dt) {
  if (G.state === 'play' || G.state === 'dead') sim(dt);
  else if (G.state === 'menu' || G.state === 'win') {
    G.time += dt;
    const t = G.time * 0.12, v = G.level.vista;
    camera.position.set(v.x + Math.sin(t) * 1.2, v.y + Math.sin(t * 1.7) * 0.25, v.z + Math.cos(t) * 1.0);
    camera.rotation.set(v.pitch, v.yaw + Math.sin(t * 0.8) * 0.06, 0);
    endFrame();
  } else endFrame();
  if (G.state === 'menu' || G.state === 'win') { A.setTrack('menu'); A.setIntensity(0); }
  // outdoors: sunlight, thin fog, and sound heard through the suit
  const out = G.level.flagsAt(camera.position.x, camera.position.z) & F.SKY ? 1 : 0;
  if (out !== G.out) { G.out = out; A.setMuffle(out && G.state !== 'menu'); }
  G.outK = damp(G.outK || 0, out, 4, dt);
  sun.intensity = (G.level.sky?.sun || 0) * G.outK;
  hemi.intensity = lerp(0.44, 0.34, G.outK);
  scene.fog.density = lerp(0.012, 0.0028, G.outK);
  if (G.state !== 'pause') { FX.updateFx(dt); world.animate(G.time); GFX.update(dt); }
  FX.updateLamps(dt, camera.position.x, camera.position.y, camera.position.z);
}
function render() {
  // the view-model scene shows the gun in hand while playing, and the marshal on the menu and the mission-complete screen
  const playing = G.state === 'play' || G.state === 'dead' || G.state === 'pause', show = (G.state === 'menu' || G.state === 'win') && vmCamera.aspect > 1.25;
  vmScene.visible = playing || show;
  if (!playing) hideWeapons();
  if (marshal) {
    marshal.visible = show;
    if (show) { const t = G.time; marshal.position.set(0.365 * vmCamera.aspect, -1.47 + Math.sin(t * 0.9) * 0.004, -1.42); marshal.rotation.y = Math.PI - 0.42 + Math.sin(t * 0.23) * 0.07; }
  }
  GFX.render(G.settings.fx);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (G.manual) return;
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(0.05, Math.max(0.001, raw));
  step(dt); render();
  // step the graphics down by itself if the machine cannot keep up
  if (G.state === 'play' && G.settings.fx !== 'low') {
    frames++; slowT += raw;
    if (frames >= 120) {
      if (slowT / frames > 0.03) {
        G.settings.fx = G.settings.fx === 'ultra' ? 'high' : 'low'; resize(); syncSettings();
        hud.toast(`Graphics set to ${G.settings.fx === 'high' ? 'High' : 'Fast'} to keep the frame rate up`);
      }
      frames = 0; slowT = 0;
    }
  }
}

// Hooks for the automated play-tests (tests/*.mjs). Not used by the game itself.
window.__rf = {
  G, I, M, THREE, GFX, SLOTS, SLOT_OF,
  get vmScene() { return vmScene; },
  start(n = 0) { I.fallback = true; newGame(n); },
  tick(n = 1, dt = 1 / 60) { for (let k = 0; k < n; k++) step(dt); },
  render,
  setState,
};

boot().catch((e) => { $('loading').hidden = false; $('loading').textContent = 'Could not start: ' + e.message; console.error(e); });
