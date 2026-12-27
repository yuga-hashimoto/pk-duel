import { expect, it } from 'vitest';
import { shooterFocus } from './stats';
import type { KickRecord } from './types';

const kick = (p: Partial<KickRecord> = {}): KickRecord => ({
  at: 0, mode: 'shooter', role: 'shooter', difficulty: 'pro', opponentId: 'mizuno',
  success: false, outcome: 'saved', target: { x: -2.3, y: .6 }, crossing: { x: 2.4, y: 2 },
  speed: 20, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -.1,
  reactionMs: 100, timingErrorMs: 0, decisions: [], ...p,
});
const shots = (n: number, p: Partial<KickRecord> = {}) => Array.from({ length: n }, () => kick(p));
const goal = { success: true, outcome: 'goal' } as const;
it('coaches the worst adequately sampled aimed zone, not where the ball crossed', () => {
  const other = { target: {x:2.3,y:2} };
  expect(shooterFocus([...shots(4), kick(goal), ...shots(3,other), ...shots(2,{...other,...goal})], 'pro'))
    .toEqual({ zone: 0, attempts: 5, success: 1 });
});
it('requires a recent released CPU attempt at the selected difficulty and excludes legacy invalid targets', () => {
  expect(shooterFocus([...shots(4), ...shots(8,{timingErrorMs:null}), ...shots(8,{timingErrorMs:NaN}),
    ...shots(8,{target:{x:NaN,y:0}}), ...shots(8,{mode:'duel'}), ...shots(8,{mode:'practice'}),
    ...shots(8,{mode:'tutorial'}), ...shots(8,{difficulty:'amateur'}), ...shots(8,{role:'keeper'})], 'pro')).toBeNull();
});
it('ignores stale failures and only recommends zones with enough failures and <60% success', () => {
  expect(shooterFocus([...shots(9), ...shots(60,{...goal,target:{x:0,y:2}})],'pro')).toBeNull();
  expect(shooterFocus([...shots(3),...shots(5,goal)],'pro')).toBeNull();
  expect(shooterFocus([...shots(2),...shots(3,goal)],'pro')).toBeNull();
  expect(shooterFocus([...shots(4),...shots(6,goal)],'pro')).toBeNull();
  expect(shooterFocus([...shots(3),...shots(2,{...goal,mode:'shootout'})],'pro')).toEqual({zone:0,attempts:5,success:2});
});
it('breaks equal rates by sample size then stable zone order', () => {
  expect(shooterFocus([...shots(5),...shots(6,{target:{x:2.5,y:2}})],'pro')?.zone).toBe(5);
  expect(shooterFocus([...shots(5,{target:{x:2.5,y:2}}),...shots(5)],'pro')?.zone).toBe(0);
});
