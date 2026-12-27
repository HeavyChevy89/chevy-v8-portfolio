// A sculpting kit for rounded forms: bodies, limbs, helmets and the armour plates that lie over them.
//
// A Loft is a smooth skin drawn through a row of cross-sections (each a rounded outline with its own width, depth
// and squareness), with domed ends. A plate is a raised panel that follows a loft's surface: it has a thickness, a
// rounded edge, rounded corners and edges that can curve, so armour hugs the body under it instead of being a box
// set against it. Edges of plates are shaded a little darker, where grime gathers and light does not reach.
//
// Coordinates are the model's own, as in kit.js: s = to the right, u = up, f = forward (x, y, -z in Three.js).
// Angles round a loft: 0 = right, PI / 2 = front, PI = left, 3 PI / 2 = back. Along a loft, t runs 0 to 1 from the
// first section to the last; t from 0 down to -1 is the dome on the first end and 1 up to 2 the dome on the last.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const v3 = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(a[0], a[1], -a[2]));
const sp = (c, n) => Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
const crom = (a, b, c, d, k) => 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k * k * k);
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const val = (f, x) => (typeof f === 'function' ? f(x) : f);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Rounds the corners of an outline ([[a, b], ...]) by up to `b`: for the profiles of turned parts.
export function fillet(pts, b, n = 4) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], [x0, y0] = pts[i - 1], [x1, y1] = pts[i + 1];
    const l0 = Math.hypot(x - x0, y - y0), l1 = Math.hypot(x1 - x, y1 - y), r = Math.min(b, l0 / 2, l1 / 2);
    const ax = x + (x0 - x) / l0 * r, ay = y + (y0 - y) / l0 * r, bx = x + (x1 - x) / l1 * r, by = y + (y1 - y) / l1 * r;
    for (let k = 0; k <= n; k++) { const q = k / n, w = 1 - q; out.push([w * w * ax + 2 * w * q * x + q * q * bx, w * w * ay + 2 * w * q * y + q * q * by]); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// A grid of points made into a surface. `hint` is the way the first point's face should look.
function gridGeo(cols, rows, pos, nor, uv, col, hint, closed) {
  const g = new THREE.BufferGeometry(), idx = [], w = cols + 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // which way round the triangles go: tried on a square in the middle, where nothing is pinched
  const i0 = Math.floor(cols / 2), j0 = Math.floor(rows / 2), a = (j0 * w + i0) * 3, b = a + 3, c = a + w * 3;
  const A = new THREE.Vector3(pos[a], pos[a + 1], pos[a + 2]), B = new THREE.Vector3(pos[b], pos[b + 1], pos[b + 2]).sub(A), C = new THREE.Vector3(pos[c], pos[c + 1], pos[c + 2]).sub(A);
  const flip = B.cross(C).dot(hint) < 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const p = j * w + i, q = p + 1, r = p + w, s = r + 1;
    if (flip) idx.push(p, r, q, q, r, s); else idx.push(p, q, r, q, s, r);
  }
  g.setIndex(idx);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  else {
    g.computeVertexNormals();
    if (closed) {   // the first and last columns are the same line: give them one normal
      const n = g.attributes.normal;
      for (let j = 0; j <= rows; j++) {
        const p = j * w, q = p + cols, x = n.getX(p) + n.getX(q), y = n.getY(p) + n.getY(q), z = n.getZ(p) + n.getZ(q), l = Math.hypot(x, y, z) || 1;
        n.setXYZ(p, x / l, y / l, z / l); n.setXYZ(q, x / l, y / l, z / l);
      }
    }
  }
  return g;
}
// Where the rows or columns of a plate fall: close together across the rounded edge, wider across the flat.
function spacing(n, fb, e0, e1, nb) {
  fb = Math.min(0.3, fb); nb = Math.min(nb, Math.floor(n / 4));
  const a = e0 ? fb : 0, b = e1 ? 1 - fb : 1, mid = n - (e0 ? nb : 0) - (e1 ? nb : 0), out = [];
  if (e0) for (let i = 0; i < nb; i++) out.push(fb * i / nb);
  for (let i = 0; i <= mid; i++) out.push(a + (b - a) * i / mid);
  if (e1) for (let i = 1; i <= nb; i++) out.push(b + fb * i / nb);
  return out;
}

