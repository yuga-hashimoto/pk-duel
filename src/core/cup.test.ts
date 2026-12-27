import { expect,it } from 'vitest';
import { cupFinish, cupResult } from './cup';
import { sanitize } from '../storage/db';
it('resumes the stage, retries losses, and counts a medal only after all three wins',()=>{
 let p={stage:0,best:0,medals:0};
 p=cupResult(p,true);expect(p).toEqual({stage:1,best:1,medals:0});
 expect(cupResult(p,false)).toEqual(p);
 p=cupResult(cupResult(p,true),true);expect(p).toEqual({stage:0,best:3,medals:1});
 expect(sanitize({cup:p,ballStyle:'ocean',kitStyle:'ice'})).toMatchObject({cup:p,ballStyle:'ocean',kitStyle:'ice'});
 expect(sanitize({cup:{stage:999},ballStyle:'unrecognized'})).toMatchObject({cup:{stage:2},ballStyle:'classic'});
});

it('uses the stage just played, even after a medal resets the saved stage', () => {
  expect(cupFinish(undefined, true)).toBeNull();
  expect(cupFinish(0, true)).toBe('advance');
  expect(cupFinish(1, true)).toBe('advance');
  expect(cupFinish(2, false)).toBe('retry');
  expect(cupFinish(2, true)).toBe('champion');
});
