// audio.js — sound effects and music, played with the Web Audio API.
//
// The guns, the pump, the magazines, the bolts and the dash are recordings (samples.js, cut from the four
// recordings Chevy supplied) with a science-fiction layer made from them and added on top: a ringing filter that
// sweeps through the recording, plus arcs, power tones and low drops. Settings has a slider for how much of that
// layer is heard, and a switch back to the fully synthesised sounds. Everything else is synthesised here.
//
// Sound effects are built from layers (a crack, a body, a low thump, a tail) through a saturator and a
// generated room reverb, so guns hit hard and ring in the hall. Music is a small step sequencer with its own
// drum, bass, pluck, pad and lead voices, playing written tracks: a menu theme, one track per mission (a calm
// layer for exploring and a driving layer that comes in with combat), and a faster one for bosses and hold-outs.
import { G } from './state.js';
import { SAMPLES } from './samples.js';

// The recordings are WAV files written out as text. Read each one into plain numbers, once.
function readWav(b64) {
  const s = atob(b64), n = s.length, u = new Uint8Array(n);
  for (let i = 0; i < n; i++) u[i] = s.charCodeAt(i);
  const v = new DataView(u.buffer);
  let p = 12, rate = 48000;
  while (p + 8 <= n) {
    const id = s.slice(p, p + 4), len = v.getUint32(p + 4, true);
    if (id === 'fmt ') rate = v.getUint32(p + 12, true);
    if (id === 'data') { const out = new Float32Array(len >> 1); for (let i = 0; i < out.length; i++) out[i] = v.getInt16(p + 8 + i * 2, true) / 32768; return { rate, data: out }; }
    p += 8 + len + (len & 1);
  }
  throw new Error('not a WAV file');
}
let PCM = null;
function recordings() {
  if (!PCM) { PCM = {}; try { for (const k of Object.keys(SAMPLES)) PCM[k] = readWav(SAMPLES[k]); } catch (e) { PCM = {}; console.warn('Recorded sounds could not be read; using the synthesised ones.', e); } }
  return PCM;
}

