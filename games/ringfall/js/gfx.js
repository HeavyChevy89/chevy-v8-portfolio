// gfx.js — how the picture is made. Shadows, reflections, the post-processing chain, and the atmosphere laid over the
// world: light shafts under the lamps, dust in the air, soft shadows under the machines, and the debris they leave.
//
// Three quality levels (Settings > Graphics):
//   ultra  everything, including ambient occlusion (the soft darkening where surfaces meet)
//   high   the same without ambient occlusion and dust
//   low    "Fast": no post-processing at all
import * as THREE from '../vendor/three.module.min.js';
import { EffectComposer } from '../vendor/EffectComposer.js';
import { RenderPass } from '../vendor/RenderPass.js';
import { UnrealBloomPass } from '../vendor/UnrealBloomPass.js';
import { OutputPass } from '../vendor/OutputPass.js';
import { ShaderPass } from '../vendor/ShaderPass.js';
import { GTAOPass } from '../vendor/GTAOPass.js';
import { G } from './state.js';
import { CS, F } from './level.js';
import { damp } from './util.js';
import { SUN } from './levelmesh.js';

let renderer, scene, camera, vmScene, vmCamera, sun, composer, bloom, gtao, grade;
let key, keyLamp = null, keyNext = null, keyK = 0, keyT = 0;
let shafts = null, dust = null;
const sunDir = new THREE.Vector3().copy(SUN);
const blobs = [], debris = [];
let debrisHead = 0;

