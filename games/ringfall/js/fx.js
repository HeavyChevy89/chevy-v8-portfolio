// fx.js — particles, bullet tracers, shock rings, flash lights and the room-lamp pool.
import * as THREE from '../vendor/three.module.min.js';
import { G } from './state.js';
import { damp } from './util.js';

const MAXP = 3000;
let pos, col, siz, vel, life, maxLife, grav, pmat, pgeo, head = 0;
const tracers = [], rings = [], flashes = [], scorches = [];
let scorchHead = 0;
let muzzle, lightPool = [], lampT = 0;

export function initFx(scene) {
  pos = new Float32Array(MAXP * 3); col = new Float32Array(MAXP * 4); siz = new Float32Array(MAXP);
  vel = new Float32Array(MAXP * 3); life = new Float32Array(MAXP); maxLife = new Float32Array(MAXP); grav = new Float32Array(MAXP);
  pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  pgeo.setAttribute('pcolor', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  pgeo.setAttribute('psize', new THREE.BufferAttribute(siz, 1).setUsage(THREE.DynamicDrawUsage));
  pmat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 600 } },
    vertexShader: `
      attribute vec4 pcolor; attribute float psize; uniform float scale; varying vec4 vC;
      void main() {
        vC = pcolor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = psize * scale / max(0.1, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec4 vC;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float a = (1.0 - d) * vC.a;
        gl_FragColor = vec4(vC.rgb * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
  const pts = new THREE.Points(pgeo, pmat);
  pts.frustumCulled = false; scene.add(pts);

  const tg = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.visible = false; m.userData.noAO = true; scene.add(m); tracers.push({ m, t: 0, life: 1 });
  }
  const rg = new THREE.RingGeometry(0.86, 1, 56);
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.userData.noAO = true; scene.add(m); rings.push({ m, t: 0, life: 1, r: 1 });
  }
  for (let i = 0; i < 3; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 16, 1.8); scene.add(l); flashes.push({ l, t: 0, life: 1, power: 0 });
  }
  muzzle = new THREE.PointLight(0xffffff, 0, 12, 1.8); scene.add(muzzle);
  // scorch marks: soft dark blots that start out glowing and cool
  const sc = document.createElement('canvas'); sc.width = sc.height = 64;
  const sg = sc.getContext('2d'), gr = sg.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);
  for (let k = 0; k < 9; k++) { const a = k * 0.7 + Math.random(); sg.strokeStyle = 'rgba(255,255,255,0.5)'; sg.lineWidth = 2; sg.beginPath(); sg.moveTo(32, 32); sg.lineTo(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30); sg.stroke(); }
  const st = new THREE.CanvasTexture(sc), pg = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 70; i++) {
    const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: st, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.visible = false; m.renderOrder = 1; m.userData.noAO = true; scene.add(m); scorches.push({ m, t: 0 });
  }
  for (let i = 0; i < 6; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 26, 1.5); scene.add(l); lightPool.push({ l, lamp: null, k: 0 });
  }
}

export function setParticleScale(v) { pmat.uniforms.scale.value = v; }

export function spark(x, y, z, vx, vy, vz, lifeS, size, r, g, b, gravity = 0) {
  const i = head; head = (head + 1) % MAXP;
  pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
  vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
  col[i * 4] = r; col[i * 4 + 1] = g; col[i * 4 + 2] = b; col[i * 4 + 3] = 1;
  life[i] = maxLife[i] = lifeS; siz[i] = size; grav[i] = gravity;
}
export function burst(x, y, z, n, speed, r, g, b, size = 0.18, lifeS = 0.6, gravity = 6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, e = Math.acos(2 * Math.random() - 1), s = speed * (0.3 + Math.random() * 0.7);
    spark(x, y, z, Math.sin(e) * Math.cos(a) * s, Math.cos(e) * s, Math.sin(e) * Math.sin(a) * s,
      lifeS * (0.5 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), r, g, b, gravity);
  }
}
// Sparks thrown off a surface with normal (nx, ny, nz).
export function impact(x, y, z, nx, ny, nz, r, g, b, n = 6) {
  for (let i = 0; i < n; i++) {
    const s = 2 + Math.random() * 5;
    spark(x, y, z, (nx + (Math.random() - 0.5) * 1.3) * s, (ny + (Math.random() - 0.5) * 1.3) * s + 1, (nz + (Math.random() - 0.5) * 1.3) * s,
      0.15 + Math.random() * 0.3, 0.07 + Math.random() * 0.07, r, g, b, 12);
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
export function tracer(ax, ay, az, bx, by, bz, r, g, b, width = 0.016, lifeS = 0.07) {
  let t = tracers[0];
  for (const c of tracers) { if (c.t <= 0) { t = c; break; } if (c.t < t.t) t = c; }
  _a.set(ax, ay, az); _b.set(bx, by, bz);
  const full = _a.distanceTo(_b);
  if (full > 3) _a.lerp(_b, 1.6 / full);
  const len = _a.distanceTo(_b);
  t.m.position.copy(_a).lerp(_b, 0.5); t.m.lookAt(_b); t.m.scale.set(width, width, len);
  t.m.material.color.setRGB(r, g, b); t.m.material.opacity = 1; t.m.visible = true; t.t = t.life = lifeS;
}
export function ring(x, y, z, radius, r, g, b, lifeS = 0.5) {
  let t = rings[0];
  for (const c of rings) { if (c.t <= 0) { t = c; break; } if (c.t < t.t) t = c; }
  t.m.position.set(x, y, z); t.m.material.color.setRGB(r, g, b); t.m.visible = true; t.t = t.life = lifeS; t.r = radius;
}
export function flash(x, y, z, r, g, b, power = 60, lifeS = 0.25) {
  let f = flashes[0];
  for (const c of flashes) { if (c.t <= 0) { f = c; break; } if (c.t < f.t) f = c; }
  f.l.position.set(x, y, z); f.l.color.setRGB(r, g, b); f.t = f.life = lifeS; f.power = power;
}
// A burn mark on a surface with normal (nx, ny, nz).
export function scorch(x, y, z, nx, ny, nz, size = 0.2) {
  const s = scorches[scorchHead]; scorchHead = (scorchHead + 1) % scorches.length;
  s.m.position.set(x + nx * 0.012, y + ny * 0.012, z + nz * 0.012);
  _a.set(x + nx, y + ny, z + nz); s.m.lookAt(_a); s.m.rotateZ(Math.random() * 6.28);
  s.m.scale.setScalar(size * (1.6 + Math.random() * 0.8)); s.m.visible = true; s.t = 30;
}
export function clearScorches() { for (const s of scorches) { s.m.visible = false; s.t = 0; } }
export function resetLamps() { for (const s of lightPool) { s.lamp = null; s.k = 0; s.l.intensity = 0; } lampT = 0; }
export function muzzleFlash(x, y, z, r, g, b, power = 30) {
  muzzle.position.set(x, y, z); muzzle.color.setRGB(r, g, b); muzzle.intensity = power;
}
export function explosionFx(x, y, z, radius, r = 1, g = 0.55, b = 0.2) {
  burst(x, y, z, 34, radius * 3.2, r * 1.5, g * 1.5, b * 1.5, 0.34, 0.55, 3);
  burst(x, y, z, 10, radius * 1.2, 1.6, 1.3, 0.9, 0.6, 0.22, 0);
  burst(x, y, z, 14, radius * 2.2, 0.35, 0.32, 0.3, 0.5, 1.0, -1);
  ring(x, Math.max(y - 0.4, 0.05), z, radius * 1.15, r * 1.3, g * 1.3, b * 1.3, 0.4);
  flash(x, y + 0.5, z, r, g, b, 70, 0.3);
  const f = G.level.floorAt(x, z);
  if (y - f < 1.6 && f > -20) scorch(x, f, z, 0, 1, 0, radius * 0.55);
}

export function updateFx(dt) {
  for (let i = 0; i < MAXP; i++) {
    if (life[i] <= 0) continue;
    life[i] -= dt;
    if (life[i] <= 0) { siz[i] = 0; col[i * 4 + 3] = 0; continue; }
    vel[i * 3 + 1] -= grav[i] * dt;
    pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    col[i * 4 + 3] = life[i] / maxLife[i];
  }
  pgeo.attributes.position.needsUpdate = pgeo.attributes.pcolor.needsUpdate = pgeo.attributes.psize.needsUpdate = true;
  for (const t of tracers) {
    if (t.t <= 0) continue;
    t.t -= dt; t.m.material.opacity = Math.max(0, t.t / t.life);
    if (t.t <= 0) t.m.visible = false;
  }
  for (const t of rings) {
    if (t.t <= 0) continue;
    t.t -= dt;
    const k = 1 - Math.max(0, t.t / t.life), s = t.r * (0.15 + 0.85 * k);
    t.m.scale.set(s, s, s); t.m.material.opacity = 1 - k;
    if (t.t <= 0) t.m.visible = false;
  }
  for (const f of flashes) {
    if (f.t <= 0) { f.l.intensity = 0; continue; }
    f.t -= dt; f.l.intensity = f.power * Math.max(0, f.t / f.life);
  }
  muzzle.intensity = damp(muzzle.intensity, 0, 30, dt);
  for (const s of scorches) {
    if (s.t <= 0) continue;
    s.t -= dt;
    const hot = Math.max(0, (s.t - 28.6) / 1.4);          // glows for the first second and a bit
    s.m.material.color.setRGB(hot * 3, hot * 1.1, hot * 0.25);
    s.m.material.opacity = Math.min(0.85, s.t / 6);
    if (s.t <= 0) s.m.visible = false;
  }
}

// Only six real lights exist. They are handed to whichever lamps are nearest the camera
// and fade in and out, so the light count (and the shaders) never change.
export function updateLamps(dt, cx, cy, cz) {
  lampT -= dt;
  if (lampT <= 0) {
    lampT = 0.2;
    const lamps = G.level.lamps;
    for (const l of lamps) { const dx = l.x - cx, dz = l.z - cz, dy = l.y - cy; l.d = dx * dx + dz * dz + dy * dy * 4; }
    const near = lamps.slice().sort((a, b) => a.d - b.d).slice(0, lightPool.length);
    for (const s of lightPool) s.keep = s.lamp && near.includes(s.lamp);
    const free = near.filter((l) => !lightPool.some((s) => s.lamp === l));
    for (const s of lightPool) {
      if (s.keep) continue;
      if (s.k <= 0.02 || !s.lamp) {
        s.lamp = free.shift() || null; s.k = 0;
        if (s.lamp) { s.l.position.set(s.lamp.x, s.lamp.y, s.lamp.z); s.l.color.setHex(s.lamp.color); s.keep = true; }
      }
    }
  }
  for (const s of lightPool) {
    s.k = damp(s.k, s.keep ? 1 : 0, 6, dt);
    s.l.intensity = s.lamp ? s.lamp.power * G.lampPower * s.k : 0;
  }
}
