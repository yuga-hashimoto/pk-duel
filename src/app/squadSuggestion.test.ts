import {expect,it} from 'vitest';
import {CARDS,GOALIES,MAX_LEVEL,membersOf,squadStrength,STARTERS,STARTER_CARDS,strengthOf,TAKERS,validSquad,type Owned,type Squad} from '../core/cards';
import {suggestSquad} from './squadSuggestion';

it('maximizes displayed strength from owned valid levels while preserving every retained player slot',()=>{
  const owned:Owned={...STARTER_CARDS,sofia_vale:10,aoi:4,silva:10,mina_kisaragi:2};
  const result=suggestSquad(STARTERS,owned)!;
  expect(result).not.toBeNull();expect(validSquad(result.squad,owned)).toBe(true);
  const rank=(list:typeof CARDS)=>list.filter(c=>owned[c.id]).map(c=>strengthOf(c,owned[c.id]!)).sort((a,b)=>b-a);
  const maximum=Math.round((rank(GOALIES)[0]!+rank(TAKERS).slice(0,5).reduce((a,b)=>a+b,0))/6);
  expect(result.after).toBe(maximum);expect(result.before).toBe(squadStrength(STARTERS,owned));
  expect(result.after).toBeGreaterThan(result.before);
  for(const id of STARTERS.takers)if(result.squad.takers.includes(id))expect(result.squad.takers.indexOf(id)).toBe(STARTERS.takers.indexOf(id));
  expect(result.changes.map(c=>[c.from,c.to])).toEqual(membersOf(STARTERS).flatMap((id,i)=>id===membersOf(result.squad)[i]?[]:[[id,membersOf(result.squad)[i]]]));
  expect(suggestSquad(result.squad,owned)).toBeNull();
});

it('does not recommend equal-strength churn, unowned or malformed current cards',()=>{
  expect(suggestSquad(STARTERS,STARTER_CARDS)).toBeNull();
  const owned={...STARTER_CARDS,sofia_vale:MAX_LEVEL+1,aoi:0,silva:NaN};
  expect(suggestSquad(STARTERS,owned)).toBeNull();
  expect(suggestSquad({...STARTERS,takers:[...STARTERS.takers.slice(0,4),'unknown']},owned)).toBeNull();
  expect(suggestSquad(STARTERS,{...owned,draven:0})).toBeNull();
});

it('prefers an existing player at a boundary tie and does not reshuffle retained specialists',()=>{
  const byStrength=new Map<number,string[]>();
  for(const c of TAKERS){const v=strengthOf(c,1);byStrength.set(v,[...(byStrength.get(v)??[]),c.id]);}
  const [value,ids]=[...byStrength].find(([,ids])=>ids.length>=2)!;
  const high=TAKERS.filter(c=>strengthOf(c,MAX_LEVEL)>value&&!ids.includes(c.id)).slice(0,4);
  expect(high).toHaveLength(4);
  const retained=ids[1]!,replacement=ids[0]!;
  const squad:Squad={keeper:STARTERS.keeper,takers:[retained,...high.map(c=>c.id)]};
  const owned:Owned={[squad.keeper]:1,[retained]:1,[replacement]:1,...Object.fromEntries(high.map(c=>[c.id,MAX_LEVEL])),silva:MAX_LEVEL};
  const result=suggestSquad(squad,owned)!;
  expect(result).not.toBeNull();expect(result.squad.takers).toEqual(squad.takers);
  expect(result.squad.keeper).toBe('silva');expect(result.changes).toHaveLength(1);
});
