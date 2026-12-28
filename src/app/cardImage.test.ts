import { describe,expect,it } from 'vitest';
import { cardOf,MAX_LEVEL,strengthOf } from '../core/cards';
import { cardImageModel } from './cardImage';

describe('shareable card snapshot',()=>{
  const card=cardOf('astra')!;
  it('describes only the actual owned level and public card properties',()=>{
    const model=cardImageModel(card,MAX_LEVEL,'ja');
    expect(model).toMatchObject({id:'astra',level:MAX_LEVEL,max:true,strength:strengthOf(card,MAX_LEVEL),rarity:card.rarity});
    expect(model?.name).toBeTruthy();
    expect(Object.keys(model!).sort()).toEqual(['id','level','max','name','rarity','role','strength','levelLabel','strengthLabel'].sort());
  });
  it('does not claim max or ownership for a preview or invalid level',()=>{
    expect(cardImageModel(card,undefined,'en')).toBeNull();
    expect(cardImageModel(card,0,'en')).toBeNull();
    expect(cardImageModel(card,MAX_LEVEL+1,'en')).toBeNull();
    expect(cardImageModel(card,MAX_LEVEL-1,'en')?.max).toBe(false);
  });
});
