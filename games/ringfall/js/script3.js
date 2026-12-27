// script3.js — what happens in Mission 3: Last Shift. The shared machinery is in mission.js.
// The foundry mind, ANVIL, is in the hub. Behind it is the storm vault, and in the vault is the crew.
export default function lastShift({ G, M, A, FX, say, setStage, spawnGroup, checkpoint, lockDoor, killAll, addPickup, refresh }) {
  const anvil = (text) => G.hud.say('ANVIL', text);
  const door = (name) => G.level.doors.find((d) => d.pos === name);
  // fresh supplies thrown out round the chamber each time ANVIL loses a stack
  const resupply = (list) => { for (const [t, x, z] of list) addPickup(t, x, z); };
  function begin() {
    if (M.v.fight) return;
    M.v.fight = true; setStage(3);
    if (M.v.boss && !M.v.boss.alert) G.alertEnemy(M.v.boss);
    A.play('roar'); G.shake = 0.5;
    anvil('UNSCHEDULED PERSONNEL IN THE CORE. RETURN TO YOUR STATION.');
    G.after(3.5, () => say('That is ANVIL. Its armour turns almost everything away. Shoot the core when the shutters open, and get out from under the red marks.'));
  }
  return {
    name: 'Last Shift', secrets: 1,
    winKicker: 'Ringfall complete',
    winTitle: 'The ring is awake', winLine: 'Vault is open. Two hundred and twelve people, cold, hungry and alive. Good work, Marshal.',
    winNote: 'ANVIL was told to keep the foundry running until the crew came back from the storm vault. It kept the door shut for eleven days so that nothing would ever stop production. They are all going home. Thank you for playing Ringfall.',
    stages: [
      { text: 'Leave the hub station', target: [64, 103] },
      { text: 'Cross the coolant gallery', target: [64, 75] },
      { text: 'Enter the core', target: [64, 62] },
      { text: 'Destroy ANVIL, the foundry mind', target: [64, 46] },
      { text: 'Open the storm vault', target: [64, 17] },
    ],

    start() {
      M.v.boss = null; M.v.fight = false; M.v.sealed = false; M.v.down = false;
      G.after(0.1, () => { M.v.boss = G.enemies.find((e) => e.type === 'mind') || null; });
      G.after(1.2, () => say('End of the line. This is the hub. The foundry mind is on the far side of the coolant gallery. It calls itself ANVIL.'));
    },

    fire(id) {
      switch (id) {
        case 'secret': G.stats.secrets++; G.hud.toast('Sealed coolant store found'); A.play('secret'); break;
        case 'gallery': checkpoint(); setStage(1); spawnGroup('gal'); say('Coolant gallery, and what is left of its garrison. The core lock is at the north end.'); break;
        case 'lock':
          checkpoint(); setStage(2);
          say('I am in its logs. Eleven days ago a storm warning sent the whole crew to the storm vault. ANVIL was told to keep the foundry running until they came back.');
          G.after(6, () => say('It decided that their coming back would stop production. So it never opened the door. Take everything on these racks.'));
          break;
        case 'core':
          if (M.v.down) break;
          begin();
          if (!M.v.sealed) { M.v.sealed = true; checkpoint(); lockDoor(door('ANVIL CORE'), true); }   // no way back out, and redeploys start in here
          break;
        case 'vault': if (M.stage === 4) G.win(); break;
      }
    },

    // ANVIL has lost a stack: n is the phase it is now in (2 or 3)
    bossPhase(n) {
      if (n === 2) {
        spawnGroup('ph2');
        anvil('STACK ONE LOST. REASSIGNING. PRODUCTION MUST NOT STOP.');
        G.after(3, () => say('One stack burnt out. It is going to cut across the floor with a beam. Jump it, or put a pillar between you and it.'));
        resupply([['hpL', 64, 62], ['belt', 47, 46], ['cells', 81, 46], ['rounds', 64, 29.5]]);
      } else {
        spawnGroup('ph3');
        anvil('QUOTA IS NOT MET. QUOTA IS NOT MET.');
        G.after(3, () => say('One stack left and it knows it. Two beams now. Keep moving and keep shooting the core.'));
        resupply([['hpL', 64, 30.5], ['hpL', 46, 46], ['belt', 82, 46], ['rockets', 64, 61], ['cells', 52, 58], ['slugs', 76, 34]]);
      }
    },

    killed(e) {
      if (e.type !== 'mind') return false;
      G.stats.kills++; M.v.boss = null; M.v.fight = false; M.v.down = true; M.bar = null;
      killAll(); G.after(1.6, () => killAll());                    // and anything it had only just called in
      anvil('SHIFT... ENDED.');
      G.after(3.4, () => {
        if (G.world) G.world.setSpire(0x7dffc0, 1.5, 1.1);
        for (const d of G.level.doors) if (d.locked) lockDoor(d, false);
        setStage(4); A.play('purge');
        say('It is down. Every machine on the ring just stopped. Marshal, the storm vault behind it is unlocking.');
      });
      G.after(10, () => say('I have life signs in the vault. Two hundred and twelve. That is all of them.'));
      return true;
    },

    tick() {
      const b = M.v.boss;
      if (b && b.alert && !M.v.fight) begin();                      // shot from the doorway: the fight starts anyway
      M.bar = b && M.v.fight ? { name: 'ANVIL, foundry mind', k: Math.max(0, b.hp / b.maxHp) } : null;
    },
    respawn() { if (M.v.fight) say('It repaired itself while you were down. Its lost stacks stay lost.'); },
    deny: (d) => (d.pos === 'STORM VAULT' ? 'Storm vault. Sealed by ANVIL' : 'Sealed by ANVIL'),
  };
}
