import { Bot, type BotKind } from './ai/bots';
import { DIFFICULTIES } from './difficulty';
import { KEEPERS, SHOOTERS } from './roster';
import { KickSim, type Input } from './session';
import { habits } from './stats';
import type { Difficulty, Role } from './types';
import type { PkWorld } from './world';

/** Helpers shared by the simulation tests. */

/**
 * For tests that play hundreds of kicks. In CI one takes anything from 6 to 30 s, depending on what runs beside it, so the
 * usual limit of 30 s is too near. This one is there to catch a hang, not to time them.
 */
export const SIM_TIMEOUT = 120_000;
export const noHabits = habits([]);
export const makeSim = (world: PkWorld, d: Difficulty, i: number, human: Role | null, h = noHabits) => new KickSim({
  world, cfg: DIFFICULTIES[d], seed: i * 7919 + 13, habits: h, pressure: 0, shooter: SHOOTERS[i % SHOOTERS.length]!, keeper: KEEPERS[(i * 5 + 1) % KEEPERS.length]!, human, playerFoot: 'right',
});
export const speedOf = (d: Difficulty) => (DIFFICULTIES[d].speed[0] + DIFFICULTIES[d].speed[1]) / 2;
export function play(s: KickSim, input: (s: KickSim) => Input) {
  for (let g = 0; !s.result && g < 1600; g++) s.step(input(s));
  return s.result!;
}
export function successRate(world: PkWorld, d: Difficulty, human: Role, kind: BotKind, n: number): number {
  let ok = 0;
  for (let i = 0; i < n; i++) {
    const b = new Bot(kind, i * 104729 + 5, speedOf(d));
    if (play(makeSim(world, d, i, human), (s) => b.input(s)).outcome === (human === 'shooter' ? 'goal' : 'saved')) ok++;
  }
  return ok / n;
}
