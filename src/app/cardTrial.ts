import {cardOf,goalieSkill,MAX_LEVEL,takerSkill,type Owned,type Squad} from '../core/cards';
import {cpuPool} from '../core/cpu';
import type {Difficulty} from '../core/types';
import type {Scenario} from './scenarios';
import type {PracticeSessionSummary} from './practiceSummary';

/** Fixed, unranked starting conditions for a five-kick comparison. Level,
 * account, time and earlier play do not enter the seed. Opponents and human
 * input can still respond differently to the actual card abilities. */
function cardTrialSeeds(id:string,rival:string,difficulty:Difficulty):number[]{
  let hash=0x811c9dc5;
  for(const ch of `card-trial:${id}:${rival}:${difficulty}`)hash=Math.imul(hash^ch.charCodeAt(0),0x01000193);
  return Array.from({length:5},(_,i)=>(hash^Math.imul(i+1,0x85ebca6b))>>>0);
}

/** Test the owned level, a temporary MAX preview of an owned card, or an unowned Lv1 loan. */
export function cardTrialScenario(id:string,profile:{owned:Owned;squad:Squad},difficulty:Difficulty,slot?:number,origin?:'shop',maxPreview?:true):Scenario|null {
  const card=cardOf(id),owned=Object.hasOwn(profile.owned,id),level=owned?profile.owned[id]:1;
  if(!card||level===undefined||!Number.isInteger(level)||level<1||level>MAX_LEVEL)return null;
  if(maxPreview&&(!owned||level===MAX_LEVEL||origin==='shop'))return null;
  const trialLevel=maxPreview?MAX_LEVEL:level;
  const rival=cpuPool(card.kind==='taker'?'keeper':'taker',difficulty,profile.squad)[0];
  if(!rival)return null;
  const role=card.kind==='taker'?'shooter':'keeper';
  // The original slot is navigation context only, never a squad edit or skill input.
  const compatibleSlot=slot!==undefined&&Number.isInteger(slot)&&(card.kind==='keeper'?slot===-1:slot>=0&&slot<profile.squad.takers.length);
  return {human:role,view:role,shooter:role==='shooter'?id:rival,keeper:role==='keeper'?id:rival,
    difficulty,patch:{},scale:1,marks:null,gaze:false,choose:true,limit:5,seeds:cardTrialSeeds(id,rival,difficulty),trialCard:{id,level:trialLevel,...(maxPreview?{maxPreview:true as const}:{}),...(!owned?{preview:true as const}:{}),...(origin==='shop'?{origin}:compatibleSlot?{slot}:{})}};
}

/** Offer a fresh five-kick trial at the other level only when the original
 * conditions still apply. Never reinterpret a historical retry as a fresh set. */
export function alternateCardTrial(summary:PracticeSessionSummary,profile:{owned:Owned;squad:Squad}):Scenario|null {
  const s=summary.scenario,trial=s.trialCard;
  if(!trial||trial.preview||trial.origin==='shop'||s.returnToPracticeSummary||s.replaySetup||s.limit!==5||summary.progress.attempts!==5)return null;
  const level=Object.hasOwn(profile.owned,trial.id)?profile.owned[trial.id]:undefined;
  if(level===undefined||level>=MAX_LEVEL||(!trial.maxPreview&&trial.level!==level))return null;
  const next=cardTrialScenario(trial.id,profile,s.difficulty,trial.slot,undefined,trial.maxPreview?undefined:true);
  if(!next?.trialCard||next.shooter!==s.shooter||next.keeper!==s.keeper||next.human!==s.human
     ||!s.seeds||next.seeds?.length!==s.seeds.length||!next.seeds.every((seed,i)=>seed===s.seeds![i]))return null;
  next.scale=s.scale;
  if(trial.album)next.trialCard.album={...trial.album,options:{...trial.album.options}};
  return next;
}

/** Same ability mapping as a real CPU match, but on an unrecorded practice kick. */
export function trialSkill(s:Scenario){
  const trial=s.trialCard,card=trial&&cardOf(trial.id);
  if(!trial||!card)return null;
  if(card.kind==='taker'&&s.human==='shooter'&&s.shooter===trial.id)return {shooter:takerSkill(card,trial.level)};
  if(card.kind==='keeper'&&s.human==='keeper'&&s.keeper===trial.id)return {keeper:goalieSkill(card,trial.level)};
  return null;
}
