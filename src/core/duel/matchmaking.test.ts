import { expect, it } from 'vitest';
import { STARTERS, STARTER_CARDS } from '../cards';
import { closest, distance, type Candidate } from './matchmaking';
import { entryCost } from '../economy';
import { parseClient } from './protocol';
const a: Candidate = { me:{id:'a',name:'A',rating:1000,squad:STARTERS,levels:STARTER_CARDS},rookie:true,since:0 };
const rival=(rating:number,levels=STARTER_CARDS):Candidate=>({...a,rookie:false,me:{...a.me,id:'b',rating,levels}});
it('widens to 250 rating points but never beyond the final cap',()=>{
 expect(distance(a,rival(1150),0)).toBe(Infinity);
 expect(distance(a,rival(1150),6000)).toBeLessThan(Infinity);
 expect(distance(a,rival(1260),6000)).toBe(Infinity);
 expect(closest(a,[rival(1150),rival(1050)],6000)?.me.rating).toBe(1050);
});
it('rejects high power even with equal rating',()=>{
 const high=Object.fromEntries(Object.keys(STARTER_CARDS).map(k=>[k,10]));
 expect(distance(a,rival(1000,high),6000)).toBe(Infinity);
});
it('rookie quote becomes paid and invalid consent is not accepted',()=>{
 expect([entryCost(50,2),entryCost(50,1),entryCost(50,0)]).toEqual([0,0,50]);
 expect(parseClient('{"k":"again","maxStake":50}')).toEqual({k:'again',maxStake:50});
 expect(parseClient('{"k":"again","maxStake":-1}')).toEqual({k:'again'});
});

it('accepts only fixed quick-chat presets paired with their legacy emoji',()=>{
  expect(parseClient('{"k":"emote","i":0,"preset":"hello"}')).toEqual({k:'emote',i:0,preset:'hello'});
  expect(parseClient('{"k":"emote","i":2,"preset":"challenge"}')).toEqual({k:'emote',i:2,preset:'challenge'});
  expect(parseClient('{"k":"emote","i":4,"preset":"rematch"}')).toEqual({k:'emote',i:4,preset:'rematch'});
  expect(parseClient('{"k":"emote","i":4,"preset":"goodGame"}')).toEqual({k:'emote',i:4,preset:'goodGame'});
  expect(parseClient('{"k":"emote","i":2,"preset":"goodGame"}')).toBeNull();
  expect(parseClient('{"k":"emote","i":1}')).toEqual({k:'emote',i:1});
  expect(parseClient('{"k":"emote","i":0,"preset":"<script>"}')).toBeNull();
  expect(parseClient('{"k":"emote","i":3,"preset":"hello"}')).toBeNull();
  expect(parseClient('{"k":"emote","i":0,"preset":null}')).toBeNull();
});
