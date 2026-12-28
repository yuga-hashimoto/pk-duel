import { describe, expect, it } from 'vitest';
import { CARDS, MAX_LEVEL, STARTER_CARDS, strengthOf, type Owned } from '../core/cards';
import { cardText } from '../i18n';
import { albumCards, ALBUM_DEFAULT } from './album';

const takers=CARDS.filter(c=>c.kind==='taker');
describe('player album',()=>{
  it('keeps the original default order, with the acquired players first',()=>{
    const expected=[...takers].sort((a,b)=>Number(!!STARTER_CARDS[b.id])-Number(!!STARTER_CARDS[a.id])||b.rarity-a.rarity||strengthOf(b,STARTER_CARDS[b.id]??1)-strengthOf(a,STARTER_CARDS[a.id]??1));
    expect(albumCards('taker',STARTER_CARDS,'ja',ALBUM_DEFAULT)).toEqual(expected);
  });
  it('filters by acquisition and role; the total collection is untouched',()=>{
    const owned=albumCards('taker',STARTER_CARDS,'ja',{...ALBUM_DEFAULT,filter:'owned'});
    const missing=albumCards('taker',STARTER_CARDS,'ja',{...ALBUM_DEFAULT,filter:'missing'});
    expect(owned).toHaveLength(5);expect(missing).toHaveLength(takers.length-5);
    expect(owned.every(c=>!!STARTER_CARDS[c.id])).toBe(true);
    expect(missing.every(c=>!STARTER_CARDS[c.id])).toBe(true);
    expect(albumCards('keeper',STARTER_CARDS,'ja',{...ALBUM_DEFAULT,filter:'owned'}).map(c=>c.id)).toEqual(['mizuno']);
  });
  it('sorts acquired cards by their current trained strength, not rarity or base strength',()=>{
    const levels:Owned=Object.fromEntries(takers.map((c,i)=>[c.id,1+(i%10)]));
    const sorted=albumCards('taker',levels,'en',{...ALBUM_DEFAULT,order:'strength'});
    const strengths=sorted.map(c=>strengthOf(c,levels[c.id]!));
    expect(strengths).toEqual([...strengths].sort((a,b)=>b-a));
    expect(sorted).toHaveLength(takers.length);
  });
  it('searches owned names across the current language, Japanese and English, with normalized input',()=>{
    const c=takers.find(x=>x.id==='sato')!;
    for(const q of [cardText('ja',c.profile,'name'),cardText('en',c.profile,'name').toUpperCase(),'  '+cardText('en',c.profile,'name')+'  ']){
      expect(albumCards('taker',STARTER_CARDS,'ja',{...ALBUM_DEFAULT,query:q}).map(v=>v.id)).toContain(c.id);
    }
  });
  it('does not reveal the identity of unacquired cards via a search',()=>{
    const c=takers.find(x=>!STARTER_CARDS[x.id])!;
    const result=albumCards('taker',STARTER_CARDS,'en',{...ALBUM_DEFAULT,query:c.profile.name.en});
    expect(result.some(x=>x.id===c.id)).toBe(false);
    expect(result.every(x=>!!STARTER_CARDS[x.id])).toBe(true);
  });
});

describe('album filters for the expanded player catalog',()=>{
  it('filters exact visible rarity without changing acquisition or current-level ordering',()=>{
    for(const rarity of [1,2,3,4,5] as const){
      const result=albumCards('taker',STARTER_CARDS,'ja',{...ALBUM_DEFAULT,rarity});
      expect(result.map(c=>c.id)).toEqual(albumCards('taker',STARTER_CARDS,'ja',ALBUM_DEFAULT).filter(c=>c.rarity===rarity).map(c=>c.id));
    }
  });
  it('combines form, signature, rarity and search using only signed takers',()=>{
    const first=takers.find(c=>c.kind==='taker'&&STARTER_CARDS[c.id])!;
    if(first.kind!=='taker')throw Error('Expected a taker');
    const all:Owned=Object.fromEntries(takers.map(c=>[c.id,1]));
    const options={...ALBUM_DEFAULT,filter:'owned' as const,rarity:first.rarity,signature:first.signature,form:first.profile.form};
    const expected=albumCards('taker',all,'ja',ALBUM_DEFAULT).filter(c=>c.kind==='taker'&&c.rarity===first.rarity&&c.signature===first.signature&&c.profile.form===first.profile.form);
    expect(albumCards('taker',all,'ja',options).map(c=>c.id)).toEqual(expected.map(c=>c.id));
    expect(albumCards('taker',all,'ja',{...options,query:first.profile.name.en}).map(c=>c.id)).toEqual([first.id]);
    expect(albumCards('taker',all,'ja',{...options,query:'nonexistent'})).toEqual([]);
  });
  it('does not expose locked players through a signature or form even if called outside the owned filter',()=>{
    const locked=takers.find(c=>c.kind==='taker'&&!STARTER_CARDS[c.id])!;
    if(locked.kind!=='taker')throw Error('Expected a taker');
    for(const filter of ['all','owned','missing'] as const){
      const result=albumCards('taker',STARTER_CARDS,'en',{...ALBUM_DEFAULT,filter,signature:locked.signature,form:locked.profile.form});
      expect(result.every(c=>!!STARTER_CARDS[c.id])).toBe(true);
      expect(result.some(c=>c.id===locked.id)).toBe(false);
    }
  });
  it('never applies taker-only form and signature restrictions to the goalkeeper collection',()=>{
    const baseline=albumCards('keeper',STARTER_CARDS,'ja',{...ALBUM_DEFAULT,filter:'owned'});
    expect(albumCards('keeper',STARTER_CARDS,'ja',{...ALBUM_DEFAULT,filter:'owned',signature:'curl',form:'robot'})).toEqual(baseline);
  });
});

describe('mastered cards',()=>{
  it('returns only actually owned max-level players of the selected role',()=>{
    const levels:Owned={...STARTER_CARDS,astra:MAX_LEVEL,mizuno:MAX_LEVEL,sato:MAX_LEVEL-1};
    const before={...levels};
    const options={...ALBUM_DEFAULT,filter:'max' as const};
    expect(albumCards('taker',levels,'ja',options).map(c=>c.id)).toEqual(['astra']);
    expect(albumCards('keeper',levels,'ja',options).map(c=>c.id)).toEqual(['mizuno']);
    expect(albumCards('taker',levels,'ja',{...options,query:'sato'})).toEqual([]);
    expect(albumCards('taker',levels,'ja',{...options,query:'astra'}).map(c=>c.id)).toEqual(['astra']);
    expect(levels).toEqual(before);
    expect(albumCards('taker',STARTER_CARDS,'ja',options)).toEqual([]);
  });
});
