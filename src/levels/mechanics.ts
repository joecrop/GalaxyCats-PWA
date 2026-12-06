// Which mechanics a level uses, plus the short "Captain Lumen" intro shown the first time a mechanic appears.
// Port of the Swift MechanicCatalog, restricted to mechanics that exist in the shipped levels.
import { CAT_CLEARS_BARRIERS, CAT_HIDDEN, CAT_STARRED, KINDS, type PackLevel } from './pack-format';

export type MechanicKey =
  | 'binaryGalaxies' | 'debrisField' | 'tractorTether' | 'shieldBulkhead' | 'forceField' | 'sweeperCutter' | 'cloakedKitten'
  | 'disguisedColor' | 'veiledGalaxy' | 'supernovaCore' | 'cosmicDust' | 'lockedDock' | 'solarWindLock' | 'censusSpire'
  | 'conveyor' | 'asteroid' | 'frozenComet' | 'arrowGate' | 'prism' | 'wormhole' | 'channel' | 'blackHole';

/** Declaration order is also the order cards are shown when a level introduces several at once. */
export const MECHANIC_CARDS: Record<MechanicKey, { title: string; body: string }> = {
  censusSpire: { title: 'Census Spire', body: 'Cats queue inside the tower. Park a matching galaxy right at its door and the front cat hops in.' },
  disguisedColor: { title: 'Disguised Color', body: 'A star on a cat or galaxy marks a secret group. Only a starred galaxy of that color can take a starred cat.' },
  binaryGalaxies: { title: 'Binary Galaxies', body: 'Galaxies joined by a dotted link slide together. Plan for both of them at once.' },
  solarWindLock: { title: 'Solar Wind Lock', body: 'This galaxy is caught in a solar wind and can only slide along the arrows.' },
  lockedDock: { title: 'Locked Dock', body: 'It will not budge until enough other galaxies are full. The padlock counts them down.' },
  veiledGalaxy: { title: 'Veiled Galaxy', body: 'Its color is hidden. It reveals itself once the counted number of galaxies are full.' },
  supernovaCore: { title: 'Supernova Core', body: 'Fill this galaxy before its fuse runs out, or it goes supernova and the level is lost. The fuse ticks when galaxies fill up.' },
  cloakedKitten: { title: 'Cloaked Kitten', body: 'A cloaked kitten shows its color only when a galaxy of that color is right next to it.' },
  forceField: { title: 'Force Field', body: 'A solid light wall. Nothing slides through.' },
  debrisField: { title: 'Debris Field', body: 'Grey debris blocks the way. A Sweeper kitten (the target badge) chips one layer off when you collect it.' },
  tractorTether: { title: 'Tractor Tether', body: 'A colored beam. Collect the Cutter kitten whose badge matches the beam color to snip it.' },
  shieldBulkhead: { title: 'Shield Bulkhead', body: 'This barrier loses a layer for every kitten you collect, of any color.' },
  sweeperCutter: { title: 'Sweepers & Cutters', body: 'The badge on a kitten shows what it can clear. Collect it and matching barriers lose a layer.' },
  cosmicDust: { title: 'Cosmic Dust', body: 'Thick stardust. It cannot be moved or crossed.' },
  frozenComet: { title: 'Frozen Comet', body: 'A comet you can shove out of the way. It never takes a kitten, it just blocks.' },
  conveyor: { title: 'Conveyor Lanes', body: 'A galaxy that stops on a lane rides it to the end. Orange buttons flip a lane when you slide over them.' },
  arrowGate: { title: 'Arrow Gate', body: 'A one-way gate. A galaxy can only slide in through it in the direction of the arrow.' },
  prism: { title: 'Prism', body: 'Park a galaxy on a prism and it takes the prism\'s color. Sliding straight over it changes nothing.' },
  wormhole: { title: 'Wormhole', body: 'Slide into one end and the whole galaxy comes out of the other. If there is no room at the exit, it will not go.' },
  channel: { title: 'Channel', body: 'A pipe you can only enter from its open end. The galaxy is carried round the bend and out the other side.' },
  blackHole: { title: 'Black Hole', body: 'A galaxy that touches one is destroyed, and any kittens it was meant for are lost. Steer around it.' },
  asteroid: { title: 'Asteroids', body: 'Slide into a drifting asteroid and it slides too. Grey ones are anchored, and dark wells swallow a pushed asteroid.' },
};

