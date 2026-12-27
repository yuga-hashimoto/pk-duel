import {DIFFICULTY_ORDER} from './difficulty';
import {cardOf,MAX_LEVEL} from './cards';
import {comparableFormKick,type FormKick,type FormWindow} from './recentForm';
import {recentMatching} from './recentMatching';
import type {Difficulty,KickRecord} from './types';

export type CardFormKick=FormKick&Pick<KickRecord,'playerCard'>;

/** Only actual recorded CPU play at this card's level and difficulty. Legacy
 * rows without the local card snapshot cannot be assigned to a player. */
export function cardRecentForm(records:readonly CardFormKick[],id:string,level:number,difficulty:Difficulty):FormWindow{
  const card=cardOf(id);
  if(!card||!Number.isInteger(level)||level<1||level>MAX_LEVEL)return {attempts:0,success:0};
  const role=card.kind==='taker'?'shooter':'keeper';
  const sample=recentMatching(records,20,k=>k.playerCard?.id===id&&k.playerCard.level===level&&comparableFormKick(k,role,difficulty));
  return {attempts:sample.length,success:sample.filter(k=>k.success).length};
}

export interface CardLevelForm extends FormWindow {level:number}
export interface CardDifficultyForm extends CardLevelForm {difficulty:Difficulty}
/** Bounded separate windows for each actually played difficulty and level. */
function collectCardForms(records:readonly CardFormKick[],id:string,onlyDifficulty?:Difficulty):CardDifficultyForm[]{
  const card=cardOf(id);if(!card)return [];
  const role=card.kind==='taker'?'shooter':'keeper',rows=new Map<string,CardDifficultyForm>();let full=0;
  const maxWindows=MAX_LEVEL*(onlyDifficulty?1:DIFFICULTY_ORDER.length);
  for(let i=records.length-1;i>=0&&full<maxWindows;i--){
    const k=records[i]!,p=k.playerCard,difficulty=k.difficulty;
    if(p?.id!==id||!Number.isInteger(p.level)||p.level<1||p.level>MAX_LEVEL||!DIFFICULTY_ORDER.includes(difficulty)
      ||(onlyDifficulty&&difficulty!==onlyDifficulty)||!comparableFormKick(k,role,difficulty))continue;
    const key=`${difficulty}:${p.level}`,row=rows.get(key)??{difficulty,level:p.level,attempts:0,success:0};
    if(row.attempts>=20)continue;
    row.attempts++;if(k.success)row.success++;if(row.attempts===20)full++;
    rows.set(key,row);
  }
  return [...rows.values()].sort((a,b)=>DIFFICULTY_ORDER.indexOf(a.difficulty)-DIFFICULTY_ORDER.indexOf(b.difficulty)||a.level-b.level);
}
export const cardAllForms=(records:readonly CardFormKick[],id:string):CardDifficultyForm[]=>collectCardForms(records,id);
export const cardLevelForms=(records:readonly CardFormKick[],id:string,difficulty:Difficulty):CardLevelForm[]=>
  collectCardForms(records,id,difficulty).map(row=>({level:row.level,attempts:row.attempts,success:row.success}));
