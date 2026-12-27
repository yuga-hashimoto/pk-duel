import type { BufferGeometry } from 'three';
import type { Gear, GearKind } from '../../core/cards/art';
import { BODYWEAR } from './bodywear';
import { HAIR } from './hair';
import { Forge, type Mat } from './forge';
import { HATS } from './hats';
import { HEADS } from './heads';

/** Costume that presses the hair flat on the crown. */
const ON_CROWN: ReadonlySet<GearKind> = new Set<GearKind>(['strawHat', 'chefHat', 'cap', 'headphones', 'fireHat', 'cowboyHat', 'santaHat', 'pirateHat', 'hornHelmet', 'witchHat', 'headband', 'crown', 'kabuto', 'knightHelm', 'nemes', 'beetleHorn']);

/** All costume pieces of a character, one geometry per material. */
export function buildGear(gear: readonly Gear[], detail: 'high' | 'low'): [Mat, BufferGeometry][] {
  const f = new Forge(detail === 'high');
  f.hatted = gear.some(([kind]) => ON_CROWN.has(kind)); f.caped = gear.some(([kind]) => kind === 'cape');
  for (const [kind, a = '#ffffff', b = a, c = b] of gear) (HATS[kind] ?? HAIR[kind] ?? BODYWEAR[kind] ?? HEADS[kind])?.(f, a, b, c);
  return f.build();
}
export type { Mat };
