import {describe,expect,it} from 'vitest';
import {createShootout,createSuddenDeath,kicksOf,isSuddenDeath,nextTeam,recordKick,stakes,winnerOf,type Team} from './match';
const pair=(s:ReturnType<typeof createShootout>,first:boolean,second:boolean)=>recordKick(recordKick(s,first),second);
describe('sudden death from an empty scorecard',()=>{
  it.each(['you','cpu'] as const)('starts with %s and no fabricated kicks',first=>{
    const s=createSuddenDeath(first);
    expect(isSuddenDeath(s)).toBe(true);
    expect(kicksOf(s,'you')).toEqual([]);expect(kicksOf(s,'cpu')).toEqual([]);
    expect(nextTeam(s)).toBe(first);expect(winnerOf(s)).toBeNull();expect(stakes(s)).toBeNull();
  });
  it.each(['you','cpu'] as const)('settles only after both sides kick, whoever starts (%s)',first=>{
    const other:Team=first==='you'?'cpu':'you';
    const lead=recordKick(createSuddenDeath(first),true);
    expect(winnerOf(lead)).toBeNull();expect(stakes(lead)).toBe('must');
    expect(winnerOf(recordKick(lead,false))).toBe(first);
    const miss=recordKick(createSuddenDeath(first),false);
    expect(winnerOf(miss)).toBeNull();expect(stakes(miss)).toBe('win');
    expect(winnerOf(recordKick(miss,true))).toBe(other);
  });
  it('continues after both score or both miss and ends a later unequal pair',()=>{
    let s=pair(createSuddenDeath('you'),true,true);expect(winnerOf(s)).toBeNull();
    s=pair(s,false,false);expect(winnerOf(s)).toBeNull();expect(nextTeam(s)).toBe('you');
    s=pair(s,true,false);expect(winnerOf(s)).toBe('you');
    expect(kicksOf(s,'you')).toEqual([true,false,true]);expect(kicksOf(s,'cpu')).toEqual([true,false,false]);
    expect(()=>recordKick(s,true)).toThrow();
  });
  it('does not change the default five-kick shootout or its persisted shape',()=>{
    const s=createShootout('you');expect(s).toEqual({first:'you',kicks:[]});
    expect(isSuddenDeath(s)).toBe(false);expect(winnerOf(pair(s,true,false))).toBeNull();
  });
});
