import { expect, it } from 'vitest';
import { emptyPractice, practiceAttempt } from './practiceProgress';

it('counts only completed attempts and retains the best streak after a miss', () => {
  const p = [true, true, false, true, false, true, true, true].reduce(practiceAttempt, emptyPractice());
  expect(p).toEqual({ attempts: 8, successes: 6, streak: 3, best: 3 });
  expect(practiceAttempt(p, false)).toEqual({ attempts: 9, successes: 6, streak: 0, best: 3 });
});
it('does not mutate previous HUD snapshots or carry counts to a new session', () => {
  const fresh = emptyPractice();
  expect(practiceAttempt(fresh, false)).toEqual({ attempts: 1, successes: 0, streak: 0, best: 0 });
  expect(fresh).toEqual(emptyPractice());
  expect(emptyPractice()).not.toBe(fresh);
});
