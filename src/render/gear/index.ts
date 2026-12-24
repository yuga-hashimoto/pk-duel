import type { BufferGeometry } from 'three';
import type { Gear } from '../../core/cards/art';
import { BODYWEAR } from './bodywear';
import { Forge, type Mat } from './forge';
import { HATS } from './hats';
import { HEADS } from './heads';

/** All costume pieces of a character, one geometry per material. */
export function buildGear(gear: readonly Gear[], detail: 'high' | 'low'): [Mat, BufferGeometry][] {
  const f = new Forge(detail === 'high');
  for (const [kind, a = '#ffffff', b = a, c = b] of gear) (HATS[kind] ?? BODYWEAR[kind] ?? HEADS[kind])?.(f, a, b, c);
  return f.build();
}
export type { Mat };
