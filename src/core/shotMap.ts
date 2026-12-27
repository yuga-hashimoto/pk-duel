import { GOAL_HALF_W, GOAL_H } from './constants';
import { clamp } from './mathx';
import type { KickResult, Role, Vec2 } from './types';

export const GOAL_MAP={width:300,height:145,cx:150,floor:119,scale:30,margin:8,half:GOAL_HALF_W,heightM:GOAL_H} as const;
export interface CoursePoint {screen:Vec2;svg:Vec2;clipped:boolean}

export function projectCoursePoint(point:Vec2|null,role:Role):CoursePoint|null {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const {cx,floor,scale,margin,width,height}=GOAL_MAP;
  // The goalkeeper faces the opposite way from the shooter.
  const screen={x:role==='keeper'?-point.x:point.x,y:point.y};
  const x=cx+screen.x*scale,y=floor-screen.y*scale;
  const svg={x:clamp(x,margin,width-margin),y:clamp(y,margin,height-margin)};
  return {screen,svg,clipped:svg.x!==x||svg.y!==y};
}

export function courseMap(result:Pick<KickResult,'target'|'crossing'|'keeperTarget'|'timingErrorMs'>,role:Role) {
  const aim=projectCoursePoint(role==='shooter'&&result.timingErrorMs===null?null:result.target,role);
  const crossing=projectCoursePoint(result.crossing,role),dive=projectCoursePoint(result.keeperTarget,role);
  const gap=aim&&crossing?Math.hypot(crossing.screen.x-aim.screen.x,crossing.screen.y-aim.screen.y):null;
  // A dive command is not a hand-contact position. Compare the two intended
  // directions only, even when the ball never reaches the goal line.
  const diveAimGap=role==='keeper'&&aim&&dive?Math.hypot(dive.screen.x-aim.screen.x,dive.screen.y-aim.screen.y):null;
  return {aim,crossing,dive,gap,diveAimGap};
}
