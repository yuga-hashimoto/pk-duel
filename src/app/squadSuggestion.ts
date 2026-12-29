import {cardOf,GOALIES,MAX_LEVEL,membersOf,squadStrength,strengthOf,TAKERS,TAKERS_IN_SQUAD,validSquad,type Card,type Owned,type Squad} from '../core/cards';

export interface SquadSuggestion{
  squad:Squad;
  before:number;
  after:number;
  changes:readonly {slot:number;from:string;to:string;before:number;after:number}[];
}

/** Optimize the displayed overall strength, not a prediction of match wins.
 * Only use genuinely owned cards at their present levels. On ties keep
 * current specialists, and retain their kick order rather than reshuffling. */
export function suggestSquad(current:Squad,owned:Owned):SquadSuggestion|null{
  const validLevel=(id:string)=>Object.hasOwn(owned,id)&&Number.isInteger(owned[id])&&owned[id]!>=1&&owned[id]!<=MAX_LEVEL;
  if(!validSquad(current,owned)||!membersOf(current).every(validLevel))return null;
  const existing=new Set(membersOf(current)),strength=(id:string)=>strengthOf(cardOf(id)!,owned[id]!);
  const rank=(cards:readonly Card[])=>cards.filter(c=>validLevel(c.id)).map(c=>c.id).sort((a,b)=>strength(b)-strength(a)||Number(existing.has(b))-Number(existing.has(a)));
  const keeper=rank(GOALIES)[0],best=rank(TAKERS).slice(0,TAKERS_IN_SQUAD);
  if(!keeper||best.length!==TAKERS_IN_SQUAD)return null;
  const chosen=new Set(best),newcomers=best.filter(id=>!existing.has(id));
  const squad:Squad={keeper,takers:current.takers.map(id=>chosen.has(id)?id:newcomers.shift()!)};
  if(!validSquad(squad,owned))return null;
  const before=squadStrength(current,owned),after=squadStrength(squad,owned);
  if(after<=before)return null; // Do not offer an invisible rounded-strength improvement.
  const next=membersOf(squad);
  const changes=membersOf(current).flatMap((from,i)=>from===next[i]?[]:[{slot:i-1,from,to:next[i]!,before:strength(from),after:strength(next[i]!)}]);
  return {squad,before,after,changes};
}
