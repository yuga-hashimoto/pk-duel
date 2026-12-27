import { describe, expect, it } from 'vitest';
import type { KickResult } from './types';
import { courseMap, projectCoursePoint, GOAL_MAP } from './shotMap';
import { GOAL_HALF_W, GOAL_H } from './constants';

const r:Pick<KickResult,'target'|'crossing'|'keeperTarget'|'timingErrorMs'>={target:{x:2,y:1},crossing:{x:2.3,y:.6},keeperTarget:{x:-2.8,y:1.3},timingErrorMs:10};
describe('goal-line course map',()=>{
  it('projects the true proportions and mirrors left/right for the keeper view',()=>{
    const left=projectCoursePoint({x:-GOAL_HALF_W,y:GOAL_H},'shooter')!;
    expect(left.svg.x).toBeCloseTo(GOAL_MAP.cx-GOAL_HALF_W*GOAL_MAP.scale);
    expect(left.svg.y).toBeCloseTo(GOAL_MAP.floor-GOAL_H*GOAL_MAP.scale);
    const keeper=projectCoursePoint({x:-GOAL_HALF_W,y:GOAL_H},'keeper')!;
    expect(keeper.svg.x).toBeCloseTo(GOAL_MAP.cx+GOAL_HALF_W*GOAL_MAP.scale);
    expect(keeper.screen.x).toBe(GOAL_HALF_W);
  });
  it('shows measured crossing and committed keeper target, with the actual distance from aim',()=>{
    const m=courseMap(r,'shooter');
    expect(m.aim?.screen).toEqual(r.target);expect(m.crossing?.screen).toEqual(r.crossing);
    expect(m.dive?.screen).toEqual(r.keeperTarget);expect(m.gap).toBeCloseTo(.5);
  });
  it('measures the accepted dive command against the intended shot without inventing physical contact',()=>{
    const result={...r,crossing:null};
    const map=courseMap(result,'keeper');
    expect(map.diveAimGap).toBeCloseTo(Math.hypot(4.8,.3));
    expect(map.gap).toBeNull();
    expect(courseMap({...result,keeperTarget:null},'keeper').diveAimGap).toBeNull();
    expect(courseMap(result,'shooter').diveAimGap).toBeNull();
  });
  it('does not invent a crossing for a save, or a dive target for an automatic block',()=>{
    const m=courseMap({...r,crossing:null,keeperTarget:null},'keeper');
    expect(m.aim?.screen.x).toBe(-2);expect(m.crossing).toBeNull();expect(m.dive).toBeNull();expect(m.gap).toBeNull();
  });
  it('does not label a synthetic no-input shot as the human player’s intended aim',()=>{
    const result={...r,timingErrorMs:null};
    expect(courseMap(result,'shooter').aim).toBeNull();
    expect(courseMap(result,'shooter').gap).toBeNull();
    expect(courseMap(result,'keeper').aim).not.toBeNull(); // CPU still decided a target
  });
  it('clips far-out points visually but retains their actual coordinates and gap',()=>{
    const m=courseMap({...r,crossing:{x:11,y:5}},'shooter');
    expect(m.crossing?.clipped).toBe(true);
    expect(m.crossing?.screen).toEqual({x:11,y:5});expect(m.gap).toBeCloseTo(Math.hypot(9,4));
    expect(m.crossing!.svg.x).toBeLessThan(GOAL_MAP.width);
    expect(m.crossing!.svg.y).toBeGreaterThan(0);
  });
});
