import {cardOf,goalieSkill,MAX_LEVEL,takerSkill,type Owned,type Squad} from '../core/cards';
import {cpuPool} from '../core/cpu';
import type {Difficulty} from '../core/types';
import type {Scenario} from './scenarios';

/** Test an owned card at its actual current level, without replacing a starter. */
export function cardTrialScenario(id:string,profile:{owned:Owned;squad:Squad},difficulty:Difficulty):Scenario|null {
  const card=cardOf(id),level=Object.hasOwn(profile.owned,id)?profile.owned[id]:undefined;
  if(!card||level===undefined||!Number.isInteger(level)||level<1||level>MAX_LEVEL)return null;
  const rival=cpuPool(card.kind==='taker'?'keeper':'taker',difficulty,profile.squad)[0];
  if(!rival)return null;
  const role=card.kind==='taker'?'shooter':'keeper';
  return {human:role,view:role,shooter:role==='shooter'?id:rival,keeper:role==='keeper'?id:rival,
    difficulty,patch:{},scale:1,marks:null,gaze:false,choose:true,limit:5,trialCard:{id,level}};
}

/** Same ability mapping as a real CPU match, but on an unrecorded practice kick. */
export function trialSkill(s:Scenario){
  const trial=s.trialCard,card=trial&&cardOf(trial.id);
  if(!trial||!card)return null;
  if(card.kind==='taker'&&s.human==='shooter'&&s.shooter===trial.id)return {shooter:takerSkill(card,trial.level)};
  if(card.kind==='keeper'&&s.human==='keeper'&&s.keeper===trial.id)return {keeper:goalieSkill(card,trial.level)};
  return null;
}