const lerp = (a, b, k) => a + (b - a) * k;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const deg = (d) => MINOR[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

// ---- the written music ----------------------------------------------------------------
// bars: one chord a bar, as [semitones above the key note, 'm' minor or 'M' major].
// Each layer plays a voice from a pattern of 16 steps a bar (several patterns take turns, one a bar).
//   drums: x = hit, o = open hat.   notes: a digit picks a chord tone (0 root, 1 third, 2 fifth, 3 octave, 4 third above, 5 fifth above, 6 two octaves).
//   lead: written out bar by bar as [step, scale degree, length in steps].
// a / b: the layer's level while exploring and in full combat.
const TRACKS = {
  menu: {
    bpm: 76, key: 50, bars: [[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M'], [0, 'm'], [8, 'M'], [5, 'm'], [7, 'M']],
    layers: [
      { v: 'pad', a: 0.5, b: 0.5 },
      { v: 'pluck', a: 0.5, b: 0.5, oct: 12, pat: ['0.2.3.2.4.2.3.2.', '0.2.3.2.4.2.5.4.'] },
      { v: 'sub', a: 0.6, b: 0.6, len: 12, pat: ['0...............'] },
      { v: 'kick', a: 0.3, b: 0.3, pat: ['x.........x.....'] },
      { v: 'lead', a: 0.32, b: 0.32, oct: 12, mel: [
        [[0, 4, 7], [8, 2, 4], [12, 3, 4]], [[0, 2, 8], [8, 7, 8]], [[0, 6, 7], [8, 4, 4], [12, 6, 4]], [[0, 3, 8], [8, 1, 8]],
        [[0, 4, 7], [8, 7, 4], [12, 6, 4]], [[0, 5, 8], [8, 7, 8]], [[0, 3, 7], [8, 5, 4], [12, 4, 4]], [[0, 4, 8], [8, 1, 8]]] },
    ],
  },
  m1: {
    bpm: 104, key: 50, bars: [[0, 'm'], [0, 'm'], [8, 'M'], [10, 'M'], [0, 'm'], [0, 'm'], [5, 'm'], [7, 'M']],
    layers: [
      { v: 'pad', a: 0.38, b: 0.22 },
      { v: 'pluck', a: 0.5, b: 0.28, oct: 12, pat: ['0...3...2...4.3.', '0...2...3...2...'] },
      { v: 'sub', a: 0.6, b: 0, len: 5, pat: ['0.......0.....0.'] },
      { v: 'rim', a: 0.3, b: 0, pat: ['x..x..x.....x...', 'x..x..x...x.x...'] },
      { v: 'kick', a: 0.45, b: 0, pat: ['x...............'] },
      { v: 'kick', a: 0, b: 0.9, pat: ['x...x...x...x...'] },
      { v: 'snare', a: 0, b: 0.7, pat: ['....x.......x...', '....x.......x.xx'] },
      { v: 'hat', a: 0, b: 0.28, pat: ['x.xxx.xxx.xxx.xx'] },
      { v: 'bass', a: 0, b: 0.7, pat: ['0.00.00.0.002.03'] },
      { v: 'stab', a: 0, b: 0.4, oct: 0, pat: ['3..4..5.3..2..4.', '3..4..5.6...5.4.'] },
    ],
  },
  m2: {
    bpm: 120, key: 52, bars: [[0, 'm'], [3, 'M'], [10, 'M'], [8, 'M'], [0, 'm'], [3, 'M'], [10, 'M'], [7, 'M']],
    layers: [
      { v: 'pad', a: 0.4, b: 0.22 },
      { v: 'pluck', a: 0.5, b: 0.32, oct: 12, pat: ['0.2.3.2.4.2.3.2.'] },
      { v: 'sub', a: 0.6, b: 0, len: 5, pat: ['0.....0...0.....'] },
      { v: 'hat', a: 0.2, b: 0, pat: ['x...x...x...x...'] },
      { v: 'kick', a: 0.42, b: 0, pat: ['x.......x.......'] },
      { v: 'kick', a: 0, b: 0.9, pat: ['x...x...x...x.x.'] },
      { v: 'snare', a: 0, b: 0.7, pat: ['....x.......x...'] },
      { v: 'hat', a: 0, b: 0.22, pat: ['xxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxx.o.'] },
      { v: 'bass', a: 0, b: 0.7, pat: ['0.0.0.0.0.0.2.3.'] },
      { v: 'lead', a: 0, b: 0.4, oct: 12, mel: [
        [[0, 4, 4], [4, 7, 4], [8, 6, 4], [12, 4, 4]], [[0, 6, 6], [6, 4, 2], [8, 2, 8]], [[0, 3, 4], [4, 6, 4], [8, 8, 8]], [[0, 7, 6], [6, 9, 2], [8, 7, 4], [12, 5, 4]],
        [[0, 4, 4], [4, 7, 4], [8, 9, 4], [12, 8, 4]], [[0, 9, 6], [6, 6, 2], [8, 4, 8]], [[0, 3, 4], [4, 6, 4], [8, 8, 4], [12, 10, 4]], [[0, 11, 8], [8, 8, 4], [12, 4, 4]]] },
    ],
  },
  // Mission 3: slower and emptier than the others on the way in, a clock ticking under it
  m3: {
    bpm: 92, key: 47, bars: [[0, 'm'], [0, 'm'], [1, 'M'], [0, 'm'], [0, 'm'], [8, 'M'], [1, 'M'], [7, 'M']],
    layers: [
      { v: 'pad', a: 0.42, b: 0.24 },
      { v: 'sub', a: 0.65, b: 0, len: 10, pat: ['0...............'] },
      { v: 'rim', a: 0.26, b: 0.12, pat: ['x...x...x...x...'] },
      { v: 'pluck', a: 0.4, b: 0.26, oct: 12, pat: ['0.....2.....3...', '0.....2...4.3...'] },
      { v: 'kick', a: 0, b: 0.9, pat: ['x...x...x...x...'] },
      { v: 'snare', a: 0, b: 0.7, pat: ['....x.......x...', '....x.....x.x...'] },
      { v: 'hat', a: 0, b: 0.24, pat: ['x.x.x.x.x.x.x.x.'] },
      { v: 'bass', a: 0, b: 0.7, pat: ['0..0..0.0..0..03'] },
      { v: 'stab', a: 0, b: 0.36, oct: 0, pat: ['3.....4.....5...', '3.....4...6.5...'] },
    ],
  },
  // the last fight: faster and heavier than the Hauler's
  final: {
    bpm: 148, key: 45, min: 0.95, bars: [[0, 'm'], [0, 'm'], [1, 'M'], [0, 'm'], [0, 'm'], [8, 'M'], [5, 'm'], [7, 'M']],
    layers: [
      { v: 'pad', a: 0.22, b: 0.22 },
      { v: 'kick', a: 1, b: 1, pat: ['x...x...x...x...', 'x...x...x...x.x.'] },
      { v: 'snare', a: 0.78, b: 0.78, pat: ['....x.......x...', '....x.......x...', '....x.......x...', '....x..x.x..xxxx'] },
      { v: 'hat', a: 0.24, b: 0.24, pat: ['xxxxxxxxxxxxxxxx'] },
      { v: 'hat', a: 0.2, b: 0.2, pat: ['..o...o...o...o.'] },
      { v: 'bass', a: 0.75, b: 0.75, pat: ['00300030003000303', '0030003000355303'].map((p) => p.slice(0, 16)) },
      { v: 'stab', a: 0.4, b: 0.4, oct: 0, pat: ['3..3..3.3..3..4.', '3..3..3.5..5..4.'] },
      { v: 'chord', a: 0.4, b: 0.4, pat: ['x.......x.......', 'x.......x...x...'] },
      { v: 'lead', a: 0.42, b: 0.42, oct: 12, mel: [
        [[0, 7, 6], [6, 6, 2], [8, 4, 8]], [[0, 7, 6], [6, 9, 2], [8, 8, 8]], [[0, 5, 4], [4, 6, 4], [8, 8, 8]], [[0, 7, 8], [8, 4, 8]],
        [[0, 11, 6], [6, 9, 2], [8, 8, 8]], [[0, 9, 4], [4, 8, 4], [8, 6, 8]], [[0, 5, 4], [4, 7, 4], [8, 8, 4], [12, 10, 4]], [[0, 11, 8], [8, 9, 4], [12, 7, 4]]] },
    ],
  },
  boss: {
    bpm: 138, key: 48, min: 0.9, bars: [[0, 'm'], [0, 'm'], [8, 'M'], [7, 'M'], [0, 'm'], [0, 'm'], [5, 'm'], [7, 'M']],
    layers: [
      { v: 'pad', a: 0.25, b: 0.25 },
      { v: 'kick', a: 1, b: 1, pat: ['x...x...x...x...'] },
      { v: 'snare', a: 0.75, b: 0.75, pat: ['....x.......x...', '....x.......x.x.', '....x.......x...', '....x..x.x..xxxx'] },
      { v: 'hat', a: 0.24, b: 0.24, pat: ['x.x.x.x.x.x.x.x.'] },
      { v: 'hat', a: 0.2, b: 0.2, pat: ['..o...o...o...o.'] },
      { v: 'bass', a: 0.7, b: 0.7, pat: ['0303030303030303'] },
      { v: 'pluck', a: 0.3, b: 0.3, oct: 12, pat: ['0234023402340234'] },
      { v: 'chord', a: 0.42, b: 0.42, pat: ['x.....x.....x...', 'x.....x...x.x...'] },
      { v: 'lead', a: 0.4, b: 0.4, oct: 12, mel: [
        [[0, 4, 8], [8, 2, 8]], [[0, 3, 4], [4, 2, 4], [8, 7, 8]], [[0, 5, 8], [8, 7, 8]], [[0, 4, 8], [8, 8, 8]],
        [[0, 7, 6], [6, 9, 2], [8, 11, 8]], [[0, 10, 4], [4, 9, 4], [8, 7, 8]], [[0, 5, 8], [8, 3, 8]], [[0, 4, 8], [8, 8, 8]]] },
    ],
  },
};

// ---- one engine per audio context (the live one, or an offline one for the sound tests) ----
function makeEngine(ctx) {
  const sr = ctx.sampleRate;
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const sum = gain(1), vol = gain(G.settings.vol), sfx = gain(0.8), music = gain(0.46);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -15; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.07;
  // outdoors there is no air: everything but the music is heard through the suit, dull and close
  const muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000;
  sfx.connect(muffle); muffle.connect(sum); music.connect(sum); sum.connect(comp); comp.connect(lim); lim.connect(vol); vol.connect(ctx.destination);

  // the room: a generated impulse response, a metal hall about two seconds long
  const ir = ctx.createBuffer(2, Math.floor(sr * 2.1), sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, n = Math.random() * 2 - 1, a = 0.55 - Math.min(0.42, t * 0.3);   // the tail gets darker as it dies
      lp += (n - lp) * a;
      d[i] = t < 0.012 ? 0 : lp * Math.exp(-t * 3.1) * 1.6;
    }
    for (const [t, v] of [[0.019, 0.7], [0.031, -0.5], [0.047, 0.45], [0.068, -0.3], [0.093, 0.25]]) d[Math.floor((t + ch * 0.004) * sr)] += v;
  }
  const rev = ctx.createConvolver(); rev.buffer = ir;
  const revIn = gain(1), revRet = gain(0.42);
  revIn.connect(rev); rev.connect(revRet); revRet.connect(muffle);
  const room = gain(0.13); sfx.connect(room); room.connect(revIn);                       // a little of the room on every sound
  // the music's echo and its share of the room
  const echo = ctx.createDelay(1.5), fb = gain(0.36), echoTone = ctx.createBiquadFilter(), echoIn = gain(1), echoOut = gain(0.45);
  echoTone.type = 'lowpass'; echoTone.frequency.value = 2400;
  echoIn.connect(echo); echo.connect(echoTone); echoTone.connect(fb); fb.connect(echo); echoTone.connect(echoOut); echoOut.connect(music);
  const mRoom = gain(0.1); music.connect(mRoom); mRoom.connect(revIn);

  const noiseBuf = ctx.createBuffer(1, sr * 2, sr);
  { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const curves = new Map();
  function shaper(k) {
    if (!curves.has(k)) { const c = new Float32Array(1024), n = Math.tanh(k); for (let i = 0; i < 1024; i++) c[i] = Math.tanh(k * (i / 511.5 - 1)) / n; curves.set(k, c); }
    const s = ctx.createWaveShaper(); s.curve = curves.get(k); return s;
  }

  // ---- building blocks ----
  function env(g, t, v, dur, a = 0.003) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.012));
  }
  function osc(d, type, f0, f1, dur, v, t, a) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur);
    env(g, t, v, dur, a); o.connect(g); g.connect(d); o.start(t); o.stop(t + dur + 0.03);
    return o;
  }
  function nz(d, dur, v, ft, f0, f1, q, t, a) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = ft; f.Q.value = q || 0.7; f.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, v, dur, a); s.connect(f); f.connect(g); g.connect(d);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03);
  }
  const wet = (node, amount) => { const g = gain(amount); node.connect(g); g.connect(revIn); };
  // a short metallic knock: latches, bolts, magazines
  function clack(d, t, f, v, dur = 0.03) {
    nz(d, dur, v, 'bandpass', f, f * 0.8, 3, t); osc(d, 'square', f * 0.31, f * 0.27, dur * 0.7, v * 0.25, t); nz(d, 0.008, v * 0.8, 'highpass', 5000, 5000, 0.7, t);
  }
  // A gunshot in layers. o: crack [level, tone, length], body [level, from, to, length], thump [level, from, to, length],
  // tail [level, tone, length], drive (how hard the saturator is pushed), room (how much goes to the reverb).
  function shot(d, t, o) {
    const p = 0.95 + Math.random() * 0.1, pre = gain(1), sh = shaper(o.drive || 3), out = gain(o.level || 1);
    pre.connect(sh); sh.connect(out); out.connect(d); wet(out, o.room || 0.3);
    const c = o.crack, b = o.body, th = o.thump, tl = o.tail;
    if (c) { nz(pre, c[2], c[0], 'highpass', c[1] * p, c[1] * p, 0.7, t, 0.0008); nz(pre, 0.004, c[0] * 1.2, 'bandpass', 1200, 1200, 0.5, t, 0.0005); }
    if (b) nz(pre, b[3], b[0], 'lowpass', b[1] * p, b[2] * p, 0.9, t, 0.001);
    if (th) osc(pre, 'sine', th[1] * p, th[2] * p, th[3], th[0], t, 0.002);
    if (tl) nz(out, tl[2], tl[0], 'lowpass', tl[1], tl[1] * 0.35, 0.5, t + 0.015, 0.03);
    return pre;
  }

  // ---- recordings ----
  const SMP = {};
  for (const [k, w] of Object.entries(recordings())) { const b = ctx.createBuffer(1, w.data.length, w.rate); b.getChannelData(0).set(w.data); SMP[k] = b; }
  // Play a recording. o: rate (speed, which is also pitch), vary (random change of rate, 0.03 = 3%), v (level),
  // off (start this far in, seconds of the recording), dur (seconds of the recording to play), rel (fade-out, seconds heard),
  // hp / lp (cut below / above this frequency), room (share sent to the reverb), drop (sci-fi: the sound starts this much
  // higher and falls to its own pitch in 0.06 s, scaled by the slider). Returns the node the sound leaves by.
  function smp(d, t, name, o = {}) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), buf = SMP[name];
    const rate = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * (o.vary ?? 0.03)), off = o.off || 0, v = o.v ?? 1;
    const len = Math.min(o.dur || 99, buf.duration - off) / rate;
    s.buffer = buf; s.playbackRate.value = rate;
    if (o.drop && sci()) { s.playbackRate.setValueAtTime(rate * (1 + o.drop * sci()), t); s.playbackRate.exponentialRampToValueAtTime(rate, t + 0.06); }
    let node = s;
    for (const [type, f] of [['highpass', o.hp], ['lowpass', o.lp]]) if (f) { const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f; q.Q.value = 0.7; node.connect(q); node = q; }
    g.gain.setValueAtTime(v, t);
    if (o.dur) { const rel = Math.min(o.rel || 0.05, len * 0.8); g.gain.setValueAtTime(v, t + len - rel); g.gain.linearRampToValueAtTime(0, t + len); }
    node.connect(g); g.connect(d); if (o.room) wet(g, o.room);
    s.start(t, off); s.stop(t + len + 0.02); g.src = s;
    return g;
  }
  // How much of the science-fiction layer is heard: 0 = the bare recording, 1 = as designed (the slider's middle), 2 = heavy.
  const sci = () => Math.max(0, Math.min(1, G.settings.scifi ?? 0.5)) * 2;
  // The "zing": the recording itself, heard through two narrow ringing filters that sweep from f0 to f1.
  function zing(src, d, t, f0, f1, dur, q, v) {
    const k = sci(); if (!k) return;
    const g = ctx.createGain(); env(g, t, v * k, dur, 0.004); g.connect(d); wet(g, 0.25);
    for (const m of [1, 1.5]) {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(f0 * m, t); f.frequency.exponentialRampToValueAtTime(f1 * m, t + dur);
      src.connect(f); f.connect(g);
    }
  }
  // The "charge": the recording multiplied by a falling hum, which makes its tail buzz like a discharge.
  function charge(src, d, t, f0, f1, dur, v) {
    const k = sci(); if (!k) return;
    const m = ctx.createGain(), o = ctx.createOscillator(), g = ctx.createGain();
    m.gain.value = 0; o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(m.gain);
    env(g, t, v * k, dur, 0.02); src.connect(m); m.connect(g); g.connect(d); o.start(t); o.stop(t + dur + 0.05);
  }
  // A tone that belongs to the science-fiction layer (same arguments as osc, level scaled by the slider).
  const tone = (d, type, f0, f1, dur, v, t, a) => { const k = sci(); if (k) osc(d, type, f0, f1, dur, v * k, t, a); };
  let ringing = null;      // the last carbine shot still sounding: the next shot pulls its tail down, as in a real burst
  let ringS = null, ringL = null;   // the same for the Hornet and the Bulwark
  let puff = 0;            // which of the two dash recordings is next

  // The same effects built on the recordings. Each takes (destination, start time, options); o.rate re-pitches it.
  const REC = {
    carbine: (d, t) => {
      if (ringing) ringing.gain.setTargetAtTime(0.3, t, 0.04);
      const g = smp(d, t, 'shot_ar', { v: 0.68, hp: 50, room: 0.22, drop: 0.22 }); ringing = g;
      osc(d, 'sine', 200, 70, 0.08, 0.5, t, 0.002);
      zing(g, d, t, 3600, 620, 0.13, 5, 6);
      tone(d, 'sawtooth', 2100 * (0.9 + Math.random() * 0.2), 330, 0.06, 0.16, t, 0.001);                        // the coil arcing
    },
    pistol: (d, t) => {
      const g = smp(d, t, 'shot_ar', { rate: 1.2, v: 0.62, hp: 90, dur: 0.62, rel: 0.3, room: 0.3, drop: 0.15 });
      osc(d, 'sine', 210, 66, 0.1, 0.5, t, 0.002);
      zing(g, d, t, 4800, 1200, 0.08, 5, 4.5);
      clack(d, t + 0.05, 3600, 0.1, 0.02);
    },
    breaker: (d, t) => {
      const g = smp(d, t, 'shot_sg', { v: 0.9, room: 0.4, drop: 0.12 });
      osc(d, 'sine', 135, 33, 0.34, 1.3, t, 0.002); osc(d, 'sine', 62, 30, 0.42, 0.5, t, 0.004);                   // weight under the recording
      zing(g, d, t, 1700, 190, 0.3, 4, 5);
      tone(d, 'sawtooth', 190, 46, 0.26, 0.3, t, 0.004);                                                        // a low electric growl
    },
    railer: (d, t) => {
      const g = smp(d, t, 'shot_sg', { rate: 0.7, v: 0.78, room: 0.5, drop: 0.3 });
      smp(d, t, 'shot_ar', { rate: 0.85, v: 0.42, hp: 400, dur: 0.5, rel: 0.3 });                                 // a sharper crack on top
      osc(d, 'sine', 98, 25, 0.62, 1.0, t, 0.002); osc(d, 'sine', 150, 40, 0.3, 0.6, t, 0.002);
      zing(g, d, t, 5200, 240, 0.45, 4, 7); charge(g, d, t + 0.03, 150, 48, 1.1, 0.4);
      tone(d, 'sawtooth', 3400, 60, 0.42, 0.55, t, 0.001); tone(d, 'square', 1700, 110, 0.3, 0.18, t, 0.001);     // the discharge down the rails
      tone(d, 'sine', 240, 1650, 0.85, 0.045, t + 0.28, 0.2); tone(d, 'triangle', 481, 3300, 0.85, 0.016, t + 0.28, 0.2);   // the capacitors refilling
    },
    smg: (d, t) => {
      // the rifle recording played fast and high, each shot cutting the last one short: a tight, buzzing burst
      if (ringS) { ringS.gain.setTargetAtTime(0.08, t, 0.012); ringS.src.stop(t + 0.12); }
      const g = smp(d, t, 'shot_ar', { rate: 1.45, v: 0.5, hp: 150, room: 0.14, drop: 0.2, vary: 0.05 }); ringS = g;
      osc(d, 'sine', 270, 110, 0.04, 0.3, t, 0.002);
      zing(g, d, t, 5600, 1500, 0.055, 5, 4.5);
      tone(d, 'square', 3100 * (0.92 + Math.random() * 0.16), 900, 0.03, 0.045, t, 0.001);
    },
    lmg: (d, t) => {
      // the same recording slowed down, with weight under it and the belt stepping after each shot
      if (ringL) ringL.gain.setTargetAtTime(0.3, t, 0.05);
      const g = smp(d, t, 'shot_ar', { rate: 0.76, v: 0.8, hp: 40, room: 0.3, drop: 0.14 }); ringL = g;
      osc(d, 'sine', 150, 46, 0.16, 0.9, t, 0.002); osc(d, 'sine', 78, 38, 0.2, 0.4, t, 0.004);
      zing(g, d, t, 2300, 320, 0.2, 4, 5.5);
      tone(d, 'sawtooth', 240, 70, 0.14, 0.2, t, 0.003);
      clack(d, t + 0.07, 2100, 0.1, 0.02);
    },
    lancer: (d, t) => {
      shot(d, t, { crack: [0.5, 1500, 0.04], body: [0.7, 1600, 190, 0.3], thump: [1.15, 155, 38, 0.38], tail: [0.2, 700, 1.0], drive: 3.5, room: 0.5 });
      const g = smp(d, t + 0.01, 'dash2', { rate: 0.62, v: 0.75, room: 0.3 });                                   // the launch gas: the air burst, slowed down
      zing(g, d, t + 0.02, 500, 2600, 0.5, 3, 12);                                                              // the motor lighting
    },
    dash: (d, t) => {
      const g = smp(d, t, (puff++ & 1) ? 'dash2' : 'dash1', { v: 0.95, room: 0.3 });
      osc(d, 'sine', 150, 36, 0.3, 1.1, t, 0.002); osc(d, 'sine', 84, 40, 0.22, 0.5, t, 0.004); nz(d, 0.02, 0.4, 'highpass', 2200, 2200, 0.7, t, 0.0008);     // the kick
      zing(g, d, t + 0.02, 420, 3000, 0.42, 3, 4.5);                                                             // thrusters winding up
      tone(d, 'sawtooth', 84, 300, 0.2, 0.35, t, 0.01);
    },
    magOut: (d, t, o) => { smp(d, t, 'mag_out', { rate: o.rate, v: 0.44, hp: 160 }); },
    magIn: (d, t, o) => {
      const r = o.rate || 1; smp(d, t, 'mag_in', { rate: r, v: 0.52, hp: 160 });
      tone(d, 'sine', 520 * r, 1040 * r, 0.14, 0.04, t + 0.13 / r, 0.03); tone(d, 'triangle', 1040 * r, 2080 * r, 0.14, 0.013, t + 0.13 / r, 0.03);                                         // the gun reading the fresh magazine
    },
    boltBack: (d, t, o) => { smp(d, t, 'pump_back', { rate: 1.3 * (o.rate || 1), off: 0.06, v: 0.45, hp: 200 }); },
    boltFwd: (d, t, o) => { smp(d, t, 'bolt', { rate: 0.95 * (o.rate || 1), off: 0.02, v: 0.55, hp: 160 }); },
    slideFwd: (d, t) => { smp(d, t, 'bolt', { rate: 1.35, off: 0.02, dur: 0.4, rel: 0.2, v: 0.45, hp: 250 }); },
    pumpBack: (d, t) => { smp(d, t + 0.015, 'pump_back', { v: 0.62, hp: 120 }); },
    pumpFwd: (d, t) => { smp(d, t + 0.01, 'pump_fwd', { v: 0.68, hp: 120 }); },
    shellIn: (d, t) => { smp(d, t, 'mag_in', { rate: 1.3, off: 0.07, dur: 0.2, rel: 0.1, v: 0.42, hp: 200 }); },
    lanceLock: (d, t) => { smp(d, t, 'mag_in', { rate: 0.62, off: 0.06, v: 0.7 }); osc(d, 'sine', 125, 58, 0.14, 0.5, t + 0.07); },
    coverUp: (d, t) => { smp(d, t, 'bolt', { rate: 1.15, off: 0.02, dur: 0.3, rel: 0.15, v: 0.4, hp: 250 }); },
    coverDown: (d, t) => { smp(d, t, 'pump_fwd', { rate: 0.72, v: 0.7, hp: 90 }); osc(d, 'sine', 160, 64, 0.09, 0.45, t + 0.03); },
  };
  for (const [name, need] of Object.entries({ carbine: 'shot_ar', pistol: 'shot_ar', smg: 'shot_ar', lmg: 'shot_ar', coverUp: 'bolt', coverDown: 'pump_fwd', breaker: 'shot_sg', railer: 'shot_sg', lancer: 'dash2', dash: 'dash1', magOut: 'mag_out', magIn: 'mag_in',
    boltBack: 'pump_back', boltFwd: 'bolt', slideFwd: 'bolt', pumpBack: 'pump_back', pumpFwd: 'pump_fwd', shellIn: 'mag_in', lanceLock: 'mag_in' })) if (!SMP[need] || (name === 'railer' && !SMP.shot_ar) || (name === 'dash' && !SMP.dash2)) delete REC[name];

  // ---- synthesised sound effects: each takes (destination, start time) ----
  const SOUNDS = {
    pistol: (d, t) => { shot(d, t, { crack: [0.9, 2600, 0.03], body: [0.85, 3400, 420, 0.12], thump: [0.95, 230, 62, 0.11], tail: [0.2, 1500, 0.5], drive: 3, room: 0.34 }); clack(d, t + 0.05, 3600, 0.12, 0.02); },
    breaker: (d, t) => {
      shot(d, t, { crack: [1.0, 1700, 0.05], body: [1.25, 2800, 170, 0.32], thump: [1.35, 135, 33, 0.34], tail: [0.4, 950, 1.2], drive: 4.5, room: 0.55, level: 1.1 });
      osc(d, 'sine', 62, 30, 0.42, 0.55, t, 0.004);
    },
    carbine: (d, t) => {
      const pre = shot(d, t, { crack: [0.55, 3600, 0.018], body: [0.55, 4400, 800, 0.065], thump: [0.7, 200, 78, 0.07], tail: [0.09, 1900, 0.24], drive: 2.6, room: 0.2, level: 0.8 });
      const p = 0.9 + Math.random() * 0.2; osc(pre, 'sawtooth', 2100 * p, 330, 0.06, 0.22, t, 0.001);          // the arc
    },
    smg: (d, t) => { shot(d, t, { crack: [0.5, 4200, 0.012], body: [0.45, 5200, 1100, 0.04], thump: [0.5, 260, 110, 0.04], tail: [0.05, 2400, 0.12], drive: 2.4, room: 0.14, level: 0.7 }); },
    lmg: (d, t) => { shot(d, t, { crack: [0.8, 2600, 0.03], body: [0.9, 3200, 420, 0.13], thump: [1.1, 150, 46, 0.16], tail: [0.2, 1300, 0.5], drive: 3.4, room: 0.3 }); clack(d, t + 0.07, 2100, 0.12, 0.02); },
    lancer: (d, t) => {
      shot(d, t, { crack: [0.5, 1500, 0.04], body: [0.95, 1600, 190, 0.42], thump: [1.15, 155, 38, 0.38], tail: [0.32, 700, 1.0], drive: 3.5, room: 0.5 });
      nz(d, 0.55, 0.3, 'bandpass', 800, 3400, 1.2, t + 0.02, 0.05);                                             // the motor lighting
    },
    railer: (d, t) => {
      const pre = shot(d, t, { crack: [1.2, 3000, 0.04], body: [0.95, 5200, 280, 0.36], thump: [1.45, 98, 25, 0.62], tail: [0.45, 1200, 1.5], drive: 5, room: 0.6, level: 1.15 });
      osc(pre, 'sawtooth', 3400, 60, 0.42, 0.45, t, 0.001); osc(d, 'square', 1700, 110, 0.3, 0.1, t, 0.001);    // the discharge down the rails
      osc(d, 'sine', 240, 1650, 0.85, 0.035, t + 0.28, 0.2); osc(d, 'triangle', 481, 3300, 0.85, 0.012, t + 0.28, 0.2);   // the capacitors refilling
    },
    explode: (d, t) => {
      shot(d, t, { crack: [0.8, 1400, 0.06], body: [1.3, 2600, 60, 1.0], thump: [1.3, 105, 23, 0.9], tail: [0.5, 800, 1.7], drive: 4, room: 0.7, level: 1.1 });
      for (let k = 0; k < 6; k++) nz(d, 0.04, 0.1 + Math.random() * 0.12, 'bandpass', 1500 + Math.random() * 3000, 900, 2, t + 0.12 + Math.random() * 0.6);   // debris
    },
    dash: (d, t) => {
      // suit thrusters: a hard kick, a rush of gas up and away, and a low growl under it
      const pre = shot(d, t, { crack: [0.5, 2200, 0.02], body: [0.8, 900, 3800, 0.13], thump: [1.2, 150, 36, 0.3], tail: [0.2, 1100, 0.5], drive: 3.5, room: 0.35 });
      nz(pre, 0.36, 0.55, 'bandpass', 3000, 280, 1.1, t + 0.09, 0.02); osc(pre, 'sawtooth', 84, 300, 0.2, 0.3, t, 0.01); osc(d, 'sine', 300, 90, 0.3, 0.2, t + 0.1, 0.02);
    },
    // reloads and actions
    rlStart: (d, t) => { nz(d, 0.14, 0.07, 'bandpass', 700, 1100, 0.7, t, 0.03); },
    magOut: (d, t) => { clack(d, t, 2500, 0.3, 0.025); nz(d, 0.09, 0.1, 'highpass', 2600, 1800, 0.7, t + 0.02, 0.01); },
    magIn: (d, t) => { nz(d, 0.05, 0.1, 'highpass', 1800, 2600, 0.7, t, 0.02); clack(d, t + 0.04, 1500, 0.5, 0.035); osc(d, 'sine', 190, 90, 0.06, 0.4, t + 0.04); },
    boltBack: (d, t) => { clack(d, t, 2900, 0.4, 0.03); nz(d, 0.07, 0.16, 'bandpass', 1400, 800, 1.5, t + 0.01); },
    boltFwd: (d, t) => { clack(d, t, 3400, 0.5, 0.03); osc(d, 'sine', 250, 120, 0.05, 0.4, t); },
    slideFwd: (d, t) => { clack(d, t, 3200, 0.45, 0.03); osc(d, 'sine', 320, 150, 0.045, 0.35, t); },
    pumpBack: (d, t) => { nz(d, 0.09, 0.45, 'bandpass', 950, 520, 1.6, t, 0.004); clack(d, t + 0.07, 2100, 0.5, 0.03); osc(d, 'sine', 170, 90, 0.05, 0.35, t + 0.07); },
    pumpFwd: (d, t) => { nz(d, 0.075, 0.45, 'bandpass', 600, 1150, 1.6, t, 0.004); clack(d, t + 0.06, 2700, 0.6, 0.03); osc(d, 'sine', 210, 95, 0.06, 0.45, t + 0.06); },
    shellIn: (d, t) => { clack(d, t, 1300, 0.36, 0.03); osc(d, 'sine', 210, 110, 0.045, 0.35, t); clack(d, t + 0.05, 2400, 0.16, 0.02); },
    coverUp: (d, t) => { clack(d, t, 2600, 0.3, 0.02); nz(d, 0.1, 0.12, 'bandpass', 900, 1600, 1.2, t + 0.02, 0.01); clack(d, t + 0.13, 1500, 0.25, 0.03); },
    coverDown: (d, t) => { clack(d, t, 1100, 0.6, 0.045); osc(d, 'sine', 170, 70, 0.08, 0.5, t); clack(d, t + 0.03, 2800, 0.25, 0.02); },
    beltIn: (d, t) => { for (let k = 0; k < 4; k++) clack(d, t + k * 0.045, 3800 + Math.random() * 1500, 0.1, 0.012); },
    lanceIn: (d, t) => { nz(d, 0.3, 0.5, 'bandpass', 480, 1500, 1.4, t, 0.05); },
    lanceLock: (d, t) => { clack(d, t, 900, 0.6, 0.05); osc(d, 'sine', 125, 58, 0.14, 0.6, t); clack(d, t + 0.07, 2600, 0.3, 0.025); },
    brass: (d, t) => { const f = 4300 + Math.random() * 1800; osc(d, 'sine', f, f * 0.98, 0.07, 0.05, t, 0.001); osc(d, 'sine', f * 1.31, f * 1.3, 0.05, 0.03, t + 0.07, 0.001); },
    hullDrop: (d, t) => { nz(d, 0.035, 0.09, 'lowpass', 800, 500, 1, t); osc(d, 'triangle', 310, 240, 0.03, 0.06, t); nz(d, 0.03, 0.05, 'lowpass', 700, 500, 1, t + 0.09); },
    aim: (d, t) => { nz(d, 0.09, 0.16, 'bandpass', 900, 1500, 0.8, t, 0.02); clack(d, t + 0.07, 1900, 0.06, 0.015); },
    empty: (d, t) => { clack(d, t, 3000, 0.22, 0.02); },
    swap: (d, t) => { nz(d, 0.1, 0.1, 'bandpass', 1200, 700, 1, t, 0.02); clack(d, t + 0.09, 2300, 0.2, 0.02); },
    // machines, the world, the suit
    ebolt: (d, t) => { osc(d, 'sawtooth', 520, 240, 0.13, 0.14, t); nz(d, 0.03, 0.1, 'highpass', 3000, 3000, 0.7, t); },
    dbolt: (d, t) => { osc(d, 'square', 980, 520, 0.1, 0.1, t); },
    tbolt: (d, t) => { osc(d, 'square', 760, 380, 0.08, 0.12, t); nz(d, 0.02, 0.1, 'highpass', 3500, 3500, 0.7, t); },
    wbolt: (d, t) => { osc(d, 'sawtooth', 300, 140, 0.2, 0.2, t); nz(d, 0.1, 0.15, 'bandpass', 900, 500, 2, t); },
    rocket: (d, t) => { nz(d, 0.5, 0.5, 'bandpass', 500, 1800, 1.5, t); osc(d, 'sawtooth', 140, 70, 0.4, 0.3, t); },
    hit: (d, t) => { osc(d, 'square', 1700, 1700, 0.035, 0.07, t); },
    crit: (d, t) => { osc(d, 'square', 2500, 2900, 0.06, 0.09, t); },
    kill: (d, t) => { osc(d, 'triangle', 320, 900, 0.13, 0.22, t); nz(d, 0.22, 0.4, 'bandpass', 900, 300, 1, t); osc(d, 'sine', 120, 50, 0.16, 0.4, t); },
    hurt: (d, t) => { osc(d, 'sawtooth', 190, 85, 0.2, 0.4, t); nz(d, 0.1, 0.3, 'lowpass', 800, 800, 0.7, t); },
    shieldBreak: (d, t) => { osc(d, 'sawtooth', 1400, 180, 0.35, 0.25, t); },
    shieldUp: (d, t) => { osc(d, 'sine', 300, 1200, 0.3, 0.14, t); },
    pickup: (d, t) => { osc(d, 'triangle', 660, 660, 0.08, 0.22, t); osc(d, 'triangle', 990, 990, 0.12, 0.22, t + 0.07); },
    weapon: (d, t) => { osc(d, 'square', 330, 330, 0.08, 0.16, t); osc(d, 'square', 495, 495, 0.08, 0.16, t + 0.08); osc(d, 'square', 660, 660, 0.18, 0.16, t + 0.16); clack(d, t + 0.02, 2200, 0.3); },
    key: (d, t) => { for (let i = 0; i < 4; i++) { const f = 520 * Math.pow(1.26, i); osc(d, 'triangle', f, f, 0.14, 0.22, t + i * 0.09); } },
    door: (d, t) => { nz(d, 0.5, 0.22, 'bandpass', 280, 950, 2, t); osc(d, 'sine', 75, 125, 0.45, 0.22, t); clack(d, t + 0.46, 700, 0.3, 0.05); },
    deny: (d, t) => { osc(d, 'square', 150, 150, 0.12, 0.2, t); osc(d, 'square', 150, 150, 0.12, 0.2, t + 0.18); },
    step: (d, t) => { nz(d, 0.06, 0.12, 'lowpass', 420 + Math.random() * 200, 300, 0.7, t); osc(d, 'sine', 95, 60, 0.05, 0.1, t); },
    kick: (d, t) => { nz(d, 0.17, 0.6, 'bandpass', 420, 1500, 0.9, t, 0.04); osc(d, 'sine', 160, 70, 0.1, 0.4, t + 0.08); },                      // the swing: cloth and air
    kickHit: (d, t) => { osc(d, 'sine', 125, 40, 0.22, 0.8, t); nz(d, 0.08, 0.5, 'lowpass', 1500, 380, 0.8, t); clack(d, t + 0.004, 880, 0.5, 0.06); osc(d, 'triangle', 430, 250, 0.13, 0.22, t + 0.01); },   // a boot on plate
    jump: (d, t) => { nz(d, 0.12, 0.12, 'lowpass', 700, 300, 0.7, t); },
    land: (d, t) => { osc(d, 'sine', 110, 50, 0.14, 0.4, t); nz(d, 0.1, 0.22, 'lowpass', 500, 300, 0.7, t); },
    alert: (d, t) => { osc(d, 'square', 880, 1500, 0.09, 0.1, t); osc(d, 'square', 1500, 880, 0.09, 0.1, t + 0.1); },
    bite: (d, t) => { nz(d, 0.09, 0.35, 'highpass', 1500, 1500, 0.7, t); osc(d, 'sawtooth', 300, 120, 0.08, 0.2, t); },
    warp: (d, t) => { osc(d, 'sine', 180, 1700, 0.45, 0.2, t); nz(d, 0.4, 0.12, 'bandpass', 400, 4000, 3, t); },
    roar: (d, t) => { osc(d, 'sawtooth', 75, 38, 1.1, 0.7, t); osc(d, 'square', 112, 57, 1.1, 0.3, t); nz(d, 0.9, 0.4, 'lowpass', 600, 150, 0.7, t); },
    wind: (d, t) => { osc(d, 'sawtooth', 90, 420, 0.8, 0.3, t); },
    slam: (d, t) => { shot(d, t, { body: [1.0, 900, 50, 0.8], thump: [1.2, 72, 24, 0.8], tail: [0.3, 600, 1.2], drive: 3, room: 0.6 }); },
    ui: (d, t) => { osc(d, 'triangle', 720, 720, 0.05, 0.18, t); },
    secret: (d, t) => { for (let i = 0; i < 5; i++) { const f = 440 * Math.pow(1.189, i * 1.5); osc(d, 'sine', f, f, 0.2, 0.18, t + i * 0.08); } },
    win: (d, t) => { [0, 4, 7, 12, 16].forEach((s, i) => { const f = 294 * Math.pow(2, s / 12); osc(d, 'triangle', f, f, 0.5, 0.25, t + i * 0.14); }); },
    dead: (d, t) => { osc(d, 'sawtooth', 300, 40, 1.2, 0.4, t); },
    lock: (d, t) => { osc(d, 'square', 1250, 1250, 0.07, 0.1, t); osc(d, 'square', 1250, 1250, 0.07, 0.1, t + 0.14); osc(d, 'square', 1660, 1660, 0.14, 0.12, t + 0.28); },
    block: (d, t) => { osc(d, 'sine', 2100, 1500, 0.07, 0.16, t); nz(d, 0.05, 0.1, 'bandpass', 5200, 5200, 4, t); },
    bash: (d, t) => { nz(d, 0.3, 0.7, 'lowpass', 700, 90, 0.7, t); osc(d, 'sine', 110, 40, 0.3, 0.7, t); },
    alarm: (d, t) => { osc(d, 'square', 520, 520, 0.22, 0.14, t); osc(d, 'square', 390, 390, 0.22, 0.14, t + 0.26); },
    purge: (d, t) => { osc(d, 'sawtooth', 110, 880, 1.6, 0.3, t); osc(d, 'sine', 55, 440, 1.6, 0.6, t); nz(d, 1.8, 0.5, 'bandpass', 300, 6000, 1, t); },
    // ANVIL, the foundry mind
    mindOpen: (d, t) => { osc(d, 'sawtooth', 70, 210, 0.5, 0.3, t); nz(d, 0.5, 0.22, 'bandpass', 500, 2600, 2, t); clack(d, t + 0.46, 1400, 0.5, 0.06); },
    mbolt: (d, t) => { osc(d, 'sawtooth', 220, 70, 0.3, 0.4, t); osc(d, 'square', 660, 180, 0.16, 0.14, t); nz(d, 0.16, 0.25, 'bandpass', 700, 300, 2, t); },
    mark: (d, t) => { osc(d, 'square', 1500, 1500, 0.05, 0.1, t); osc(d, 'square', 1900, 1900, 0.08, 0.1, t + 0.09); },
    beam: (d, t) => { osc(d, 'sawtooth', 96, 92, 0.6, 0.34, t, 0.05); osc(d, 'square', 1210, 1180, 0.6, 0.05, t, 0.05); nz(d, 0.6, 0.2, 'bandpass', 3200, 2800, 5, t, 0.05); },
    mindDie: (d, t) => { osc(d, 'sawtooth', 320, 24, 3.2, 0.6, t); osc(d, 'square', 160, 20, 3.2, 0.3, t); nz(d, 3.0, 0.4, 'lowpass', 2400, 90, 0.7, t); },
  };

  // ---- music voices: each takes (destination, time, ...) ----
  const V = {
    kick(d, t, v) { osc(d, 'sine', 155, 44, 0.24, v, t, 0.002); nz(d, 0.012, v * 0.5, 'highpass', 2500, 2500, 0.7, t, 0.0005); },
    snare(d, t, v) { nz(d, 0.17, v * 0.8, 'bandpass', 1900, 1500, 0.7, t, 0.001); nz(d, 0.1, v * 0.5, 'highpass', 5200, 5200, 0.7, t, 0.001); osc(d, 'triangle', 215, 150, 0.09, v * 0.6, t, 0.001); },
    hat(d, t, v, open) { nz(d, open ? 0.2 : 0.035, v, 'highpass', 7600, 7600, 0.7, t, 0.001); },
    rim(d, t, v) { nz(d, 0.03, v, 'bandpass', 2600, 2600, 4, t, 0.001); osc(d, 'square', 1750, 1700, 0.012, v * 0.3, t, 0.0005); },
    bass(d, t, m, dur, v) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), fr = mtof(m);
      o.type = 'sawtooth'; o.frequency.value = fr; o2.type = 'square'; o2.frequency.value = fr * 0.5; o2.detune.value = 5;
      f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(1700, t); f.frequency.exponentialRampToValueAtTime(170, t + dur);
      env(g, t, v * 0.5, dur, 0.004); o.connect(f); o2.connect(f); f.connect(g); g.connect(d); o.start(t); o2.start(t); o.stop(t + dur + 0.03); o2.stop(t + dur + 0.03);
    },
    sub(d, t, m, dur, v) { const fr = mtof(m); osc(d, 'sine', fr, fr, dur, v * 0.6, t, 0.01); osc(d, 'triangle', fr * 2, fr * 2, dur * 0.6, v * 0.14, t, 0.01); },
    pluck(d, t, m, dur, v) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), fr = mtof(m);
      o.type = 'triangle'; o.frequency.value = fr; o2.type = 'sawtooth'; o2.frequency.value = fr; o2.detune.value = 8;
      const m2 = gain(0.35); o2.connect(m2); m2.connect(f); o.connect(f);
      f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(650, t + 0.22);
      env(g, t, v * 0.32, 0.42, 0.003); f.connect(g); g.connect(d); g.connect(echoIn); o.start(t); o2.start(t); o.stop(t + 0.46); o2.stop(t + 0.46);
    },
    lead(d, t, m, dur, v) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), fr = mtof(m), lfo = ctx.createOscillator(), lg = gain(0);
      o.type = 'square'; o.frequency.value = fr; o2.type = 'sawtooth'; o2.frequency.value = fr; o2.detune.value = -9;
      lfo.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(fr * 0.006, t + Math.min(dur, 0.45)); lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      f.type = 'lowpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2600, t + 0.05); f.frequency.linearRampToValueAtTime(1500, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.16, t + 0.02); g.gain.setValueAtTime(v * 0.16, t + Math.max(0.03, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.09);
      const m1 = gain(0.5); o.connect(m1); m1.connect(f); o2.connect(f); f.connect(g); g.connect(d); const e = gain(0.5); g.connect(e); e.connect(echoIn);
      for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + dur + 0.12); }
    },
    stab(d, t, m, dur, v) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), fr = mtof(m);
      o.type = 'sawtooth'; o.frequency.value = fr; o2.type = 'square'; o2.frequency.value = fr * 1.003;
      f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.16);
      env(g, t, v * 0.22, 0.2, 0.003); o.connect(f); o2.connect(f); f.connect(g); g.connect(d); const e = gain(0.4); g.connect(e); e.connect(echoIn);
      o.start(t); o2.start(t); o.stop(t + 0.24); o2.stop(t + 0.24);
    },
    pad(d, t, notes, dur, v) {
      const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.Q.value = 0.8;
      f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(1150, t + dur * 0.5); f.frequency.linearRampToValueAtTime(520, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.075, t + dur * 0.3); g.gain.setValueAtTime(v * 0.075, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
      for (const m of notes) for (const det of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.55); }
      f.connect(g); g.connect(d);
    },
  };

  // ---- the sequencer ----
  const seq = { cur: null, want: null, bus: null, step: 0, next: 0, k: 0, switchAt: 0 };
  function startTrack(name, t) {
    if (seq.bus) { const old = seq.bus; old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0.0001, t + 0.5); setTimeout(() => old.disconnect(), 4000); }
    seq.cur = name; seq.step = 0; seq.next = t + 0.08; seq.bus = null;
    if (!name) return;
    seq.bus = gain(0.0001); seq.bus.gain.setValueAtTime(0.0001, t); seq.bus.gain.linearRampToValueAtTime(1, t + 0.4); seq.bus.connect(music);
    echo.delayTime.setValueAtTime(60 / TRACKS[name].bpm * 0.75, t);
  }
  const tonesOf = (ch) => { const th = ch[1] === 'm' ? 3 : 4; return [0, th, 7, 12, 12 + th, 19, 24]; };
  // Schedule every step that starts before `until`.
  function advance(until) {
    const now = ctx.currentTime;
    if (seq.want !== seq.cur) startTrack(seq.want, Math.max(now, 0));
    const T = TRACKS[seq.cur]; if (!T) return;
    const sl = 60 / T.bpm / 4, d = seq.bus, k = Math.max(seq.k, T.min || 0);
    if (seq.next < now) seq.next = now + 0.05;
    while (seq.next < until) {
      const s = seq.step % 16, bar = Math.floor(seq.step / 16), ch = T.bars[bar % T.bars.length], t = seq.next;
      const root = ch[0] > 7 ? ch[0] - 12 : ch[0], tones = tonesOf(ch), acc = s % 4 === 0 ? 1 : s % 2 === 0 ? 0.85 : 0.7;
      for (const L of T.layers) {
        const lv = lerp(L.a, L.b, k); if (lv < 0.03) continue;
        if (L.v === 'pad') { if (s === 0 && bar % 2 === 0) { const c2 = T.bars[(bar + 1) % T.bars.length]; if (c2 === ch || (c2[0] === ch[0] && c2[1] === ch[1])) V.pad(d, t, [0, 1, 2, 3].map((i) => T.key + root + tones[i]), sl * 32, lv); else { V.pad(d, t, [0, 1, 2, 3].map((i) => T.key + root + tones[i]), sl * 16, lv); const r2 = c2[0] > 7 ? c2[0] - 12 : c2[0], t2 = tonesOf(c2); V.pad(d, t + sl * 16, [0, 1, 2, 3].map((i) => T.key + r2 + t2[i]), sl * 16, lv); } } continue; }
        if (L.mel) { for (const n of L.mel[bar % L.mel.length]) if (n[0] === s) V.lead(d, t, T.key + L.oct + deg(n[1]), n[2] * sl * 0.92, lv); continue; }
        const pat = L.pat[bar % L.pat.length], c = pat[s];
        if (c === '.' || c === '-') continue;
        if (L.v === 'kick' || L.v === 'snare' || L.v === 'rim') V[L.v](d, t, lv * (L.v === 'kick' ? 1 : acc));
        else if (L.v === 'hat') V.hat(d, t, lv * acc, c === 'o');
        else if (L.v === 'chord') { for (const i of [0, 1, 2]) V.stab(d, t, T.key + 12 + root + tones[i], 0, lv * 0.7); }
        else {
          const i = +c, low = L.v === 'bass' || L.v === 'sub';
          const m = T.key + root + tones[i] + (low ? -12 : L.oct || 0);
          V[L.v](d, t, m, (L.len || 1) * sl * (low ? 0.95 : 1), lv * (low ? 1 : acc));
        }
      }
      seq.next += sl; seq.step++;
    }
  }

  return {
    ctx, vol, muffle, room, seq, advance, SOUNDS, REC,
    // o.x / o.z place the sound in the world; o.vol scales it; o.rate re-pitches a recorded sound; t is when it starts.
    play(name, o, t = ctx.currentTime) {
      const make = (G.settings.guns !== 'synth' && REC[name]) || SOUNDS[name];
      if (!make) return;
      let dest = sfx;
      if (o && o.x !== undefined && G.player) {
        const P = G.player, dx = o.x - P.x, dz = o.z - P.z, dd = Math.hypot(dx, dz);
        if (dd > 60) return;
        const g = gain((o.vol ?? 1) / (1 + dd / 7));
        const right = dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw);
        if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, right / Math.max(dd, 1))); g.connect(p); p.connect(sfx); } else g.connect(sfx);
        dest = g;
      } else if (o && o.vol !== undefined) { const g = gain(o.vol); g.connect(sfx); dest = g; }
      make(dest, t + 0.001, o || {});
    },
  };
}