export function init(r, s, c, vs, vc, sunLight) {
  renderer = r; scene = s; camera = c; vmScene = vs; vmCamera = vc; sun = sunLight;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // --- the sun: only shines outdoors, and throws the long shadows across the hull
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -46; sc.right = sc.top = 46; sc.near = 20; sc.far = 320; sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;

  // --- one spotlight that moves to whichever lamp is nearest and casts real shadows under it
  key = new THREE.SpotLight(0xffffff, 0, 26, 1.12, 0.75, 1.3);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0012; key.shadow.normalBias = 0.03;
  key.shadow.camera.near = 0.3; key.shadow.camera.far = 26;
  scene.add(key); scene.add(key.target);

  // --- reflections: a small imaginary room of light panels, blurred, that every metal surface mirrors
  const es = new THREE.Scene();
  const panel = (col, k, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) })); m.position.set(x, y, z); es.add(m); };
  es.add(new THREE.Mesh(new THREE.BoxGeometry(30, 14, 30), new THREE.MeshBasicMaterial({ color: 0x0a171b, side: THREE.BackSide })));
  panel(0xcfe8ff, 7, 10, 0.2, 2, 0, 6.8, -5); panel(0xcfe8ff, 7, 10, 0.2, 2, 0, 6.8, 5);        // ceiling strips
  panel(0x5ef2d0, 3, 0.2, 1.2, 12, -14.8, 1, 0); panel(0xff5a3c, 3, 0.2, 1.2, 12, 14.8, 1, 0);   // mint and coral wall glows
  panel(0xffe2b0, 4, 8, 3, 0.2, 0, 2, -14.8); panel(0x35506a, 2, 30, 0.2, 30, 0, -6.9, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(es, 0.03).texture; pm.dispose();
  scene.environment = env; scene.environmentIntensity = 0.55;
  vmScene.environment = env; vmScene.environmentIntensity = 1.5;

  // --- the chain every frame goes through
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, 4, 4);
  gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.2, thickness: 1.2, scale: 1.15, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 12 });
  gtao.blendIntensity = 0.95;
  composer.addPass(gtao);
  const gun = new RenderPass(vmScene, vmCamera); gun.clear = false; gun.clearDepth = true; composer.addPass(gun);
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.6, 0.92); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // last of all, on the finished picture: a little lens colour fringing, a contrast curve, cool shadows and warm
  // highlights, darker corners and a trace of film grain
  grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
      void main() {
        vec2 d = vUv - 0.5; float r2 = dot(d, d);
        vec2 off = d * r2 * 0.011;
        vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c += vec3(-0.010, 0.004, 0.016) * (1.0 - l) + vec3(0.016, 0.006, -0.012) * l;
        c *= 1.0 - smoothstep(0.12, 0.62, r2) * 0.42;
        float n = fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(c + (n - 0.5) * 0.02, 1.0);
      }`,
  });
  composer.addPass(grade);

  // --- soft round shadows that sit under every machine, wherever the real shadows do not reach
  const bc = document.createElement('canvas'); bc.width = bc.height = 64;
  const bg = bc.getContext('2d'), gr = bg.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  bg.fillStyle = gr; bg.fillRect(0, 0, 64, 64);
  const bt = new THREE.CanvasTexture(bc), bgeo = new THREE.PlaneGeometry(1, 1); bgeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 36; i++) {
    const m = new THREE.Mesh(bgeo, new THREE.MeshBasicMaterial({ map: bt, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    m.visible = false; m.userData.noAO = true; scene.add(m); blobs.push(m);
  }

  // --- debris: the pieces a machine breaks into
  const dg = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.6, metalness: 0.5 }));
    m.visible = false; m.castShadow = true; scene.add(m);
    debris.push({ m, t: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, size: 1 });
  }
  G.debris = spawnDebris;

  // --- dust: specks hanging in the air indoors, drawn round the camera wherever it goes
  const N = 420, dp = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) dp[i] = Math.random();
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  dust = new THREE.Points(dgeo, new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, amount: { value: 1 }, box: { value: new THREE.Vector3(22, 7, 22) }, scale: { value: 600 } },
    vertexShader: `uniform float time; uniform vec3 box; uniform float scale; varying float vA;
      void main() {
        vec3 drift = vec3(sin(time * 0.11 + position.y * 40.0) * 0.5 + time * 0.05, time * -0.03, cos(time * 0.09 + position.x * 40.0) * 0.5);
        vec3 p = cameraPosition + mod(position * box + drift - cameraPosition, box) - box * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vA = smoothstep(0.4, 2.0, d) * (1.0 - smoothstep(6.0, 11.0, d));
        gl_PointSize = (0.012 + fract(position.z * 91.7) * 0.016) * scale / max(0.3, d);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float amount; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        gl_FragColor = vec4(vec3(0.9, 0.95, 1.0) * (1.0 - d) * vA * amount * 0.5, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  dust.frustumCulled = false; scene.add(dust);
}

// Called when a mission's world has been built: per-level lighting and the light shafts under its lamps.
export function levelChanged(L, world) {
  sunDir.copy(L.sky && L.sky.sunDir ? new THREE.Vector3(...L.sky.sunDir).normalize() : SUN);
  keyLamp = keyNext = null; keyK = 0; keyT = 0; key.intensity = 0;
  for (const d of debris) { d.t = 0; d.m.visible = false; }
  // One cone of faint light under each hanging or ceiling lamp, all in a single mesh.
  const P = [], Nn = [], U = [], C = [], idx = [];
  const col = new THREE.Color();
  for (const l of L.lamps) {
    if (l.fixture !== 'hang' && l.fixture !== 'ceil') continue;
    const floor = L.floorAt(l.x, l.z), top = l.fixture === 'hang' ? l.y + 0.1 : L.ceil[L.i(Math.floor(l.x / CS), Math.floor(l.z / CS))] - 0.12;
    const h = top - floor; if (h < 1.5) continue;
    const g = new THREE.CylinderGeometry(0.55, 0.55 + h * 0.5, h, 22, 1, true);
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, base = P.length / 3;
    col.setHex(l.color);
    for (let k = 0; k < p.count; k++) {
      P.push(p.getX(k) + l.x, p.getY(k) + floor + h / 2, p.getZ(k) + l.z); Nn.push(n.getX(k), n.getY(k), n.getZ(k)); U.push(u.getX(k), u.getY(k));
      C.push(col.r * l.power, col.g * l.power, col.b * l.power);
    }
    for (let k = 0; k < g.index.count; k++) idx.push(g.index.getX(k) + base);
    g.dispose();
  }
  shafts = null;
  if (P.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('tint', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(idx); g.userData.own = true;
    shafts = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { strength: { value: 0.1 } },
      vertexShader: `attribute vec3 tint; varying vec3 vC; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main() { vC = tint; vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float strength; varying vec3 vC; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main() {
          float side = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);        // fades out at the cone's silhouette
          float a = side * smoothstep(0.0, 0.3, vUv.y) * (0.3 + 0.7 * vUv.y) * (1.0 - smoothstep(0.93, 1.0, vUv.y));
          gl_FragColor = vec4(vC * a * strength, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    }));
    shafts.userData.noAO = true; shafts.renderOrder = 2;
    world.root.add(shafts);
  }
}

export function resize(w, h, pr) {
  composer.setPixelRatio(pr); composer.setSize(w, h);
  dust.material.uniforms.scale.value = h * pr / (2 * Math.tan(camera.fov * Math.PI / 360));
}

function spawnDebris(e) {
  const n = e.def.boss ? 34 : e.def.static ? 5 : 6 + ((e.radius * 6) | 0), c = e.body.color, y0 = e.y + e.def.spheres[0].y;
  for (let i = 0; i < n; i++) {
    const d = debris[debrisHead]; debrisHead = (debrisHead + 1) % debris.length;
    const a = Math.random() * 6.283, sp = 2 + Math.random() * (e.def.boss ? 9 : 5), dark = Math.random() < 0.4;
    d.size = (0.1 + Math.random() * 0.2) * (e.def.boss ? 2.4 : 1) * (e.def.scale || 1);
    d.m.position.set(e.x + (Math.random() - 0.5) * e.radius, y0 + (Math.random() - 0.5) * 0.6, e.z + (Math.random() - 0.5) * e.radius);
    d.m.scale.set(d.size * (0.6 + Math.random()), d.size * (0.4 + Math.random() * 0.6), d.size * (0.6 + Math.random()));
    d.m.material.color.setRGB(dark ? 0.03 : c.r, dark ? 0.035 : c.g, dark ? 0.04 : c.b);
    d.m.material.emissive.setRGB(0.9, 0.3, 0.05); d.m.material.emissiveIntensity = Math.random() < 0.5 ? 2 : 0;   // some pieces come off glowing hot
    d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = 2.5 + Math.random() * 5;
    d.sx = (Math.random() - 0.5) * 14; d.sy = (Math.random() - 0.5) * 14; d.sz = (Math.random() - 0.5) * 14;
    d.t = 5 + Math.random() * 3; d.m.visible = true;
  }
}
export function clear() {
  for (const d of debris) { d.t = 0; d.m.visible = false; }
  for (const b of blobs) b.visible = false;
}

const _v = new THREE.Vector3();
export function update(dt) {
  const L = G.level, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, outK = G.outK || 0;
  grade.uniforms.time.value = G.time % 100;
  dust.material.uniforms.time.value = G.time; dust.material.uniforms.amount.value = 1 - outK;

  // the sun follows the camera in 4 m steps so its shadows do not crawl
  if (sun.intensity > 0.01) {
    const tx = Math.round(cx / 4) * 4, tz = Math.round(cz / 4) * 4;
    sun.target.position.set(tx, 0, tz); sun.position.set(tx, 0, tz).addScaledVector(sunDir, 150);
    sun.shadow.autoUpdate = true;
  } else sun.shadow.autoUpdate = false;

  // the shadow-casting spotlight: fade out, jump to the nearest lamp, fade in
  keyT -= dt;
  if (keyT <= 0) {
    keyT = 0.25;
    let best = null, bd = 30 * 30;
    for (const l of L.lamps) {
      if (l.fixture === 'none') continue;
      const d = (l.x - cx) ** 2 + (l.z - cz) ** 2 + (l.y - cy) ** 2 * 2 - (l === keyLamp ? 30 : 0);  // prefer to stay with the current lamp
      if (d < bd) { bd = d; best = l; }
    }
    keyNext = best;
  }
  if (keyNext !== keyLamp) {
    keyK = damp(keyK, 0, 14, dt);
    if (keyK < 0.03) {
      keyLamp = keyNext; keyK = 0;
      if (keyLamp) { key.position.set(keyLamp.x, keyLamp.y, keyLamp.z); key.target.position.set(keyLamp.x, keyLamp.y - 5, keyLamp.z); key.color.setHex(keyLamp.color); }
    }
  } else keyK = damp(keyK, keyLamp ? 1 : 0, 8, dt);
  key.intensity = keyLamp ? keyLamp.power * 150 * keyK : 0;

  // round shadows under the machines
  let n = 0;
  for (const e of G.enemies) {
    if (n >= blobs.length) break;
    if (e.dead || e.spawnT > 0) continue;
    const f = L.floorAt(e.x, e.z), h = e.y - f;
    if (f < -20 || (e.x - cx) ** 2 + (e.z - cz) ** 2 > 45 * 45 || h > 6) continue;
    const b = blobs[n++], r = e.radius * (e.def.scale || 1) * (2.6 + h * 0.5);
    b.position.set(e.x, f + 0.025, e.z); b.scale.set(r, 1, r); b.material.opacity = 0.8 / (1 + h * 0.6); b.visible = true;
  }
  for (; n < blobs.length; n++) blobs[n].visible = false;

  // debris: fall, bounce, come to rest, then shrink away
  for (const d of debris) {
    if (d.t <= 0) continue;
    d.t -= dt;
    if (d.t <= 0) { d.m.visible = false; continue; }
    const p = d.m.position, f = L.floorAt(p.x, p.z);
    d.vy -= L.gravityAt(p.x, p.z) * dt;
    p.x += d.vx * dt; p.y += d.vy * dt; p.z += d.vz * dt;
    if (L.pointSolid(p.x, Math.max(p.y, f + 0.2), p.z)) { p.x -= d.vx * dt; p.z -= d.vz * dt; d.vx *= -0.4; d.vz *= -0.4; }
    if (p.y < f + d.size * 0.3 && f > -20) {
      p.y = f + d.size * 0.3;
      if (d.vy < -1.5) { d.vy *= -0.35; d.vx *= 0.6; d.vz *= 0.6; d.sx *= 0.5; d.sy *= 0.5; d.sz *= 0.5; }
      else { d.vy = 0; d.vx = damp(d.vx, 0, 8, dt); d.vz = damp(d.vz, 0, 8, dt); d.sx = damp(d.sx, 0, 8, dt); d.sy = damp(d.sy, 0, 8, dt); d.sz = damp(d.sz, 0, 8, dt); }
    }
    d.m.rotation.x += d.sx * dt; d.m.rotation.y += d.sy * dt; d.m.rotation.z += d.sz * dt;
    if (d.m.material.emissiveIntensity > 0) d.m.material.emissiveIntensity = Math.max(0, d.m.material.emissiveIntensity - dt * 0.9);
    if (d.t < 0.6) { const k = d.t / 0.6; _v.copy(d.m.scale).multiplyScalar(Math.pow(k, dt * 6)); d.m.scale.copy(_v); }
  }
}

// Fast mode is for weak graphics chips: no shadow maps, no reflections, and plain surfaces without relief maps.
// Everything it takes away is remembered on the material, so switching back restores it.
let tier = null, tierN = 0, envTex = null;
function applyTier(fx) {
  const low = fx === 'low';
  tier = fx;
  if (!envTex) envTex = scene.environment;
  scene.environment = vmScene.environment = low ? null : envTex;
  sun.castShadow = key.castShadow = !low;
  scene.traverse((o) => { if (o.isAmbientLight) o.intensity = low ? 1.35 : 0.14; });     // stands in for the missing reflections
  for (const root of [scene, vmScene]) root.traverse((o) => {
    const m = o.material;
    if (!m || !m.isMeshStandardMaterial) return;
    const u = m.userData;
    if (!u.full) u.full = { n: m.normalMap, r: m.roughnessMap, k: m.metalnessMap, rough: m.roughness, metal: m.metalness };
    if (!!u.low === low) return;
    const f = u.full;
    u.low = low;
    m.normalMap = low ? null : f.n; m.roughnessMap = low ? null : f.r; m.metalnessMap = low ? null : f.k;
    m.roughness = low && f.r ? 0.72 : f.rough; m.metalness = low ? Math.min(f.metal, f.k ? 0.12 : 0.3) : f.metal;
    m.needsUpdate = true;
  });
}

export function render(fx) {
  if (fx !== tier || (fx === 'low' && ++tierN % 90 === 0)) applyTier(fx);   // the repeat catches machines that arrive later
  dust.visible = fx === 'ultra';
  if (shafts) shafts.visible = fx !== 'low';
  if (fx !== 'low') { gtao.enabled = fx === 'ultra'; composer.render(); }
  else {
    renderer.setRenderTarget(null); renderer.autoClear = true; renderer.render(scene, camera);
    renderer.autoClear = false; renderer.clearDepth(); renderer.render(vmScene, vmCamera); renderer.autoClear = true;
  }
}
