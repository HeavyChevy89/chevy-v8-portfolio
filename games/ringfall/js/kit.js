// A small modelling kit. Models are described part by part (plates cut from an outline, bars, tubes, turned
// shapes, cables, stencilled lettering); the kit gathers the parts by material and welds each material's parts
// into one mesh, so a gun made of two hundred parts still draws in a handful of calls.
//
// Coordinates are the model's own: s = to the right, u = up, f = forward (towards the muzzle or the face).
// In Three.js terms that is x, y and -z.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);

// A slot with clipped corners, for vents and lightening cuts: returns an outline for `holes`.
export function slot(a0, b0, a1, b1, c = Math.min(a1 - a0, b1 - b0) * 0.3) {
  return [[a0 + c, b0], [a1 - c, b0], [a1, b0 + c], [a1, b1 - c], [a1 - c, b1], [a0 + c, b1], [a0, b1 - c], [a0, b0 + c]];
}

// ---- stencilled lettering: every label is drawn once on a shared sheet ----
const sheet = { c: null, g: null, tex: null, n: 0, map: new Map(), mat: null };
const ROW = 32, COLS = 2, CW = 512, ROWS = 24;
function label(text) {
  if (!sheet.c) {
    sheet.c = document.createElement('canvas'); sheet.c.width = CW * COLS; sheet.c.height = ROW * ROWS;
    sheet.g = sheet.c.getContext('2d');
    sheet.tex = new THREE.CanvasTexture(sheet.c); sheet.tex.colorSpace = THREE.SRGBColorSpace; sheet.tex.anisotropy = 8;
    sheet.mat = new THREE.MeshStandardMaterial({ map: sheet.tex, transparent: true, roughness: 0.75, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  if (!sheet.map.has(text)) {
    const k = sheet.n++, g = sheet.g, x = (k % COLS) * CW, y = Math.floor(k / COLS) * ROW;
    g.font = '600 22px ui-monospace, Menlo, Consolas, monospace'; g.textBaseline = 'middle';
    const col = text.startsWith('!') ? '#d9a520' : text.startsWith('#') ? '#c8402c' : '#c9ced2', t = text.replace(/^[!#]/, '');
    g.fillStyle = col; g.globalAlpha = 0.86; g.fillText(t, x + 3, y + ROW / 2 + 1);
    const w = Math.min(CW - 4, g.measureText(t).width + 6);
    sheet.map.set(text, { u0: x / sheet.c.width, u1: (x + w) / sheet.c.width, v0: 1 - (y + ROW) / sheet.c.height, v1: 1 - y / sheet.c.height, aspect: w / ROW });
    sheet.tex.needsUpdate = true;
  }
  return sheet.map.get(text);
}

export class Kit {
  constructor() { this.bins = new Map(); this.into = this.bins; this.parts = new Map(); }

  // Parts added after part('slide') belong to a separate piece that can move by itself; part() goes back to the
  // fixed body. A pivot (s, u, f) is the point a turning piece turns about.
  part(name = null, pivot = null) {
    if (name === null) { this.into = this.bins; return this; }
    if (!this.parts.has(name)) this.parts.set(name, { bins: new Map(), pivot });
    this.into = this.parts.get(name).bins;
    return this;
  }


  // Add any geometry, moved to (s, u, f) and turned by `rot` (radians about the x, y, z axes).
  put(mat, geo, s = 0, u = 0, f = 0, rot = null) {
    if (geo.index) { const g2 = geo.toNonIndexed(); geo.dispose(); geo = g2; }
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    if (rot) _q.setFromEuler(_e.set(rot[0], rot[1], rot[2])); else _q.identity();
    geo.applyMatrix4(_m.compose(_p.set(s, u, -f), _q, _one));
    if (!this.into.has(mat)) this.into.set(mat, []);
    this.into.get(mat).push(geo);
    return this;
  }
  // A bar with softened edges: ws across, hu tall, lf long.
  box(mat, ws, hu, lf, s, u, f, rot = null, r = 0.0016) {
    return this.put(mat, new RoundedBoxGeometry(ws, hu, lf, 1, Math.min(r, ws * 0.3, hu * 0.3, lf * 0.3)), s, u, f, rot);
  }
  // A tube along the barrel line from f0 to f1. r2 is the radius at the front end.
  tube(mat, r, f0, f1, s = 0, u = 0, o = {}) {
    const g = new THREE.CylinderGeometry(r, o.r2 ?? r, Math.abs(f1 - f0), o.seg || 20, 1, !!o.open, o.arc0 || 0, o.arc || Math.PI * 2);
    g.rotateX(Math.PI / 2);
    return this.put(mat, g, s, u, (f0 + f1) / 2);
  }
  // A short round part lying across ('s') or standing up ('u'): pins, knobs, rollers, drums.
  rod(mat, r, len, s, u, f, axis = 's', o = {}) {
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.seg || 16);
    if (axis === 's') g.rotateZ(Math.PI / 2);
    return this.put(mat, g, s, u, f, o.rot || null);
  }
  ring(mat, R, t, s, u, f, axis = 'f') {
    const g = new THREE.TorusGeometry(R, t, 8, 24);
    if (axis === 's') g.rotateY(Math.PI / 2); else if (axis === 'u') g.rotateX(Math.PI / 2);
    return this.put(mat, g, s, u, f);
  }
  ball(mat, r, s, u, f, sc = null) {
    const g = new THREE.SphereGeometry(r, 16, 12);
    if (sc) g.scale(sc[0], sc[1], sc[2]);
    return this.put(mat, g, s, u, f);
  }
  // A plate cut from an outline and given thickness, with chamfered edges and optional cut-outs.
  //   plane 'side'  : outline is [forward, up],    thickness runs across   (receivers, stocks, grips)
  //   plane 'top'   : outline is [forward, right], thickness runs up       (heat shields, decks)
  //   plane 'front' : outline is [right, up],      thickness runs forward  (sight hoods, muzzle brakes, face plates)
  slab(mat, pts, thick, o = {}) {
    const sh = new THREE.Shape();
    pts.forEach(([a, b], i) => (i ? sh.lineTo(a, b) : sh.moveTo(a, b)));
    sh.closePath();
    for (const h of o.holes || []) { const p = new THREE.Path(); h.forEach(([a, b], i) => (i ? p.lineTo(a, b) : p.moveTo(a, b))); p.closePath(); sh.holes.push(p); }
    const bv = Math.min(o.bevel ?? 0.0025, thick * 0.3), d = thick - bv * 2;
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: o.round ? 3 : 1, steps: 1, curveSegments: 6 });
    g.translate(0, 0, -d / 2);
    const plane = o.plane || 'side';
    if (plane === 'side') g.rotateY(Math.PI / 2);                 // outline x -> forward, extrusion -> across
    else if (plane === 'top') { g.rotateX(Math.PI / 2); g.rotateY(Math.PI / 2); }   // outline x -> forward, y -> right, extrusion -> up
    // 'front' needs no turn: the outline is already right and up, and it extrudes along the barrel line
    return this.put(mat, g, o.s || 0, o.u || 0, o.f || 0, o.rot || null);
  }
  // A turned shape round the barrel line: profile is [[forward, radius], ...].
  lathe(mat, profile, s = 0, u = 0, f = 0, seg = 24) {
    const g = new THREE.LatheGeometry(profile.map(([a, r]) => new THREE.Vector2(r, a)), seg);
    g.rotateX(-Math.PI / 2);
    return this.put(mat, g, s, u, f);
  }
  // A hose or wire through points [[s, u, f], ...].
  cable(mat, pts, r = 0.003) {
    const c = new THREE.CatmullRomCurve3(pts.map(([s, u, f]) => new THREE.Vector3(s, u, -f)));
    return this.put(mat, new THREE.TubeGeometry(c, Math.max(8, pts.length * 6), r, 7, false));
  }
  // Accessory rail: a strip with cross slots, along the top by default.
  rail(mat, f0, f1, s = 0, u = 0, w = 0.021) {
    this.box(mat, w * 0.74, 0.004, f1 - f0, s, u + 0.002, (f0 + f1) / 2, null, 0.0008);
    for (let f = f0 + 0.004; f < f1 - 0.003; f += 0.0102) this.box(mat, w, 0.0042, 0.0056, s, u + 0.0058, f, null, 0.0009);
    return this;
  }
  // Stencilled lettering, h tall, centred on (s, u, f). side: 'L' (left face), 'R' (right face), 'T' (top face),
  // 'F' (facing forward), 'B' (facing back).
  // Start the text with ! for yellow or # for red.
  text(str, h, s, u, f, side = 'L') {
    const L = label(str), w = h * L.aspect, g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) ? L.u1 : L.u0, uv.getY(k) ? L.v1 : L.v0);
    const rot = side === 'L' ? [0, -Math.PI / 2, 0] : side === 'R' ? [0, Math.PI / 2, 0] : side === 'T' ? [-Math.PI / 2, 0, 0] : side === 'F' ? [0, Math.PI, 0] : null;
    return this.put(sheet.mat, g, s, u, f, rot);
  }
  // Weld each material's parts and hang the results on a group. Moving pieces become child groups, listed by
  // name in group.userData.parts, each remembering its rest position in userData.home.
  build(parent = new THREE.Group(), o = {}) {
    const weld = (bins, to, off) => {
      for (const [mat, list] of bins) {
        const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
        if (list.length > 1) for (const x of list) x.dispose();
        g.userData.own = true;
        const m = new THREE.Mesh(g, mat);
        if (o.shadow && mat.isMeshStandardMaterial && !mat.transparent) { m.castShadow = true; m.receiveShadow = true; }
        if (mat.transparent || mat.isMeshBasicMaterial) m.userData.noAO = true;
        if (mat.transparent) m.renderOrder = 2;
        if (off) m.position.copy(off);
        to.add(m);
      }
      bins.clear();
    };
    weld(this.bins, parent);
    if (this.parts.size) {
      const parts = parent.userData.parts || (parent.userData.parts = {});
      for (const [name, p] of this.parts) {
        const g = new THREE.Group(); g.name = name;
        if (p.pivot) { g.position.set(p.pivot[0], p.pivot[1], -p.pivot[2]); weld(p.bins, g, g.position.clone().negate()); } else weld(p.bins, g);
        g.userData.home = g.position.clone();
        parent.add(g); parts[name] = g;
      }
      this.parts.clear();
    }
    this.into = this.bins;
    return parent;
  }
}
