import { beforeAll, expect, it } from 'vitest';
import { initPhysics, PkWorld } from '../world';
import { goalRate } from './lab';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });
// Measured with 300 kicks each (percent): watch/late 74, watch/guess 90, commit/late 45, look/read 90, watch/fake 51, patient/fake 65.
const N = 110;
it('no plan is safe: every way of taking and saving a penalty has an answer', () => {
  const r = (a: Parameters<typeof goalRate>[1], b: Parameters<typeof goalRate>[2]) => goalRate(world, a, b, N);
  const wait = r('watch', 'late');
  expect(wait).toBeGreaterThan(0.6); expect(wait).toBeLessThan(0.86);
  expect(r('watch', 'guess')).toBeGreaterThan(wait);          // going early is punished
  expect(r('commit', 'late')).toBeLessThan(wait - 0.1);       // deciding early is read
  expect(r('look', 'read')).toBeGreaterThan(wait);            // lying eyes beat those who trust them
  expect(r('watch', 'fake')).toBeLessThan(wait);              // a fake step beats those who only react
}, 60000);
