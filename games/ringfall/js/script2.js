// script2.js — what happens in Mission 2: Ring Core. The shared machinery is in mission.js.
const HOLD = 80;                       // seconds the purge takes
const WAVES = [0, 15, 30, 46, 60];     // when each wave of the hold-out arrives, in seconds after the purge starts

export default function ringCore({ G, M, A, FX, say, setStage, spawnGroup, checkpoint, lockDoor, killAll, addPickup, refresh }) {
  const door = (pred) => G.level.doors.find(pred);
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.ceil(t) % 60).padStart(2, '0')}`;
  return {
    name: 'Ring Core', secrets: 1,
    winTitle: 'This arc is dark', winLine: 'Tram is rolling. Next stop, the core, and the mind that did all this.',
    winNote: 'The foundry mind is in the hub, at the end of the tram line. Your weapons and ammunition come with you.',
    stages: [
      { text: 'Cycle the airlock', target: [32, 62] },
      { text: 'Cross the outer hull to Spoke C', target: [93, 70] },
      { text: 'Take the relay pass from Tram Control', target: [106, 40] },
      { text: 'Open the relay door', target: [106, 85] },
      { text: 'Start the purge at the relay console', target: [106, 95.5] },
      { text: 'Hold the relay', target: [106, 95.5] },
      { text: 'Board the core tram', target: [106, 123] },
    ],
    objective: () => (M.stage === 5 ? `${M.objective}  ${clock(Math.max(0, M.v.t))}` : M.objective),

    start() {
      M.v.hold = false; M.v.t = HOLD; M.v.wave = 0; M.v.cust = null; M.v.sec = -1;
      G.after(1.2, () => say('Lift head. The shaft above is cut, so the only way to the relay is across the outer hull. Your suit is sealed.'));
    },

    fire(id) {
      switch (id) {
        case 'hull':
          checkpoint(); setStage(1); spawnGroup('hull1');
          say('You are outside. Gravity is a third of normal, so you jump far. Fall off and the tether pulls you back, but it hurts.');
          G.after(7, () => say('Sentry turret on the platform north. It turns slowly and fires where it points. Use cover, or get behind it.'));
          break;
        case 'north': checkpoint(); say('The plating east of you is gone. Take a run at the gap and jump. In this gravity you clear it easily.'); break;
        case 'breach': checkpoint(); say('Good. That wreck is a maintenance pod. There is a rail driver in its rack.'); break;
        case 'secret': G.stats.secrets++; G.hud.toast('Maintenance ledge found'); A.play('secret'); break;
        case 'spine': say('Warden ahead. Its shield stops fire from the front. Get behind it, blast it, or put a rail slug through it.'); break;
        case 'collar': checkpoint(); say('That is airlock B, into Spoke C. Two sentries on the door.'); break;
        case 'hall': checkpoint(); setStage(2); say('Transit hall. The relay is through the gold door, south. The Custodian in Tram Control, north, carries the pass.'); break;
        case 'control':
          M.v.cust = G.enemies.find((e) => e.type === 'custodian') || null;
          if (M.v.cust) say('That is the Custodian. Same trick as a Warden, more of everything.');
          break;
        case 'relay': checkpoint(); setStage(4); say('There is the uplink spire. Start the purge from the console at its foot. They will come the moment you do.'); break;
        case 'purge':
          if (M.stage !== 4) break;
          setStage(5); M.v.hold = true; M.v.t = HOLD; M.v.wave = 0;
          lockDoor(door((d) => d.key === 'gold'), true);
          if (G.world) G.world.setSpire(0xff3a5c, 2.6, 9);
          A.play('alarm'); G.shake = 0.5;
          say('Purge is running. Eighty seconds. The room is sealed. Keep them off you.');
          break;
        case 'tram': if (M.stage === 6) G.win(); break;
      }
    },

    pickup(type) {
      if (type === 'w4') { spawnGroup('rail'); say('Rail driver. It goes through shields, and through everything standing in a line. Three troopers on the spine, in a line.'); }
      else if (type === 'keyGold') { setStage(3); spawnGroup('control'); say('Relay pass. They know you have it. The hall is filling up.'); }
    },

    killed(e) {
      if (e.type !== 'custodian') return false;
      G.stats.kills++; M.v.cust = null; G.shake = 0.9;
      addPickup('keyGold', e.x, e.z); addPickup('hpL', e.x + 1.2, e.z);
      say('Custodian is down. It dropped the relay pass.');
      return true;
    },

    tick(dt) {
      const c = M.v.cust;
      if (c && !c.dead && c.alert) M.bar = { name: 'CUSTODIAN, tram warden', k: c.hp / c.maxHp };
      else if (M.v.hold) M.bar = { name: 'PURGE UPLINK', k: 1 - M.v.t / HOLD };
      else M.bar = null;
      if (!M.v.hold || G.state !== 'play') return;
      M.v.t -= dt;
      const gone = HOLD - M.v.t;
      while (M.v.wave < WAVES.length && gone >= WAVES[M.v.wave]) {
        spawnGroup('p' + (++M.v.wave));
        if (M.v.wave === 3) say('Warden coming in. Rail it or flank it.');
        if (M.v.wave === 5) say('Last push. Two Wardens. Twenty seconds.');
      }
      const sec = Math.ceil(M.v.t);
      if (sec !== M.v.sec) { M.v.sec = sec; refresh(); if (sec <= 5 && sec > 0) A.play('alarm', { vol: 0.6 }); }
      if (M.v.t <= 0) {
        M.v.hold = false; M.bar = null;
        killAll(); A.play('purge'); G.shake = 1.2;
        if (G.world) G.world.setSpire(0x5ef2d0, 2.2, 1.6);
        for (const d of G.level.doors) if (d.locked) lockDoor(d, false);
        FX.ring(106, 0.5, 100, 34, 0.5, 2.2, 1.9, 1.4);
        setStage(6); say('Purge complete. The foundry mind has lost this arc of the ring. The core tram is through the south door.');
      }
    },

    respawn() {
      if (!M.v.hold) return;
      M.v.t = Math.min(HOLD, M.v.t + 15);
      say('Purge stalled while you were down. Fifteen seconds lost.');
    },
    deny: (d) => (d.key && !G.player.keys[d.key] ? 'Needs the relay pass' : M.stage === 5 ? 'Sealed until the purge completes' : 'Sealed. Run the purge first'),
  };
}
