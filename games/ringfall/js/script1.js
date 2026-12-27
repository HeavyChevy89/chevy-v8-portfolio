// script1.js — what happens in Mission 1: Cold Dock. The shared machinery is in mission.js.
export default function coldDock({ G, M, A, FX, say, setStage, spawnGroup, checkpoint, lockDoor, killAll, addPickup, refresh }) {
  const gate = () => G.level.doors.find((d) => d.locked0);
  return {
    name: 'Cold Dock', secrets: 2,
    winTitle: 'The lift is moving', winLine: 'Lift is moving. Ring core, next stop.',
    winNote: 'Next stop is the ring core. Your weapons and ammunition come with you.',
    // What each stage asks for, and where the minimap marker points (world x, z).
    stages: [
      { text: 'Leave the docking bay', target: [54, 96] },
      { text: 'Find the blue pass in Hydroponics', target: [75, 39] },
      { text: 'Open the blue door in Security', target: [78, 96] },
      { text: 'Destroy the coolant regulators', target: [100, 96] },
      { text: 'Enter the Foundry', target: [100, 58] },
      { text: 'Destroy the Hauler', target: [100, 30] },
      { text: 'Take the lift', target: [100, 12] },
    ],
    objective: () => (M.stage === 3 ? `${M.objective} ${M.v.nodes}/3` : M.objective),

    start() {
      M.v.nodes = 0; M.v.boss = null;
      G.after(1.2, () => say('Dock 7 is holding pressure, Marshal. No crew on any channel. Find out why the ring went dark.'));
    },

    fire(id) {
      switch (id) {
        case 'dock': spawnGroup('dock'); say('Movement in the vents. Maintenance units, and they are not answering hails.'); break;
        case 'security': checkpoint(); setStage(1); say('The foundry AI locked the ring down. Security kept a blue pass in Hydroponics, north of you.'); break;
        case 'hydro': checkpoint(); say('Hydroponics. The pass reads from the upper deck. Stairs are on the west wall.'); break;
        case 'secret': G.stats.secrets++; G.hud.toast('Hidden store room found'); A.play('secret'); break;
        case 'secret2': G.stats.secrets++; G.hud.toast("Quartermaster's cage found"); A.play('secret'); break;
        case 'reactorHall': checkpoint(); setStage(3); say('Reactor annex. Three coolant regulators hold the foundry gate shut. Break all three.'); break;
        case 'armoury': checkpoint(); break;
        case 'foundry':
          setStage(5); spawnGroup('boss');
          lockDoor(gate(), true);  // seal the gate for the fight
          G.after(0.1, () => { M.v.boss = G.enemies.find((e) => e.def.boss) || null; });
          A.play('roar'); say('Large heat bloom. That is a Hauler, a foundry loader. Shoot the core on its head, and stay off the ground when it slams.');
          break;
        case 'lift': if (M.stage === 6) G.win(); break;
      }
    },

    pickup(type) {
      if (type === 'keyBlue') { setStage(2); spawnGroup('hydro'); say('You have the pass. They felt it leave the reader. More coming in.'); }
      else if (type === 'keyRed') say('Lift pass. The lift is at the north end of the foundry.');
    },

    // Return true when the kill is fully dealt with here (no score, no ammo drop).
    killed(e) {
      if (e.type === 'node') {
        FX.explosionFx(e.x, e.y + 1.4, e.z, 3, 0.6, 0.5, 1); A.play('explode', { x: e.x, z: e.z });
        M.v.nodes++; refresh();
        if (M.v.nodes === 1) { spawnGroup('node1'); say('One regulator down. The annex is calling for help.'); }
        else if (M.v.nodes === 2) { spawnGroup('node2'); say('Two. Coolant pressure is falling.'); }
        else { spawnGroup('node3'); lockDoor(gate(), false); setStage(4); say('Gate lock has failed. The foundry is open, north side of the annex.'); }
        return true;
      }
      if (e.def.boss) {
        G.stats.kills++; M.v.boss = null; G.shake = 1.2;
        lockDoor(gate(), false); killAll(e);
        addPickup('keyRed', e.x, e.z);
        setStage(6); say('Hauler is scrap. It was carrying a lift pass. Grab it and get to the lift.');
        return true;
      }
      return false;
    },
    bossHalf() { spawnGroup('bossAdds'); A.play('roar'); say('Its plating is failing and it is venting. It has called in skitters.'); },

    tick() {
      const b = M.v.boss;
      M.bar = b && !b.dead ? { name: 'HAULER, foundry loader', k: b.hp / b.maxHp } : null;
    },
    deny: (d) => (d.key && !G.player.keys[d.key] ? `Needs the ${d.key === 'blue' ? 'blue' : 'lift'} pass` : M.stage >= 5 ? 'Gate is sealed until the Hauler is down' : 'Gate is sealed by the coolant regulators'),
  };
}
