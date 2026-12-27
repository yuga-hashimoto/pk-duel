import {expect,it} from 'vitest';
import {beginTargetTour,recordTargetTour,nextTargetTour,targetTourZone,targetTourCompleted,targetTourDone,TARGET_TOUR_ORDER} from './targetTour';
import {TARGET_ZONES} from './targetDrill';

it('covers each physical zone exactly once and alternates across the goal',()=>{
  expect([...TARGET_TOUR_ORDER].sort((a,b)=>a-b)).toEqual([...TARGET_ZONES]);
  let tour=beginTargetTour();
  expect(targetTourCompleted(tour)).toBe(0);
  for(let i=0;i<TARGET_TOUR_ORDER.length;i++){
    expect(targetTourZone(tour)).toBe(TARGET_TOUR_ORDER[i]);
    expect(nextTargetTour(tour)).toEqual(tour); // misses never advance
    tour=recordTargetTour(tour,true);
    expect(targetTourCompleted(tour)).toBe(i+1);
    expect(recordTargetTour(tour,true)).toEqual(tour); // retry never adds another cleared zone
    expect(recordTargetTour(tour,false)).toEqual(tour);
    expect(targetTourDone(tour)).toBe(i===5);
    if(i<5)tour=nextTargetTour(tour);
  }
  expect(nextTargetTour(tour)).toEqual(beginTargetTour());
});
it('does not mutate the old result through a miss, hit or next',()=>{
  const first=beginTargetTour();
  const hit=recordTargetTour(first,true);
  const second=nextTargetTour(hit);
  expect(targetTourCompleted(first)).toBe(0);
  expect(targetTourCompleted(hit)).toBe(1);
  expect(targetTourCompleted(second)).toBe(1);
  expect(targetTourZone(second)).not.toBe(targetTourZone(first));
});
