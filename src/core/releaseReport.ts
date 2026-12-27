import {IDEAL_RELEASE} from './constants';

export interface ReleaseReport {
  beforeContactMs:number;
  idealBeforeContactMs:number;
  lateWindowMs:number;
  penalty:boolean;
}

/** Accuracy loss only uses late error beyond the effective tuning window. Keep that raw comparison. */
export function releaseReport(timingError:number,lateWindow:number):ReleaseReport|null {
  if(!Number.isFinite(timingError)||!Number.isFinite(lateWindow)||lateWindow<0)return null;
  return {
    beforeContactMs:Math.max(0,Math.round((-IDEAL_RELEASE-timingError)*1000)),
    idealBeforeContactMs:Math.round(-IDEAL_RELEASE*1000),
    lateWindowMs:Math.round(lateWindow*1000),
    penalty:timingError>lateWindow,
  };
}

/** A tactical early choice gives the keeper time, but only the raw late penalty hurts accuracy. */
export function releaseFeedbackKey(report:ReleaseReport):'early'|'late'|'perfect' {
  return report.penalty?'late':report.beforeContactMs-report.idealBeforeContactMs>280?'early':'perfect';
}

export const RELEASE_GRADES=['early','within','late','none'] as const;
export type ReleaseGrade=typeof RELEASE_GRADES[number];

/** Capture the actual verdict before rounding or a later tuning change.
 * An early decision may be tactical; only the late grade carries the timing penalty. */
export function gradeRelease(report:ReleaseReport|null):ReleaseGrade {
  if(!report)return 'none';
  const feedback=releaseFeedbackKey(report);
  return feedback==='perfect'?'within':feedback;
}
