import { beforeAll, expect, it } from 'vitest';
import { keeperSkill, MAX_FIGURE, shooterSkill, type Figures } from '../cards/skills';
import type { Technique } from '../types';
import { initPhysics, PkWorld } from '../world';
import { goalRate } from './lab';
import type { KeeperPlan } from './people';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });
const EVEN = 66;
/** Everything at 66 but the figures named, which are as high as training gets them. */
const figures = (top: readonly number[], v = MAX_FIGURE) => Array.from({ length: 6 }, (_, i) => (top.includes(i) ? v : EVEN)) as unknown as Figures, ALL = [0, 1, 2, 3, 4, 5];
const taker = (...top: number[]) => shooterSkill(figures(top), { signature: null, form: 'classic', height: 1, bounce: 0.4, celebration: 'jump' }), keeper = (...top: number[]) => keeperSkill(figures(top), { height: 1.03, stance: 'classic', celebration: 'fists' });
const rate = (s: ReturnType<typeof taker>, k: ReturnType<typeof keeper>, plans: readonly KeeperPlan[], n = 220, technique: Technique = 'inside') => plans.reduce((x, plan) => x + goalRate(world, 'watch', plan, n, { shooter: s, keeper: k, technique }), 0) / plans.length;

it('the best trained cards are worth about a goal in ten kicks, on either side; the read still decides', () => {
  const plans = ['late', 'timed'] as const, even = rate(taker(), keeper(), plans), strongTaker = rate(taker(...ALL), keeper(), plans), strongKeeper = rate(taker(), keeper(...ALL), plans);
  expect(strongTaker - even).toBeGreaterThan(0.06); expect(strongTaker - even).toBeLessThan(0.18);
  expect(even - strongKeeper).toBeGreaterThan(0.03); expect(even - strongKeeper).toBeLessThan(0.13);
}, 120_000);
it('pace beats a keeper who waits, and quick reflexes or a strong spring take most of that back', () => {
  const late = (s: ReturnType<typeof taker>, k: ReturnType<typeof keeper>) => rate(s, k, ['late'], 200), even = late(taker(), keeper()), fast = late(taker(0), keeper()); expect(fast - even).toBeGreaterThan(0.06);
  expect(fast - late(taker(0), keeper(0))).toBeGreaterThan(0.03); expect(fast - late(taker(0), keeper(1))).toBeGreaterThan(0.03);
}, 120_000);
it('accuracy, curve, reach and hands all show', () => {
  const even = rate(taker(), keeper(), ['timed'], 260); expect(rate(taker(1), keeper(), ['timed'], 260)).toBeGreaterThan(even); for (const i of [2, 3]) expect(rate(taker(), keeper(i), ['timed'], 260)).toBeLessThan(even);
  expect(rate(taker(2), keeper(), ['timed'], 260, 'curl') - rate(taker(), keeper(), ['timed'], 260, 'curl')).toBeGreaterThan(0.01);
}, 120_000);
