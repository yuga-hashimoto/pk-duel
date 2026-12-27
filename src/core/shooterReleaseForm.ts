import {recentMatching} from './recentMatching';
import {RELEASE_GRADES,type ReleaseGrade} from './releaseReport';
import type {Difficulty,KickRecord} from './types';

interface ReleaseBucket {attempts:number;goals:number}
export interface ShooterReleaseForm extends Record<ReleaseGrade,ReleaseBucket>{attempts:number}

/** Compare actual decisions and goal outcomes for the latest twenty tracked
 * regular CPU kicks at one difficulty. Legacy attempts cannot establish a grade. */
export function shooterReleaseForm(records:readonly KickRecord[],difficulty:Difficulty):ShooterReleaseForm{
  const recent=recentMatching(records,20,r=>r.role==='shooter'&&r.difficulty===difficulty&&(r.mode==='shooter'||r.mode==='shootout')
    &&r.releaseGrade!==undefined&&RELEASE_GRADES.includes(r.releaseGrade));
  const form:ShooterReleaseForm={attempts:recent.length,early:{attempts:0,goals:0},within:{attempts:0,goals:0},late:{attempts:0,goals:0},none:{attempts:0,goals:0}};
  for(const r of recent){const bucket=form[r.releaseGrade!];bucket.attempts++;if(r.outcome==='goal')bucket.goals++;}
  return form;
}
