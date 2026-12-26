import { beforeAll, expect, it } from 'vitest';
import { SIM_TIMEOUT, successRate } from './testkit';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });

it.each(['legend'] as const)('shooter on %s: watching the keeper beats flicking without looking', (d) => {
  const watch = successRate(world, d, 'shooter', 'observer', 400), guess = successRate(world, d, 'shooter', 'random', 400);
  expect(watch).toBeGreaterThan(guess + 0.02); expect(watch).toBeGreaterThan(0.78); expect(guess).toBeLessThan(0.85);
}, SIM_TIMEOUT);
