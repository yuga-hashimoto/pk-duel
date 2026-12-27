import { GOAL_HALF_W, GOAL_H } from './constants';
import { zoneIndex, ZONE_SIDE, ZONE_HEIGHT } from './stats';
import type { KickResult,Role } from './types';

export const TARGET_ZONES = [0,1,2,3,4,5] as const;
export type TargetZone = typeof TARGET_ZONES[number];
export function isTargetZone(value: unknown): value is TargetZone {
  return typeof value === 'number' && TARGET_ZONES.includes(value as TargetZone);
}

/** World zone and active player's screen zone are related by the same
 * involution; the keeper faces the opposite direction. */
export const zoneForView=(zone:number,role:Role):TargetZone=>(role==='keeper'?Math.floor(zone/3)*3+2-zone%3:zone) as TargetZone;

export function targetBounds(zone: TargetZone) {
  const col = zone % 3, upper = zone >= 3;
  const x = [-GOAL_HALF_W,-ZONE_SIDE,ZONE_SIDE,GOAL_HALF_W] as const;
  return {left:x[col]!,right:x[col+1]!,bottom:upper?ZONE_HEIGHT:0,top:upper?GOAL_H:ZONE_HEIGHT};
}

/** A placement success requires an actual goal crossing the intended physical area. */
export function targetHit(result: Pick<KickResult,'outcome'|'crossing'>, zone: TargetZone): boolean {
  const p = result.crossing;
  return result.outcome === 'goal' && p !== null && Number.isFinite(p.x) && Number.isFinite(p.y)
    && Math.abs(p.x) <= GOAL_HALF_W && p.y >= 0 && p.y <= GOAL_H && zoneIndex(p) === zone;
}
