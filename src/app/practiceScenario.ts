import {cardOf,membersOf,takerProfile,GOALIES,TAKERS,type Card,type Squad} from '../core/cards';
import {BAIT_TRAINING_PATCH} from '../core/baitDrill';
import {RUN_UP_ORDER} from '../core/kick';
import type {Difficulty,Foot,Role,Technique,RunUp} from '../core/types';
import {cpuPool} from '../core/cpu';
import {DEFAULT_PRACTICE,RANDOM_PRACTICE_OPPONENT,type PracticeSetup} from '../storage/practiceSetup';
import type {Key} from '../i18n';
import type {ShooterProfile} from '../core/roster';
import {zoneForView,type TargetZone} from '../core/targetDrill';
import type {Scenario} from './scenarios';

/** Fresh shots follow the selected card, just like a match. A replay or an explicitly
 * reopened old drill may retain its recorded conditions instead of changing settings. */
export function practiceFoot(role:Role|null,cardFoot:Foot,legacy:Foot,historical?:Foot):Foot{
  return role==='shooter'?historical??cardFoot:legacy;
}

/** Let a keyboard/gamepad player try a card's real signature immediately.
 * A deliberate choice remains local to the current free shooter practice set;
 * a pointer flick still classifies its own technique. */
export function practiceTechnique(s:Scenario,preferred:Technique,signature:Technique|null,picked?:Technique):Technique{
  return s.human==='shooter'&&s.choose?(picked??(s.trialCard?signature??preferred:preferred)):preferred;
}

/** One translation of a manual practice setup, used by both the editor and
 * the last-setup shortcut; never force the other role's drill filters. */
export function scenarioForPractice(p:PracticeSetup):Scenario{
  const role=p.role,bait=role==='keeper'&&p.keeperObjective==='bait',mixed=p.opponents[role]===RANDOM_PRACTICE_OPPONENT;
  const fixed=(r:Role)=>p.opponents[r]===RANDOM_PRACTICE_OPPONENT?DEFAULT_PRACTICE.opponents[r]:p.opponents[r];
  return {
    manualRecord:true,human:role,view:role,shooter:fixed('keeper'),keeper:fixed('shooter'),difficulty:p.difficulty,
    ...(mixed?{mixedOpponent:true}:{}),
    patch:{feintRate:p.feints==='off'?0:1.5,...(bait?BAIT_TRAINING_PATCH:{})},scale:p.speed,
    marks:p.marks==='on'?(role==='keeper'?'shooter':'keeper'):null,gaze:p.marks==='on'&&p.feints==='on',choose:true,
    ...(role==='keeper'&&p.technique!=='any'?{technique:p.technique}:{}),
    ...(role==='keeper'?(p.runUp==='mixed'?{mixedRunUp:true}:p.runUp!=='any'?{cpuRunUp:p.runUp}:{}):{}),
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
  const id=p.opponents[p.role];
  if(id===RANDOM_PRACTICE_OPPONENT)return mixedPracticeOpponent(p.role,p.difficulty,squad,null,()=>0)?scenarioForPractice(p):null;
  const card=cardOf(id);
  if(!card||card.kind!==(p.role==='keeper'?'taker':'keeper')||membersOf(squad).includes(id))return null;
  return scenarioForPractice(p);
}

/** A difficulty-appropriate, eligible CPU opponent; avoid immediate repetition
 * whenever the pool has more than one. Existing fixed-opponent records stay separate. */
function practicePool(role:Role,difficulty:Difficulty,squad:Squad):string[]{
  const kind=role==='shooter'?'keeper':'taker',taken=new Set(membersOf(squad)),pool=cpuPool(kind,difficulty,squad);
  return pool.length?pool:(kind==='keeper'?GOALIES:TAKERS).filter(c=>!taken.has(c.id)).map(c=>c.id);
}
export function mixedPracticeOpponent(role:Role,difficulty:Difficulty,squad:Squad,previous:string|null,random:()=>number):string|null{
  const pool=practicePool(role,difficulty,squad),fresh=pool.filter(id=>id!==previous),choices=fresh.length?fresh:pool;
  return choices.length?choices[Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)))]??null:null;
}

