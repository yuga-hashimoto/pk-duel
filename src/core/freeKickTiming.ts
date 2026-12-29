import {IDEAL_RELEASE} from './constants';
import {clamp01} from './mathx';

export const FREE_KICK_ARM_BEFORE=.85;
export const FREE_KICK_TOLERANCE=.12;
export const FREE_KICK_IDEAL_MS=Math.round(-IDEAL_RELEASE*1000);
export type FreeKickTimingGrade='none'|'within'|'penalty';

/** The exact error used in the launch. Do not grade the rounded HUD time. */
export function freeKickTimingError(releaseAt:number|null):number{
  return releaseAt===null?1:Math.max(0,Math.abs(releaseAt-IDEAL_RELEASE)-FREE_KICK_TOLERANCE);
}
export function freeKickTimingGrade(releaseAt:number|null):FreeKickTimingGrade{
  return releaseAt===null?'none':freeKickTimingError(releaseAt)>0?'penalty':'within';
}
export function freeKickTimingProgress(time:number):number{
  return clamp01(1+time/FREE_KICK_ARM_BEFORE);
}
/** The display band ends at contact, even if the mathematical tolerance
 * extends past contact. A release after the kick cannot be accepted. */
export const FREE_KICK_TIMING_MARKS={
  start:freeKickTimingProgress(IDEAL_RELEASE-FREE_KICK_TOLERANCE),
  ideal:freeKickTimingProgress(IDEAL_RELEASE),
  end:freeKickTimingProgress(Math.min(0,IDEAL_RELEASE+FREE_KICK_TOLERANCE)),
};