let E = null, timer = null, want = 'menu', k = 0;
function init() {
  if (E) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  E = makeEngine(new AC());
  E.seq.want = want; E.seq.k = k;
  timer = setInterval(() => { if (E.ctx.state === 'running') E.advance(E.ctx.currentTime + 0.3); }, 70);
}

export const A = {
  init,
  resume() { init(); if (E && E.ctx.state === 'suspended') E.ctx.resume().catch(() => {}); },
  suspend() { if (E && E.ctx.state === 'running') E.ctx.suspend().catch(() => {}); },
  setVol(v) { if (E) E.vol.gain.value = v; },
  setIntensity(v) { k = v; if (E) E.seq.k = v; },
  // Which track plays: 'menu', 'm1', 'm2', 'boss', or null for silence.
  setTrack(name) { want = name; if (E) E.seq.want = name; },
  setMuffle(on) { if (E) { E.muffle.frequency.setTargetAtTime(on ? 620 : 20000, E.ctx.currentTime, 0.12); E.room.gain.setTargetAtTime(on ? 0.03 : 0.13, E.ctx.currentTime, 0.12); } },
  play(name, o) { if (E && E.ctx.state === 'running') E.play(name, o); },
  tracks: Object.keys(TRACKS), sounds: () => (E ? Object.keys(E.SOUNDS) : []), recorded: () => (E ? Object.keys(E.REC) : []),
  // For the sound tests: render sounds and music without speakers and return the samples.
  // o.events: [[time, name], ...]   o.track / o.k: music to play under them   o.seconds: length
  async render(o) {
    const sr = 44100, oc = new OfflineAudioContext(2, Math.ceil(sr * o.seconds), sr), e = makeEngine(oc);
    e.vol.gain.value = 1;
    for (const [t, name] of o.events || []) e.play(name, null, t);
    if (o.track) { e.seq.want = o.track; e.seq.k = o.k || 0; e.advance(o.seconds); }
    const buf = await oc.startRendering();
    return { sr, left: buf.getChannelData(0), right: buf.getChannelData(1), names: Object.keys(e.SOUNDS), recorded: Object.keys(e.REC) };
  },
};