const ORDER = Object.keys(MECHANIC_CARDS) as MechanicKey[];

export function detectMechanics(level: PackLevel): MechanicKey[] {
  const found = new Set<MechanicKey>();
  for (const [, , , , flags = 0] of level.t) {
    if (flags & CAT_HIDDEN) found.add('cloakedKitten');
    if (flags & CAT_CLEARS_BARRIERS) found.add('sweeperCutter');
    if (flags & CAT_STARRED) found.add('disguisedColor');
  }
  const groups = new Map<string, number>();
  for (const p of level.p) {
    const kind = KINDS[p.k];
    if (p.grp !== undefined) groups.set(p.grp, (groups.get(p.grp) ?? 0) + 1);
    if (p.lock) found.add('lockedDock');
    if (p.reveal) found.add('veiledGalaxy');
    if (p.fuse) found.add('supernovaCore');
    if (p.axis) found.add('solarWindLock');
    if (p.star) found.add('disguisedColor');
    switch (kind) {
      case 'forcefield':
        if (p.clear === undefined) found.add('forceField');
        else if (p.anycat) found.add('shieldBulkhead');
        else if (p.co !== undefined) found.add('tractorTether');
        else found.add('debrisField');
        break;
      case 'queue_entrance': found.add('censusSpire'); break;
      case 'conveyor': case 'conveyor_switch': found.add('conveyor'); break;
      case 'drift_asteroid': case 'anchor_asteroid': case 'drift_well': found.add('asteroid'); break;
      case 'cosmic_dust': found.add('cosmicDust'); break;
      case 'arrow': found.add('arrowGate'); break;
      case 'prism': found.add('prism'); break;
      case 'wormhole': found.add('wormhole'); break;
      case 'channel': found.add('channel'); break;
      case 'blackhole': found.add('blackHole'); break;
      case 'comet_obstacle': found.add('frozenComet'); break;
      default: break;
    }
  }
  // A slide group needs 2+ distinct galaxies to be a real "linked" mechanic.
  const linked = new Set<string>();
  for (const p of level.p) if (p.grp !== undefined && p.id !== undefined) linked.add(`${p.grp}|${p.id}`);
  const perGroup = new Map<string, number>();
  for (const k of linked) { const g = k.split('|')[0]!; perGroup.set(g, (perGroup.get(g) ?? 0) + 1); }
  if ([...perGroup.values()].some(n => n >= 2)) found.add('binaryGalaxies');
  return ORDER.filter(k => found.has(k));
}

/**
 * Level-select sections: the 0-based track position where each mechanic first appears (verified against the level
 * packs in tests/sections.test.ts). Section 0 is always the opening "Basics".
 */
// <sections> (generated by tools/insert-levels.ts; do not edit by hand)
export const SECTION_STARTS: readonly { at: number; keys: MechanicKey[] }[] = [
  { at: 32, keys: ['censusSpire'] },
  { at: 64, keys: ['asteroid'] },
  { at: 96, keys: ['conveyor'] },
  { at: 130, keys: ['arrowGate'] },
  { at: 201, keys: ['solarWindLock'] },
  { at: 224, keys: ['binaryGalaxies'] },
  { at: 250, keys: ['prism'] },
  { at: 297, keys: ['disguisedColor'] },
  { at: 316, keys: ['lockedDock'] },
  { at: 331, keys: ['frozenComet'] },
  { at: 390, keys: ['channel'] },
  { at: 463, keys: ['tractorTether', 'sweeperCutter'] },
  { at: 532, keys: ['veiledGalaxy'] },
  { at: 570, keys: ['wormhole'] },
  { at: 687, keys: ['shieldBulkhead'] },
  { at: 732, keys: ['supernovaCore'] },
  { at: 769, keys: ['blackHole'] },
  { at: 837, keys: ['cosmicDust'] },
  { at: 1288, keys: ['debrisField'] },
];
// </sections>
