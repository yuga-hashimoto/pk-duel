import { beforeAll, expect, it } from 'vitest';
import { successRate } from './testkit';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });

it.each(['pro', 'world', 'legend'] as const)('keeper on %s: reading the body beats guessing and guessing early', (d) => {
  const read = successRate(world, d, 'keeper', 'observer', 30), guess = successRate(world, d, 'keeper', 'random', 30), early = successRate(world, d, 'keeper', 'early', 30);
  expect(read).toBeGreaterThan(guess + 0.3); expect(read).toBeGreaterThan(early + 0.3); expect(read).toBeGreaterThan(0.45);
});
