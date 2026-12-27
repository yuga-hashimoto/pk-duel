import { describe, expect, it } from 'vitest';
import { CARDS, STARTER_CARDS, strengthOf, type Owned } from '../core/cards';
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
