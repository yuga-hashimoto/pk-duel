import {cardOf,membersOf,type Card,type Squad} from '../core/cards';
import {BAIT_TRAINING_PATCH} from '../core/baitDrill';
import type {Difficulty} from '../core/types';
import type {PracticeSetup} from '../storage/practiceSetup';
import type {Key} from '../i18n';
import type {Scenario} from './scenarios';

/** One translation of a manual practice setup, used by both the editor and
 * the last-setup shortcut; never force the other role's drill filters. */
export function scenarioForPractice(p:PracticeSetup):Scenario{
  const role=p.role,bait=role==='keeper'&&p.keeperObjective==='bait';
  return {
    manualRecord:true,human:role,view:role,shooter:p.opponents.keeper,keeper:p.opponents.shooter,difficulty:p.difficulty,
    patch:{feintRate:p.feints==='off'?0:1.5,...(bait?BAIT_TRAINING_PATCH:{})},scale:p.speed,
    marks:p.marks==='on'?(role==='keeper'?'shooter':'keeper'):null,gaze:p.marks==='on'&&p.feints==='on',choose:true,
    ...(role==='keeper'&&p.technique!=='any'?{technique:p.technique}:{}),
    ...(role==='keeper'&&p.runUp!=='any'?{cpuRunUp:p.runUp}:{}),
    ...(role==='shooter'&&p.targetZone==='timing'?{releaseDrill:true}:role==='shooter'&&p.targetZone==='tour'?{targetTour:true}:role==='shooter'&&typeof p.targetZone==='number'?{targetZone:p.targetZone}:{}),
    ...(role==='keeper'&&p.keeperObjective==='read'?{readDrill:true}:{}),
    ...(bait?{baitDrill:true}:{}),
    ...(p.length&&!(role==='shooter'&&p.targetZone==='tour')?{limit:p.length}:{}),
  };
}

/** Do not silently substitute a different opponent if the previous one has joined
 * the squad. The normal drill editor remains available to choose a new rival. */
export function lastPracticeScenario(started:boolean,p:PracticeSetup,squad:Squad):Scenario|null{
  if(!started)return null;
  const id=p.opponents[p.role],card=cardOf(id);
  if(!card||card.kind!==(p.role==='keeper'?'taker':'keeper')||membersOf(squad).includes(id))return null;
  return scenarioForPractice(p);
}

/** The same isolated rival exercise from match setup or the records coach. */
export function rivalPracticeScenario(card:Card,difficulty:Difficulty,squad:Squad,origin:'setup'|'stats'):Scenario|null{
  if(membersOf(squad).includes(card.id))return null;
  const human=card.kind==='taker'?'keeper':'shooter';
  return {human,view:human,shooter:human==='keeper'?card.id:squad.takers[0]!,keeper:human==='shooter'?card.id:squad.keeper,
    difficulty,patch:{},scale:.75,marks:human==='keeper'?'shooter':'keeper',gaze:true,choose:true,
    ...(origin==='setup'?{returnToSetup:true}:{returnToStats:true})};
}

/** The selected objective label; saved shortcuts and the editor describe exactly the same drill. */
export function practiceSetupObjectiveKey(p:PracticeSetup):Key{
  return p.role==='keeper'?(p.keeperObjective==='bait'?'t10':p.keeperObjective==='read'?'readDrillT':'saves'):p.targetZone==='timing'?'releaseReportT':p.targetZone==='tour'?'targetTourT':p.targetZone==='free'?'targetDrillFree':`z${p.targetZone}`;
}
