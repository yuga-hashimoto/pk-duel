import { expect, it } from 'vitest';
import { keeperFocus } from './stats';
import type { KickRecord } from './types';

const kick = (technique: KickRecord['technique'], success: boolean): KickRecord => ({
  at: 0, mode: 'keeper', role: 'keeper', difficulty: 'amateur', opponentId: 'aoi', success,
  outcome: success ? 'saved' : 'goal', technique, target: { x: 2, y: 1 }, crossing: { x: 2, y: 1 },
  speed: 18, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.3, reactionMs: null,
  timingErrorMs: null, decisions: [],
});
it('ignores legacy records and unrecognized kick names rather than launching an invalid drill', () => {
  const old = Array.from({ length: 8 }, () => kick(undefined, false));
  const invalid = Array.from({ length: 8 }, () => kick('legacy' as KickRecord['technique'], false));
  expect(keeperFocus([...old, ...invalid], 'amateur')).toBeNull();
});
