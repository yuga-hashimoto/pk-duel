import {expect,it} from 'vitest';
import {IDEAL_RELEASE} from './constants';
import {FREE_KICK_ARM_BEFORE,FREE_KICK_TOLERANCE,freeKickTimingError,freeKickTimingGrade,freeKickTimingProgress,FREE_KICK_TIMING_MARKS} from './freeKickTiming';
it('uses the raw timing tolerance, independent of rounded milliseconds or outcome',()=>{
  const start=IDEAL_RELEASE-FREE_KICK_TOLERANCE;
  expect(freeKickTimingGrade(start)).toBe('within');
  expect(freeKickTimingGrade(start-1e-8)).toBe('penalty');
  expect(Math.round(-start*1000)).toBe(Math.round(-(start-1e-8)*1000));
  expect(freeKickTimingGrade(IDEAL_RELEASE)).toBe('within');
  expect(freeKickTimingGrade(-.001)).toBe('within');
  expect(freeKickTimingGrade(null)).toBe('none');
  expect(freeKickTimingError(null)).toBe(1);
});
it('derives the timing meter directly from the real arm window and physics tolerance',()=>{
  expect(freeKickTimingProgress(-FREE_KICK_ARM_BEFORE-.5)).toBe(0);
  expect(freeKickTimingProgress(0)).toBe(1);
  expect(FREE_KICK_TIMING_MARKS.start).toBeCloseTo(freeKickTimingProgress(IDEAL_RELEASE-FREE_KICK_TOLERANCE));
  expect(FREE_KICK_TIMING_MARKS.ideal).toBeCloseTo(freeKickTimingProgress(IDEAL_RELEASE));
  expect(FREE_KICK_TIMING_MARKS.end).toBe(1);
  expect(FREE_KICK_TIMING_MARKS.start).toBeLessThan(FREE_KICK_TIMING_MARKS.ideal);
});
