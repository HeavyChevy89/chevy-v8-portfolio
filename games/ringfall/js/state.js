// state.js — the one shared game object. Every module reads and fills this.
export const G = {
  state: 'boot',          // boot | menu | play | pause | dead | win
  time: 0,
  settings: { sens: 1, vol: 0.7, fov: 80, fx: 'ultra', diff: 'normal', scifi: 0.5, guns: 'rec' },
  enemies: [], pickups: [], timers: [],
  shake: 0, god: false, manual: false,
};
export const newStats = () => ({ time: 0, kills: 0, shots: 0, hits: 0, deaths: 0, secrets: 0, hurt: 0 });
// Run fn after `t` seconds of game time.
G.after = (t, fn) => G.timers.push({ t, fn });
