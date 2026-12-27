// input.js — keyboard, mouse and pointer lock. Falls back to drag-to-look if the browser refuses the lock.
import { G } from './state.js';

export const I = {
  keys: {}, pressed: {}, mdx: 0, mdy: 0, fire: false, alt: false, wheel: 0,
  locked: false, fallback: false, lockFails: 0,
};
let canvas;
const GAME_KEYS = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

export function initInput(c) {
  canvas = c;
  addEventListener('keydown', (e) => {
    if (G.state === 'play' && GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    I.keys[e.code] = true; I.pressed[e.code] = true;
    if (G.onKey) G.onKey(e.code);
  });
  addEventListener('keyup', (e) => { I.keys[e.code] = false; });
  canvas.addEventListener('mousedown', (e) => {
    if (G.state !== 'play') return;
    if (e.button === 0) {
      if (!I.locked && !I.fallback) { lock(); return; }
      I.fire = true;
    }
    if (e.button === 2) I.alt = true;
  });
  addEventListener('mouseup', (e) => { if (e.button === 0) I.fire = false; if (e.button === 2) I.alt = false; });
  addEventListener('mousemove', (e) => {
    if (G.state !== 'play') return;
    if (I.locked || (I.fallback && I.alt)) {
      I.mdx += Math.max(-250, Math.min(250, e.movementX || 0));
      I.mdy += Math.max(-250, Math.min(250, e.movementY || 0));
    }
  });
  canvas.addEventListener('wheel', (e) => { if (G.state === 'play') { I.wheel += Math.sign(e.deltaY); e.preventDefault(); } }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    I.locked = document.pointerLockElement === canvas;
    if (I.locked) I.lockFails = 0;
    if (G.onLock) G.onLock(I.locked);
  });
  document.addEventListener('pointerlockerror', lockFailed);
  addEventListener('blur', () => { I.keys = {}; I.fire = false; I.alt = false; });
}
function lockFailed() {
  I.lockFails++;
  if (I.lockFails >= 2 && !I.fallback) { I.fallback = true; if (G.onFallback) G.onFallback(); }
}
// Must be called from a click or key handler.
export function lock() {
  if (I.locked || I.fallback) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(lockFailed);
  } catch (e) { lockFailed(); }
}
export function unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
export function endFrame() { I.pressed = {}; I.mdx = I.mdy = 0; I.wheel = 0; }
