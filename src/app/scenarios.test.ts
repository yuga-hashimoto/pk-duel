import { describe, expect, it } from 'vitest';
import { idleInput, KickSim } from '../core/session';
import { DIFFICULTIES } from '../core/difficulty';
import { noHabits, play } from '../core/testkit';
import { KEEPERS, SHOOTERS } from '../core/roster';
import { initPhysics, PkWorld } from '../core/world';
import { COURSES, readSide } from './scenarios';

const read = COURSES.first[1]!.passed!;
const result = (aim: number, crossing: number, input: number | null) => ({
  result: {
    outcome: 'goal', target: { x: aim, y: 1 }, crossing: { x: crossing, y: 1 },
    keeperTarget: input === null ? null : { x: input, y: 1 },
  },
  // Automatic blocks after contact are not the learner's choice.
  keeper: { dive: { dir: 0 } },
} as unknown as KickSim);

describe('reading the striker in the tutorial', () => {
  it('credits the read of the intended direction even when the ball scatters', () => {
    expect(read(result(2.5, -2.4, 2.5))).toBe(true);
    expect(read(result(2.5, -2.4, -2.5))).toBe(false);
  });
  it('never credits an automatic central block if the player did not act', () => {
    expect(read(result(0.4, 0.3, null))).toBe(false);
    expect(read(result(0.4, 0.3, 0))).toBe(true);
  });
  it('uses the goalkeeper’s screen direction, not the inverted world axis', () => {
    expect([readSide(2.5), readSide(0.4), readSide(-2.5)]).toEqual([-1,0,1]);
  });
  it('is a motion-reading drill, not an early fake that changes the answer', () => {
    for (const step of [COURSES.first[1]!, COURSES.full[2]!, COURSES.full[3]!]) {
      expect(step.patch).toMatchObject({feintRate:0,bait:0,punish:0});
    }
  });
});

it('retries the true CPU shot with the same run-up and intended direction in physics', async () => {
  await initPhysics();
  const world = new PkWorld(), step = COURSES.first[1]!;
  const opts = { world, cfg: { ...DIFFICULTIES.beginner, ...step.patch }, seed: 33, habits: noHabits,
    pressure: 0, shooter: SHOOTERS.find(s=>s.id===step.shooter)!, keeper: KEEPERS.find(k=>k.id===step.keeper)!,
    human: 'keeper' as const, playerFoot: 'right' as const };
  const first = new KickSim(opts), original = play(first, idleInput);
  expect(read(first)).toBe(false);
  const retry = new KickSim(opts);
  const second = play(retry, (s) => ({...idleInput(), dive: s.t > -.15 && s.phase === 'runup' ? original.target : null }));
  expect(second.target).toEqual(original.target);
  expect(second.runUp).toBe(original.runUp);
  expect(second.technique).toBe(original.technique);
  expect(read(retry)).toBe(true);
});
