import type { TargetZone } from './targetDrill';

/** Alternating low/high and left/right creates variety rather than repeating one corner. */
export const TARGET_TOUR_ORDER=[0,5,2,3,1,4] as const satisfies readonly TargetZone[];
export interface TargetTour {index:number;cleared:boolean}
export const beginTargetTour=():TargetTour=>({index:0,cleared:false});
export const targetTourZone=(tour:TargetTour):TargetZone=>TARGET_TOUR_ORDER[tour.index]!;
export const targetTourCompleted=(tour:TargetTour):number=>tour.index+Number(tour.cleared);
export const targetTourDone=(tour:TargetTour):boolean=>targetTourCompleted(tour)===TARGET_TOUR_ORDER.length;
/** Clearing the same area again (or missing on a review retry) does not alter mastery progress. */
export const recordTargetTour=(tour:TargetTour,hit:boolean):TargetTour=>hit&&!tour.cleared?{...tour,cleared:true}:tour;
/** Next moves only after a hit; after the final cleared area it starts a new lap. */
export function nextTargetTour(tour:TargetTour):TargetTour {
  if(!tour.cleared)return tour;
  return targetTourDone(tour)?beginTargetTour():{index:tour.index+1,cleared:false};
}