/** Report-based training uses the active squad and an eligible difficulty-level
 * rival. Do not face a clone of the player's current goalkeeper. */
export function placementPracticeScenario(difficulty:Difficulty,targetZone:TargetZone,squad:Squad):Scenario|null{
  const keeper=practicePool('shooter',difficulty,squad)[0];
  if(!keeper)return null;
  return {human:'shooter',view:'shooter',difficulty,shooter:squad.takers[0]!,keeper,
    patch:{feintRate:0},scale:.75,marks:'keeper',gaze:false,choose:true,targetZone,returnToStats:true};
}
/** Use the eligible taker most familiar with the chosen technique. The actual
 * technique remains forced so the goal of the isolated drill stays constant. */
export function keeperTechniqueScenario(difficulty:Difficulty,technique:Technique,squad:Squad):Scenario|null{
  const weight=(id:string)=>takerProfile(id).kicks[technique]??0;
  const shooter=practicePool('keeper',difficulty,squad).sort((a,b)=>weight(b)-weight(a))[0];
  if(!shooter)return null;
  return {human:'keeper',view:'keeper',difficulty,shooter,keeper:squad.keeper,technique,
    patch:{feintRate:0,punish:0,bait:0},scale:.75,marks:'shooter',gaze:false,returnToStats:true};
}

/** The report's mechanics coaches share the same eligible difficulty pool
 * as placement/technique drills. Keep the current active team on your side. */
export function reportMechanicsScenario(difficulty:Difficulty,squad:Squad,objective:'read'|'bait'|'release'):Scenario|null{
  const human=objective==='release'?'shooter':'keeper',rival=practicePool(human,difficulty,squad)[0];
  if(!rival)return null;
  const scenario:Scenario={human,view:human,difficulty,shooter:human==='keeper'?rival:squad.takers[0]!,keeper:human==='shooter'?rival:squad.keeper,
    patch:{feintRate:0},scale:.75,marks:human==='keeper'?'shooter':'keeper',gaze:false,returnToStats:true};
  if(objective==='release'){scenario.releaseDrill=true;scenario.choose=true;}
  else if(objective==='read'){scenario.patch={feintRate:0,punish:0,bait:0};scenario.readDrill=true;}
  else {scenario.patch={...BAIT_TRAINING_PATCH,feintRate:0};scenario.baitDrill=true;}
  return scenario;
}

export function mixedPracticeRunUp(previous:RunUp|null,random:number):RunUp{
  const pool=RUN_UP_ORDER.filter(r=>r!==previous);
  return pool[Math.min(pool.length-1,Math.max(0,Math.floor(random*pool.length)))]!;
}

/** A reach/timing exercise, not a prediction test: the intended shot region
 * is known, but physical execution error and the real kicker motion remain. */
export function keeperZoneScenario(difficulty:Difficulty,zone:TargetZone,squad:Squad):Scenario|null{
  const shooter=mixedPracticeOpponent('keeper',difficulty,squad,null,()=>0);
  if(!shooter)return null;
  return {human:'keeper',view:'keeper',shooter,keeper:squad.keeper,difficulty,keeperZone:zone,technique:'inside',
    patch:{feintRate:0,bait:0,punish:0},scale:.75,marks:'shooter',gaze:false,returnToStats:true};
}
/** Profile zone weights are natural-side first, not world order for a
 * left-footer. Clone only for this drill and leave real execution scatter. */
export function shooterForKeeperZone(profile:ShooterProfile,zone:TargetZone):ShooterProfile{
  const weights:[number,number,number,number,number,number]=[0,0,0,0,0,0];
  weights[zoneForView(zone,profile.foot==='left'?'keeper':'shooter')]=1;
  return {...profile,zones:weights};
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
