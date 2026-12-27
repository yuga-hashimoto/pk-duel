import {COURSES,type Course} from './scenarios';
import type {Key} from '../i18n';

export type TutorialProgress=readonly Key[];
/** Stable lesson titles are IDs; old onboarding/skip flags are not mastery records. */
const IDS=COURSES.full.map(step=>step.title);
export function sanitizeTutorialProgress(raw:unknown):TutorialProgress{
  if(!Array.isArray(raw))return [];
  return IDS.filter(id=>raw.includes(id));
}
/** Mark only a full-course lesson whose actual simulation reached its pass/demo result. */
export function tutorialProgressAfter(previous:TutorialProgress,course:Course,index:number,done:boolean):TutorialProgress{
  if(!done||course!=='full')return previous;
  const id=COURSES.full[index]?.title;
  if(!id||previous.includes(id))return previous;
  return sanitizeTutorialProgress([...previous,id]);
}

/** Resume the first incomplete lesson; never assume that skipped onboarding mastered it. */
export function nextTutorialLesson(progress:TutorialProgress):number|null{
  const i=IDS.findIndex(id=>!progress.includes(id));return i<0?null:i;
}
