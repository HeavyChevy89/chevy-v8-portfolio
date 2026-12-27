// hud.js — everything drawn over the 3D view: bars, ammo, objective, radio lines, minimap.
import { G } from './state.js';
import { CS, F } from './level.js';
import { angDiff, yawTo } from './util.js';
import { WEAPONS, SLOTS, reloading } from './weapons.js';
import { ZONES } from './levelmesh.js';
import { M } from './mission.js';

const $ = (id) => document.getElementById(id);
let el, mapCtx, explored, mapT = 0, hitT = 0, hurtT = 0, dirT = 0, dirSrc = null, toastT = 0, lines = [], last = {};

export function initHud() {
  el = {
    hud: $('hud'), hp: $('hpBar'), sh: $('shBar'), hpN: $('hpN'), shN: $('shN'), ammo: $('ammoN'), wname: $('wName'),
    slots: [...document.querySelectorAll('#slots i')], obj: $('objText'), comms: $('comms'), toast: $('toast'),
    hit: $('hitm'), dmg: $('dmg'), dir: $('dmgDir'), boss: $('boss'), bossBar: $('bossBar'), keys: $('keys'), dash: $('dashBar'),
    cross: $('cross'), low: $('low'), bossName: $('bossName'), env: $('env'), res: $('ammoR'), scope: $('scope'), rld: $('rld'),
  };
  mapCtx = $('map').getContext('2d');
}
export function resetHud() {
  explored = new Uint8Array(G.level.w * G.level.h);
  lines = []; el.comms.textContent = ''; el.toast.style.opacity = 0; last = {}; hitT = hurtT = dirT = 0;
}
const set = (key, value, fn) => { if (last[key] !== value) { last[key] = value; fn(value); } };

export const hud = {
  objective(text) { el.obj.textContent = text; el.obj.parentElement.classList.remove('ping'); void el.obj.offsetWidth; el.obj.parentElement.classList.add('ping'); },
  toast(text) { el.toast.textContent = text; el.toast.style.opacity = 1; toastT = 2.2; },
  say(who, text) {
    const d = document.createElement('p');
    const b = document.createElement('b'); b.textContent = who; d.append(b, ' ' + text);
    if (who !== 'VESPER') d.className = 'foe';                 // the enemy on the radio reads differently
    el.comms.append(d); lines.push({ d, t: 7 });
    while (lines.length > 2) lines.shift().d.remove();
  },
  hitMarker(kind) { hitT = 0.14; el.hit.className = kind === 'block' ? 'block' : kind ? 'crit' : ''; },   // true = weak point, 'block' = stopped by a shield
  hurt(real, sx, sz) { hurtT = real ? 0.5 : 0.25; el.dmg.className = real ? 'hp' : 'sh'; dirT = 1; dirSrc = [sx, sz]; },
};

export function updateHud(dt) {
  const P = G.player, w = WEAPONS[P.cur];
  set('hp', Math.ceil(P.hp), (v) => { el.hpN.textContent = v; el.hp.style.width = (v / P.maxHp * 100) + '%'; });
  set('sh', Math.ceil(P.shield), (v) => { el.shN.textContent = v; el.sh.style.width = Math.min(100, v / P.maxShield * 100) + '%'; });
  const clip = P.clip[P.cur];
  set('ammo', clip, (v) => { el.ammo.textContent = v; el.ammo.classList.toggle('out', v === 0); });
  set('res', w.ammo ? P.ammo[w.ammo] - clip : -1, (v) => { el.res.textContent = v < 0 ? '∞' : v; el.res.classList.toggle('out', v === 0); });
  set('scope', G.scope || '', (v) => { el.scope.className = v; el.scope.hidden = !v; });
  set('aim', P.ads > 0.4, (v) => { el.cross.style.opacity = v ? 0 : 1; });
  set('rld', reloading() ? 'Reloading' : clip === 0 && w.ammo && P.ammo[w.ammo] === 0 ? 'No ammo' : clip <= w.clip * 0.25 && clip < w.clip && (!w.ammo || P.ammo[w.ammo] > clip) ? 'R: reload' : '', (v) => { el.rld.textContent = v; el.rld.style.opacity = v ? 1 : 0; });
  set('w', P.cur, (v) => { el.wname.textContent = WEAPONS[v].name; });
  set('has', P.has.join() + P.cur, () => el.slots.forEach((s, n) => { const k = SLOTS[n]; s.className = (P.has[k] ? 'own' : '') + (k === P.cur ? ' cur' : ''); }));
  set('keys', (P.keys.blue ? 'b' : '') + (P.keys.red ? 'r' : '') + (P.keys.gold ? 'g' : ''), (v) => { el.keys.innerHTML = [...v].map((k) => `<i class="k${k}"></i>`).join(''); });
  set('env', !!(G.level.flagsAt(P.x, P.z) & F.SKY), (v) => { el.env.hidden = !v; });
  set('dash', Math.round(Math.max(0, Math.min(1, 1 - P.dashCd / 1.1)) * 20), (v) => { el.dash.style.width = v * 5 + '%'; el.dash.parentElement.classList.toggle('ready', v === 20); });
  set('low', P.hp < 30 && !P.dead, (v) => { el.low.style.opacity = v ? 1 : 0; });

  hitT -= dt; el.hit.style.opacity = hitT > 0 ? 1 : 0;
  hurtT -= dt; el.dmg.style.opacity = Math.max(0, hurtT * 1.6);
  dirT -= dt;
  if (dirT > 0 && dirSrc) {
    const rel = angDiff(P.yaw, yawTo(dirSrc[0] - P.x, dirSrc[1] - P.z));
    el.dir.style.opacity = Math.min(1, dirT * 2); el.dir.style.transform = `rotate(${-rel}rad)`;
  } else el.dir.style.opacity = 0;
  toastT -= dt; if (toastT <= 0) el.toast.style.opacity = 0;
  for (let k = lines.length - 1; k >= 0; k--) {
    const l = lines[k]; l.t -= dt;
    if (l.t < 1) l.d.style.opacity = Math.max(0, l.t);
    if (l.t <= 0) { l.d.remove(); lines.splice(k, 1); }
  }
  const b = M.bar;   // the wide bar at the top: a boss's health, or the purge countdown
  set('boss', b ? Math.ceil(Math.max(0, Math.min(1, b.k)) * 200) : -1, (v) => { el.boss.hidden = v < 0; if (v >= 0) el.bossBar.style.width = v / 2 + '%'; });
  set('bossName', b ? b.name : '', (v) => { el.bossName.textContent = v; });
  const spread = 10 + Math.min(1, Math.hypot(P.vx, P.vz) / 7) * 5 + (P.grounded ? 0 : 5);
  set('cross', Math.round(spread), (v) => el.cross.style.setProperty('--gap', v + 'px'));

  mapT -= dt;
  if (mapT <= 0) { mapT = 0.1; drawMap(); }
}

