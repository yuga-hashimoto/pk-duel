import { PLAIN_KEEPER, PLAIN_SHOOTER, type KeeperSkill, type ShooterSkill } from '../cards/skills';
import { habits } from '../stats';
import type { Technique } from '../types';
import type { PkWorld } from '../world';
import { DuelKick } from './duelKick';
import { KeeperPerson, TakerPerson, type KeeperPlan, type TakerPlan } from './people';

/** Goal rate of one plan against another, with both people reacting in real time. */
export function goalRate(world: PkWorld, taker: TakerPlan, keeper: KeeperPlan, n: number, skill: { shooter?: ShooterSkill; keeper?: KeeperSkill; technique?: Technique } = {}, seed = 1): number {
  let goals = 0;
  for (let i = 0; i < n; i++) {
    world.reset();
    const k = new DuelKick(world, { seed: seed * 7919 + i * 131, pressure: 0, foot: i % 4 ? 'right' : 'left', runUp: 'normal', skill: { shooter: skill.shooter ?? PLAIN_SHOOTER, keeper: skill.keeper ?? PLAIN_KEEPER }, habits: habits([]), cpu: null });
    const a = new TakerPerson(taker, seed + i * 977, undefined, skill.technique), b = new KeeperPerson(keeper, seed + i * 613 + 7);
    for (let g = 0; !k.sim.result && g < 1600; g++) {
      const real = k.line.realAt(k.step), t = k.sim.t;
      if (t < 0.3) for (const m of [a.act(k.sim, real), b.act(k.sim, real)]) if (m) k.add({ step: k.step, move: m });
      k.advance(k.step + 1);
    }
    if (k.sim.result?.outcome === 'goal') goals++;
  }
  return goals / n;
}
