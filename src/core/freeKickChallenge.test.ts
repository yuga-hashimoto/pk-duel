import {expect,it} from 'vitest';
import {beginFreeKickChallenge,nextFreeKickPosition,recordFreeKickChallenge,FREE_KICK_CHALLENGE_KICKS} from './freeKickChallenge';
it('precommits five positions, covers all three and avoids a repeated bag boundary',()=>{
  const run=beginFreeKickChallenge(()=>.5);
  expect(run.positions).toHaveLength(5);expect(new Set(run.positions.slice(0,3))).toEqual(new Set(['left','center','right']));
  expect(run.positions[2]).not.toBe(run.positions[3]);expect(run.attempts).toBe(0);expect(run.goals).toBe(0);expect(FREE_KICK_CHALLENGE_KICKS).toBe(5);
});
it('credits only an actually judged shot from the current spot and never exceeds five',()=>{
  let run=beginFreeKickChallenge(()=>.2);const initial=run,first=nextFreeKickPosition(run)!;
  expect(nextFreeKickPosition(run)).toBe(first);
  expect(recordFreeKickChallenge(run,first,null)).toBe(run);
  expect(recordFreeKickChallenge(run,first==='left'?'right':'left','goal')).toBe(run);
  for(const result of ['goal','saved','post','miss','goal'] as const)run=recordFreeKickChallenge(run,nextFreeKickPosition(run)!,result);
  expect(run.attempts).toBe(5);expect(run.goals).toBe(2);expect(run.history).toEqual(['goal','saved','post','miss','goal']);
  expect(nextFreeKickPosition(run)).toBeNull();expect(recordFreeKickChallenge(run,'center','goal')).toBe(run);
  expect(initial.history).toEqual([]);expect(initial.attempts).toBe(0);
});
