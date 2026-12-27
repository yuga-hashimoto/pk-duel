import {describe,expect,it} from 'vitest';
import {TAKERS,GOALIES,STARTERS,membersOf} from '../core/cards';
import type {RivalKick} from '../core/recentForm';
import {cardText,translate} from '../i18n';
import {opponentPage,OPPONENT_PAGE_SIZE,recentRivals,rivalFocus} from './rivals';

const mine=new Set(membersOf(STARTERS)),rivals=TAKERS.filter(c=>!mine.has(c.id));
describe('expanded opponent selection',()=>{
  it('limits initial rendering and keeps the existing order of accessible rivals',()=>{
    expect(rivals.length).toBeGreaterThan(OPPONENT_PAGE_SIZE);
    const p=opponentPage(rivals,'en','',null,OPPONENT_PAGE_SIZE);
    expect(p.cards.map(c=>c.id)).toEqual(rivals.slice(0,OPPONENT_PAGE_SIZE).map(c=>c.id));
    expect(p.remaining).toBe(rivals.length-OPPONENT_PAGE_SIZE);
    expect(p.total).toBe(rivals.length);
    expect(p.pinned).toBeNull();
  });
  it('finds normalized names and styles throughout the catalog, not merely the visible page',()=>{
    const last=rivals.at(-1)!;
    for(const q of [last.profile.name.en.toUpperCase(),last.profile.name.ja,cardText('en',last.profile,'name'),translate('en',`form_${last.profile.form}`)]){
      const all=opponentPage(rivals,'en',`  ${q}  `,null,rivals.length);
      expect(all.cards.some(c=>c.id===last.id),q).toBe(true);
    }
    const n=String(last.profile.number);
    expect(opponentPage(rivals,'en',n,null,rivals.length).cards.some(c=>c.id===last.id)).toBe(true);
  });
  it('keeps the committed opponent visible even when search excludes them, without adding duplicates',()=>{
    const selected=rivals.at(-1)!;
    const none=opponentPage(rivals,'en','no-match-xyz',selected.id,OPPONENT_PAGE_SIZE);
    expect(none.total).toBe(0);expect(none.remaining).toBe(0);
    expect(none.cards.map(c=>c.id)).toEqual([selected.id]);expect(none.pinned).toBe(selected.id);
    const later=opponentPage(rivals,'en','',selected.id,OPPONENT_PAGE_SIZE);
    expect(later.cards[0]?.id).toBe(selected.id);expect(later.cards).toHaveLength(OPPONENT_PAGE_SIZE+1);
    const all=opponentPage(rivals,'en','',selected.id,rivals.length);
    expect(all.pinned).toBeNull();expect(all.cards).toHaveLength(rivals.length);
    expect(new Set(all.cards.map(c=>c.id)).size).toBe(rivals.length);
  });
  it('never reintroduces a selected card now in your own squad or from the other role',()=>{
    const gks=GOALIES.filter(c=>!mine.has(c.id));
    const p=opponentPage(gks,'en','no-match-xyz',STARTERS.keeper,OPPONENT_PAGE_SIZE);
    expect(p.cards).toEqual([]);expect(p.pinned).toBeNull();
    expect(opponentPage(rivals,'en','no-match-xyz',gks[0]!.id,OPPONENT_PAGE_SIZE).cards).toEqual([]);
  });
});

describe('recent rivals at a comparable difficulty',()=>{
  const kick=(opponentId:string,success:boolean,extra:Partial<RivalKick>={}):RivalKick=>({
    opponentId,success,role:'keeper',mode:'keeper',difficulty:'pro',outcome:success?'saved':'goal',...extra,
  });
  it('selects eligible recent opponents and keeps the latest ten comparable attempts per rival',()=>{
    const a=rivals[0]!,b=rivals[1]!,c=rivals[2]!;
    const records=[...Array.from({length:12},(_,i)=>kick(a.id,i<2||i>=8)),kick(b.id,true),kick(a.id,false),kick(c.id,true),
      kick(b.id,true,{outcome:'post'}),kick(b.id,true,{mode:'duel'}),kick(b.id,true,{mode:'practice'}),
      kick(b.id,true,{difficulty:'world'}),kick(STARTERS.takers[0]!,true),kick(GOALIES[0]!.id,true),kick('not-a-card',true)];
    const recent=recentRivals(rivals,records,'keeper','pro',2);
    expect(recent.map(r=>[r.card.id,r.attempts,r.success])).toEqual([[c.id,1,1],[a.id,10,4]]);
  });
  it('includes shooter misses in the denominator, but excludes another role and difficulty',()=>{
    const a=GOALIES[1]!,b=GOALIES[2]!;
    const shoot=(id:string,success:boolean,outcome:RivalKick['outcome']):RivalKick=>kick(id,success,{role:'shooter',mode:'shooter',outcome});
    expect(recentRivals(GOALIES,[shoot(a.id,true,'goal'),shoot(a.id,false,'miss'),shoot(b.id,false,'post'),kick(a.id,true),{...shoot(b.id,true,'goal'),difficulty:'legend'}],'shooter','pro',4).map(r=>[r.card.id,r.attempts,r.success])).toEqual([[b.id,1,0],[a.id,2,1]]);
  });
});

describe('targeted rival coaching',()=>{
  const k=(id:string,success:boolean,extra:Partial<RivalKick>={}):RivalKick=>({opponentId:id,success,role:'keeper',mode:'keeper',difficulty:'pro',outcome:success?'saved':'goal',...extra});
  it('requires a meaningful same-difficulty on-target CPU sample and excludes current starters',()=>{
    const a=rivals[0]!,b=rivals[1]!;
    const records=[...Array.from({length:4},()=>k(a.id,false)),k(a.id,false,{outcome:'miss'}),k(a.id,false,{difficulty:'world'}),k(a.id,false,{mode:'duel'}),k(a.id,false,{mode:'practice'}),
      ...Array.from({length:8},()=>k(STARTERS.takers[0]!,false)),...Array.from({length:5},(_,i)=>k(b.id,i===0))];
    expect(rivalFocus(rivals,records,'keeper','pro')).toMatchObject({card:b,attempts:5,success:1});
    expect(rivalFocus(rivals,records.slice(0,-5),'keeper','pro')).toBeNull();
  });
  it('uses only the recent sixty comparable attempts and a role-specific low rate',()=>{
    const a=rivals[0]!,b=rivals[1]!;
    expect(rivalFocus(rivals,[...Array.from({length:5},()=>k(a.id,false)),...Array.from({length:60},()=>k(b.id,true))],'keeper','pro')).toBeNull();
    expect(rivalFocus(rivals,Array.from({length:5},(_,i)=>k(a.id,i<2)),'keeper','pro')).toBeNull();
    const goalie=GOALIES.find(c=>!mine.has(c.id))!;
    const shots=Array.from({length:5},(_,i)=>k(goalie.id,i<2,{role:'shooter',mode:'shootout',outcome:i<2?'goal':'miss'}));
    expect(rivalFocus([goalie],shots,'shooter','pro')).toMatchObject({card:goalie,attempts:5,success:2});
  });
});