export class Loft {
  // secs: [{ at: [s, u, f], rx, rf, rb, n, nb }, ...]: the centre, the half width, the reach to the front and to the
  // back, and how square the outline is (2 = an ellipse, 4 = nearly a rounded box) in the front half and the back.
  // opt.front: with it, every section lies in the plane of `right` and `front`; without, sections stand square to
  // the line through their centres (limbs). opt.cap0, opt.cap1: how far the domes on the ends reach.
  constructor(secs, opt = {}) {
    this.n = secs.length;
    const P = secs.map((s) => v3(s.at));
    this.px = P.map((p) => p.x); this.py = P.map((p) => p.y); this.pz = P.map((p) => p.z);
    this.rx = secs.map((s) => s.rx); this.rf = secs.map((s) => s.rf ?? s.rx); this.rb = secs.map((s, i) => s.rb ?? this.rf[i]);
    this.nf = secs.map((s) => s.n ?? 2); this.nb = secs.map((s, i) => s.nb ?? this.nf[i]);
    this.right = v3(opt.right || [1, 0, 0]).normalize();
    this.front = opt.front ? v3(opt.front).normalize() : null;
    this.axis = this.front ? this.right.clone().cross(this.front).normalize() : null;
    this.cap0 = opt.cap0 || 0; this.cap1 = opt.cap1 || 0;
    // length along the centre line, so that t is a fraction of the real length
    const N = 48 * (this.n - 1); this.tab = [0]; let last = this.centre(0);
    for (let i = 1; i <= N; i++) { const p = this.centre(i / 48); this.tab.push(this.tab[i - 1] + p.distanceTo(last)); last = p; }
    this.len = this.tab[N];
    this.girth = TAU * (this.rx.reduce((a, b) => a + b) + this.rf.reduce((a, b) => a + b) / 2 + this.rb.reduce((a, b) => a + b) / 2) / (2 * this.n);
  }
  seg(q) { const i = clamp(Math.floor(q), 0, this.n - 2); return [Math.max(0, i - 1), i, i + 1, Math.min(this.n - 1, i + 2), q - i]; }
  centre(q) { const [a, b, c, d, k] = this.seg(clamp(q, 0, this.n - 1)); return new THREE.Vector3(crom(this.px[a], this.px[b], this.px[c], this.px[d], k), crom(this.py[a], this.py[b], this.py[c], this.py[d], k), crom(this.pz[a], this.pz[b], this.pz[c], this.pz[d], k)); }
  qOf(t) {
    const L = clamp(t, 0, 1) * this.len, T = this.tab; let lo = 0, hi = T.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= L) lo = m; else hi = m; }
    return (lo + (T[hi] > T[lo] ? (L - T[lo]) / (T[hi] - T[lo]) : 0)) / 48;
  }
  tOfQ(q) { const x = clamp(q, 0, this.n - 1) * 48, i = Math.min(this.tab.length - 2, Math.floor(x)); return (this.tab[i] + (this.tab[i + 1] - this.tab[i]) * (x - i)) / this.len; }
  // t where the centre line passes a height ('u'), or a place to the side ('s') or along ('f')
  tAt(axis, value) {
    const get = (q) => { const p = this.centre(q); return axis === 's' ? p.x : axis === 'u' ? p.y : -p.z; };
    let lo = 0, hi = this.n - 1; const up = get(hi) > get(lo);
    for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if ((get(m) < value) === up) lo = m; else hi = m; }
    return this.tOfQ((lo + hi) / 2);
  }
  frame(q) {
    const [a, b, c, d, k] = this.seg(q), f = (r) => crom(r[a], r[b], r[c], r[d], k), p = this.centre(q);
    let X = this.right, F = this.front, A = this.axis;
    if (!F) {
      A = this.centre(Math.min(this.n - 1, q + 0.02)).sub(this.centre(Math.max(0, q - 0.02))).normalize();
      X = this.right.clone().addScaledVector(A, -this.right.dot(A)).normalize(); F = A.clone().cross(X);
    }
    return { p, X, F, A, rx: f(this.rx), rf: f(this.rf), rb: f(this.rb), nf: f(this.nf), nb: f(this.nb) };
  }
  // a point on the skin
  base(a, t) {
    let k = 0, dir = 0, q;
    if (t < 0) { k = Math.min(1, -t); dir = -1; q = 0; } else if (t > 1) { k = Math.min(1, t - 1); dir = 1; q = this.n - 1; } else q = this.qOf(t);
    const S = this.frame(q), c = Math.cos(a), s = Math.sin(a), n = s >= 0 ? S.nf : S.nb;
    let x = S.rx * sp(c, n), z = (s >= 0 ? S.rf : S.rb) * sp(s, n), off = 0;
    if (dir) { const ph = k * Math.PI / 2, m = Math.cos(ph); x *= m; z *= m; off = dir * (dir < 0 ? this.cap0 : this.cap1) * Math.sin(ph); }
    return S.p.addScaledVector(S.X, x).addScaledVector(S.F, z).addScaledVector(S.A, off);
  }
  // the way the skin faces there
  normal(a, t) {
    const e = 2e-3, da = this.base(a + e, t).sub(this.base(a - e, t)), dt = this.base(a, t + e).sub(this.base(a, t - e)), n = da.cross(dt);
    const k = t < 0 ? -t : t > 1 ? t - 1 : 0, len = n.length();
    if (len > 1e-9) n.multiplyScalar(1 / len);
    if (k > 0.4 || len <= 1e-9) {   // near the tip of a dome the measured direction gets noisy: turn to the dome's own
      const S = this.frame(t < 0 ? 0 : this.n - 1), dir = t < 0.5 ? -1 : 1, cap = Math.max(1e-4, dir < 0 ? this.cap0 : this.cap1), ph = Math.min(1, k) * Math.PI / 2;
      const c = Math.cos(a), s = Math.sin(a), m = Math.cos(ph), rz = s >= 0 ? S.rf : S.rb;
      const g = new THREE.Vector3().addScaledVector(S.X, m * c / S.rx).addScaledVector(S.F, m * s / rz).addScaledVector(S.A, dir * Math.sin(ph) / cap).normalize();
      return len <= 1e-9 ? g : n.lerp(g, smooth((k - 0.4) / 0.4)).normalize();
    }
    return n;
  }
  // a point on the skin, or `h` above it; returned as a Three.js vector
  at(a, t, h = 0) { const p = this.base(a, t); return h ? p.addScaledVector(this.normal(a, t), h) : p; }
  // a line round the loft at t, `h` above the skin: for rims and seals
  ring(t, h = 0, n = 96) { const out = []; for (let i = 0; i < n; i++) { const a = TAU * i / n; out.push(this.at(a, val(t, a), h)); } return out; }

  // The whole skin. o: { seg, rows, k: texture repeats per metre, shade, seam: the angle the texture's seam sits at }
  mesh(o = {}) {
    const seg = o.seg || 40, rows = o.rows || clamp(Math.ceil(this.len / 0.012), 6, 90), k = o.k ?? 2.4, shade = o.shade ?? 1, seam = o.seam ?? -Math.PI / 2;
    const ts = [], capN = o.capRows || 7;
    if (this.cap0) for (let j = 0; j < capN; j++) ts.push(-1 + j / capN);
    for (let j = 0; j <= rows; j++) ts.push(j / rows);
    if (this.cap1) for (let j = 1; j <= capN; j++) ts.push(1 + j / capN);
    const pos = [], nor = [], uv = [], col = [], rep = Math.max(1, Math.round(this.girth * k));
    for (const t of ts) for (let i = 0; i <= seg; i++) {
      const a = seam + TAU * i / seg, p = this.base(a, t), n = this.normal(a, t);
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(shade, shade, shade);
      uv.push(i / seg * rep, (t < 0 ? t * this.cap0 : t > 1 ? this.len + (t - 1) * this.cap1 : t * this.len) * k);
    }
    const tm = ts[Math.floor((ts.length - 1) / 2)];
    return gridGeo(seg, ts.length - 1, pos, nor, uv, col, this.normal(seam + TAU * Math.floor(seg / 2) / seg, tm), true);
  }

  // A raised plate over the skin.
  // o.a: [a0, a1], each a number or a function of how far up the plate (0 to 1); o.closed: all the way round instead.
  // o.t: [t0, t1], each a number or a function of the angle. o.lift: thickness. o.bevel: width of the rounded edge.
  // o.cr: corner radius. o.open: edges left square ('t0', 't1', 'a0', 'a1'), for a plate that ends at a dome's pole.
  // o.dirt: how dark the edges are shaded (0 to 1). o.planar: texture laid flat across (a visor) at that many per metre.
  plate(o) {
    const lift = o.lift ?? 0.012, bevel = o.bevel ?? 0.008, sink = o.sink ?? 0.004, cr = o.cr || 0, dirt = o.dirt ?? 0.5, k = o.k ?? 2.4, open = o.open || '';
    const closed = !!o.closed, seam = o.seam ?? -Math.PI / 2;
    const aOf = (ki, kj) => (closed ? seam + TAU * ki : val(o.a[0], kj) + (val(o.a[1], kj) - val(o.a[0], kj)) * ki);
    const tOf = (a, kj) => val(o.t[0], a) + (val(o.t[1], a) - val(o.t[0], a)) * kj;
    const span = (fn) => { let l = 0, p = fn(0); for (let i = 1; i <= 10; i++) { const q = fn(i / 10); l += q.distanceTo(p); p = q; } return l; };
    const W = span((x) => this.base(aOf(x, 0.5), tOf(aOf(x, 0.5), 0.5))), H = span((y) => this.base(aOf(0.5, y), tOf(aOf(0.5, y), y)));
    const edge = Math.max(bevel, cr), nb = cr ? 6 : 4;
    const na = o.na || clamp(Math.ceil(W / 0.009), 6, 72) + (closed ? 0 : nb * 2), nt = o.nt || clamp(Math.ceil(H / 0.009), 4, 60) + nb * 2;
    const ks = closed ? Array.from({ length: na + 1 }, (_, i) => i / na) : spacing(na, edge / W, !open.includes('a0'), !open.includes('a1'), nb);
    const js = spacing(nt, edge / H, !open.includes('t0'), !open.includes('t1'), nb);
    const cols = ks.length - 1, rows = js.length - 1, w = cols + 1, B = [], N = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const a = aOf(ks[i], js[j]), t = tOf(a, js[j]); B.push(this.base(a, t)); N.push(this.normal(a, t)); }
    // how far each point is from the plate's edges, measured along the surface
    const BIG = 1e3, dl = new Float32Array(B.length), dr = new Float32Array(B.length), dd = new Float32Array(B.length), du = new Float32Array(B.length);
    for (let j = 0; j <= rows; j++) {
      let l = 0; for (let i = 0; i <= cols; i++) { if (i) l += B[j * w + i].distanceTo(B[j * w + i - 1]); dl[j * w + i] = l; }
      for (let i = 0; i <= cols; i++) dr[j * w + i] = l - dl[j * w + i];
    }
    for (let i = 0; i <= cols; i++) {
      let l = 0; for (let j = 0; j <= rows; j++) { if (j) l += B[j * w + i].distanceTo(B[(j - 1) * w + i]); dd[j * w + i] = l; }
      for (let j = 0; j <= rows; j++) du[j * w + i] = l - dd[j * w + i];
    }
    const pos = [], uv = [], col = [];
    for (let p = 0; p < B.length; p++) {
      const dx = Math.min(closed || open.includes('a0') ? BIG : dl[p], closed || open.includes('a1') ? BIG : dr[p]);
      const dy = Math.min(open.includes('t0') ? BIG : dd[p], open.includes('t1') ? BIG : du[p]);
      let d = Math.min(dx, dy);
      if (cr && dx < cr && dy < cr) d = cr - Math.hypot(cr - dx, cr - dy);
      const x = clamp(d / bevel, 0, 1), h = d <= 0 ? -sink : (lift + sink) * Math.sqrt(1 - (1 - x) * (1 - x)) - sink;
      const q = B[p].clone().addScaledVector(N[p], h), c = 1 - dirt * (1 - smooth(d / (bevel * 1.6)));
      pos.push(q.x, q.y, q.z); col.push(c, c, c);
      if (o.planar) uv.push(q.x * o.planar, q.y * o.planar); else uv.push(dl[p] * k, dd[p] * k);
    }
    const mid = Math.floor(rows / 2) * w + Math.floor(cols / 2);
    return gridGeo(cols, rows, pos, null, uv, col, N[mid], closed);
  }
}

