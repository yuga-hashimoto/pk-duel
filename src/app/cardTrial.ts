import {cardOf,goalieSkill,MAX_LEVEL,takerSkill,type Owned,type Squad} from '../core/cards';
import {cpuPool} from '../core/cpu';
import type {Difficulty} from '../core/types';
import type {Scenario} from './scenarios';

/** Test owned cards at their actual level or preview unowned cards at level one. */
export function cardTrialScenario(id:string,profile:{owned:Owned;squad:Squad},difficulty:Difficulty,slot?:number,origin?:'shop'):Scenario|null {
  const card=cardOf(id),owned=Object.hasOwn(profile.owned,id),level=owned?profile.owned[id]:1;
  if(!card||level===undefined||!Number.isInteger(level)||level<1||level>MAX_LEVEL)return null;
  const rival=cpuPool(card.kind==='taker'?'keeper':'taker',difficulty,profile.squad)[0];
  if(!rival)return null;
  const role=card.kind==='taker'?'shooter':'keeper';
  // The original slot is navigation context only, never a squad edit or skill input.
  const compatibleSlot=slot!==undefined&&Number.isInteger(slot)&&(card.kind==='keeper'?slot===-1:slot>=0&&slot<profile.squad.takers.length);
  return {human:role,view:role,shooter:role==='shooter'?id:rival,keeper:role==='keeper'?id:rival,
    difficulty,patch:{},scale:1,marks:null,gaze:false,choose:true,limit:5,trialCard:{id,level,...(!owned?{preview:true as const}:{}),...(origin==='shop'?{origin}:compatibleSlot?{slot}:{})}};
}

/** Same ability mapping as a real CPU match, but on an unrecorded practice kick. */
export function trialSkill(s:Scenario){
  const trial=s.trialCard,card=trial&&cardOf(trial.id);
  if(!trial||!card)return null;
  if(card.kind==='taker'&&s.human==='shooter'&&s.shooter===trial.id)return {shooter:takerSkill(card,trial.level)};
  if(card.kind==='keeper'&&s.human==='keeper'&&s.keeper===trial.id)return {keeper:goalieSkill(card,trial.level)};
  return null;
}
