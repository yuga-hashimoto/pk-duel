import { beforeAll, expect, it } from 'vitest';
import { keeperSkill, shooterSkill, type Figures } from '../cards/skills';
import { initPhysics, PkWorld } from '../world';
import { goalRate } from './lab';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });
const all = (v: number) => [v, v, v, v, v, v] as unknown as Figures;
it('better cards help a little, but the read decides', () => {
  const rate = (t: number, k: number) => (['late', 'timed'] as const).reduce((s, plan) => s + goalRate(world, 'watch', plan, 220, {
    shooter: shooterSkill(all(t), { signature: null, height: 1, bounce: 0.4, celebration: 'jump' }), keeper: keeperSkill(all(k), { height: 1.03, stance: 'classic', celebration: 'fists' }),
  }), 0) / 2;
  const even = rate(66, 66), strongTaker = rate(92, 66), strongKeeper = rate(66, 92);
  expect(strongTaker - even).toBeGreaterThan(0); expect(strongTaker - even).toBeLessThan(0.13);
  expect(even - strongKeeper).toBeGreaterThan(-0.03); expect(even - strongKeeper).toBeLessThan(0.1);
}, 60000);
