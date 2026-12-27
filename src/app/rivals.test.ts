import {describe,expect,it} from 'vitest';
import {TAKERS,GOALIES,STARTERS,membersOf} from '../core/cards';
import {cardText,translate} from '../i18n';
import {opponentPage,OPPONENT_PAGE_SIZE} from './rivals';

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
