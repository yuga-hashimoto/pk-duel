import { beforeAll, expect, it } from 'vitest';
import { SIM_TIMEOUT, successRate } from './testkit';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });

it.each(['pro', 'world', 'legend'] as const)('keeper on %s: reading the body beats guessing and guessing early', (d) => {
  const read = successRate(world, d, 'keeper', 'observer', 80), guess = successRate(world, d, 'keeper', 'random', 80), early = successRate(world, d, 'keeper', 'early', 80);
  expect(read).toBeGreaterThan(guess + 0.3); expect(read).toBeGreaterThan(early + 0.3); expect(read).toBeGreaterThan(0.45);
}, SIM_TIMEOUT);
