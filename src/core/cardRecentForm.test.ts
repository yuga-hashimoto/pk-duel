import {expect,it} from 'vitest';
import {cardRecentForm,type CardFormKick} from './cardRecentForm';
const k=(success:boolean,extra:Partial<CardFormKick>={}):CardFormKick=>({mode:'shooter',role:'shooter',difficulty:'pro',outcome:success?'goal':'saved',success,playerCard:{id:'aoi',level:3},...extra});

it('uses the latest twenty same-card same-level same-difficulty CPU attempts without inferring old records',()=>{
  const records=[...Array.from({length:5},()=>k(true)),...Array.from({length:20},(_,i)=>k(i<7)),
    k(true,{playerCard:undefined}),k(true,{playerCard:{id:'aoi',level:2}}),k(true,{playerCard:{id:'sato',level:3}}),
    k(true,{difficulty:'world'}),k(true,{mode:'practice'}),k(true,{mode:'duel'}),k(true,{mode:'tutorial'})];
  expect(cardRecentForm(records,'aoi',3,'pro')).toEqual({attempts:20,success:7});
  expect(cardRecentForm(records,'aoi',2,'pro')).toEqual({attempts:1,success:1});
  expect(cardRecentForm(records,'aoi',1,'pro')).toEqual({attempts:0,success:0});
});
it('counts only actual on-target keeper opportunities and rejects invalid card levels',()=>{
  const save=(success:boolean,extra:Partial<CardFormKick>={})=>k(success,{role:'keeper',mode:'keeper',outcome:success?'saved':'goal',playerCard:{id:'silva',level:2},...extra});
  const records=[save(true),save(false),save(true,{mode:'shootout'}),save(false,{outcome:'miss'}),save(false,{outcome:'post'}),save(true,{mode:'duel'})];
  expect(cardRecentForm(records,'silva',2,'pro')).toEqual({attempts:3,success:2});
  expect(cardRecentForm(records,'silva',99,'pro')).toEqual({attempts:0,success:0});
});