// Gathers sculpted parts by material and welds each material's parts into one mesh.
export class Sculpt {
  constructor() { this.bins = new Map(); }
  add(mat, geo, shade = 1) {
    if (!geo.attributes.color) { const n = geo.attributes.position.count, c = new Float32Array(n * 3).fill(shade); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
    for (const key of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(key)) geo.deleteAttribute(key);
    if (!this.bins.has(mat)) this.bins.set(mat, []);
    this.bins.get(mat).push(geo);
    return geo;
  }
  loft(mat, loft, o) { this.add(mat, loft.mesh(o)); return loft; }
  plate(mat, loft, o) { this.add(mat, loft.plate(o)); }
  // a round bar or hose through points ([s, u, f] or vectors)
  tube(mat, pts, r, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(v3), !!o.closed, 'centripetal');
    return this.add(mat, new THREE.TubeGeometry(c, o.seg || Math.max(12, pts.length * 6), r, o.radial || 12, !!o.closed), o.shade);
  }
  // a turned part: `prof` is [[radius, height], ...] from the base up, set at `at` and pointing along `dir`
  turn(mat, prof, at, dir = [0, 1, 0], seg = 32, shade = 1) {
    const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-5), h)), seg);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(dir).normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(v3(at), q, new THREE.Vector3(1, 1, 1)));
    return this.add(mat, g, shade);
  }
  ball(mat, r, at, sc = [1, 1, 1], shade = 1) {
    const g = new THREE.SphereGeometry(r, 28, 18); g.scale(sc[0], sc[1], sc[2]); const p = v3(at); g.translate(p.x, p.y, p.z);
    return this.add(mat, g, shade);
  }
  build(parent = new THREE.Group()) {
    for (const [mat, list] of this.bins) { const g = list.length === 1 ? list[0] : mergeGeometries(list, false); parent.add(new THREE.Mesh(g, mat)); }
    return parent;
  }
}