const MAP = 168, PX = 5; // canvas size, pixels per cell
function drawMap() {
  const L = G.level, P = G.player, g = mapCtx;
  const pcx = Math.floor(P.x / CS), pcz = Math.floor(P.z / CS);
  for (let z = pcz - 6; z <= pcz + 6; z++) for (let x = pcx - 6; x <= pcx + 6; x++) {
    if (L.inb(x, z) && (x - pcx) ** 2 + (z - pcz) ** 2 <= 40) explored[L.i(x, z)] = 1;
  }
  g.clearRect(0, 0, MAP, MAP);
  g.save();
  g.beginPath(); g.arc(MAP / 2, MAP / 2, MAP / 2 - 2, 0, 7); g.clip();
  g.fillStyle = 'rgba(6,20,23,0.72)'; g.fillRect(0, 0, MAP, MAP);
  const ox = MAP / 2 - P.x / CS * PX, oz = MAP / 2 - P.z / CS * PX, span = Math.ceil(MAP / PX / 2) + 1;
  for (let z = pcz - span; z <= pcz + span; z++) for (let x = pcx - span; x <= pcx + span; x++) {
    if (!L.inb(x, z)) continue;
    const i = L.i(x, z);
    if (!explored[i] || L.solid[i] || (L.flags[i] & F.VOID)) continue;
    const d = L.doorAt[i];
    g.fillStyle = d >= 0 ? (L.doors[d].locked ? '#ff9a2e' : L.doors[d].key === 'blue' ? '#3aa0ff' : L.doors[d].key === 'red' ? '#ff4444' : L.doors[d].key === 'gold' ? '#ffc94a' : '#e8e2d0')
      : L.flags[i] & F.HAZARD ? '#c2501c' : L.flags[i] & (F.CRATE | F.PLANT | F.BLOCK) ? '#16353b' : ZONES[L.zone[i]].map;
    g.fillRect(Math.floor(ox + x * PX), Math.floor(oz + z * PX), PX, PX);
  }
  for (const e of G.enemies) {
    if (e.dead || e.def.static && e.type !== 'node') continue;
    if (e.type !== 'node' && !e.alert) continue;
    g.fillStyle = e.type === 'node' ? '#a98bff' : '#ff5a3c';
    const r = e.def.boss ? 5 : e.def.mini ? 4 : e.type === 'node' ? 3.2 : 2.4;
    g.beginPath(); g.arc(ox + e.x / CS * PX, oz + e.z / CS * PX, r, 0, 7); g.fill();
  }
  if (M.target) {
    let tx = ox + M.target[0] / CS * PX - MAP / 2, tz = oz + M.target[1] / CS * PX - MAP / 2;
    const d = Math.hypot(tx, tz), max = MAP / 2 - 10;
    if (d > max) { tx *= max / d; tz *= max / d; }
    g.save(); g.translate(MAP / 2 + tx, MAP / 2 + tz); g.rotate(Math.PI / 4);
    g.fillStyle = '#5ef2d0'; g.fillRect(-4, -4, 8, 8); g.strokeStyle = '#06181b'; g.lineWidth = 1.5; g.strokeRect(-4, -4, 8, 8); g.restore();
  }
  g.translate(MAP / 2, MAP / 2); g.rotate(-P.yaw);
  g.fillStyle = '#e8e2d0'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2.5); g.lineTo(-5, 5); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(94,242,208,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(MAP / 2, MAP / 2, MAP / 2 - 2, 0, 7); g.stroke();
}
