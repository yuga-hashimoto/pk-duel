import type { Kit } from '../roster';

/** What the body is made of. */
export type Finish = 'skin' | 'metal' | 'stone' | 'cosmos' | 'fur' | 'bone';
/** Trail of the signature kick and glow of the card. */
export type Fx = 'none' | 'fire' | 'lightning' | 'petals' | 'stars' | 'smoke' | 'ice' | 'gold' | 'dark' | 'bubbles' | 'leaves';
/** One piece of costume: its kind and up to three colours. The shapes live in render/gear. */
export type Gear = readonly [kind: GearKind, a?: string, b?: string, c?: string];
export type GearKind =
  | 'tie' | 'glasses' | 'headband' | 'strawHat' | 'chefHat' | 'cap' | 'headphones' | 'fireHat' | 'cowboyHat' | 'santaHat' | 'bigBeard' | 'pirateHat' | 'eyePatch' | 'hornHelmet' | 'wrestlerMask' | 'witchHat' | 'ninjaHood' | 'scarf'
  | 'kabuto' | 'shoulderPlates' | 'cape' | 'collar' | 'nemes' | 'knightHelm' | 'oniHorns' | 'drums' | 'flameCrest' | 'wings' | 'tail' | 'topknot' | 'bandages' | 'manyArms' | 'halo' | 'crown'
  | 'dogHead' | 'frogHead' | 'rabbitHead' | 'pandaHead' | 'wolfHead' | 'sharkHead' | 'alienHead' | 'kappaHead' | 'skullHead' | 'dragonHead' | 'robotHead' | 'cosmosHead' | 'scarecrowHead' | 'snowmanHead' | 'catHead' | 'bearHead' | 'octopusHead' | 'cactusHead' | 'golemHead' | 'yetiHead' | 'guardRobotHead' | 'lionHead' | 'threeHeads' | 'tigerHead' | 'penguinHead' | 'mouseHead' | 'raccoonHead' | 'longHair' | 'beetleHorn';
export interface Art { kit: Kit; gear: readonly Gear[]; finish?: Finish; /** the costume brings its own head */ headless?: boolean; fx?: Fx }
