import {cardOf,membersOf,type Squad} from '../core/cards';
import type {PracticeSetup} from '../storage/practiceSetup';
import type {Scenario} from './scenarios';

/** One translation of a manual practice setup, used by both the editor and
 * the last-setup shortcut; never force the other role's drill filters. */
export function scenarioForPractice(p:PracticeSetup):Scenario{
  const role=p.role;
  return {
    manualRecord:true,human:role,view:role,shooter:p.opponents.keeper,keeper:p.opponents.shooter,difficulty:p.difficulty,
    patch:p.feints==='off'?{feintRate:0}:{feintRate:1.5},scale:p.speed,
    marks:p.marks==='on'?(role==='keeper'?'shooter':'keeper'):null,gaze:p.marks==='on'&&p.feints==='on',choose:true,
    ...(role==='keeper'&&p.technique!=='any'?{technique:p.technique}:{}),
    ...(role==='keeper'&&p.runUp!=='any'?{cpuRunUp:p.runUp}:{}),
    ...(role==='shooter'&&p.targetZone==='timing'?{releaseDrill:true}:role==='shooter'&&p.targetZone==='tour'?{targetTour:true}:role==='shooter'&&typeof p.targetZone==='number'?{targetZone:p.targetZone}:{}),
    ...(role==='keeper'&&p.keeperObjective==='read'?{readDrill:true}:{}),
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
