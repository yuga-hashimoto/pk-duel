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
