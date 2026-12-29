import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CARDS, GOALIES, TAKERS, STARTERS, STARTER_CARDS, validSquad, strengthOf, figuresOf, takerSkill, takerProfile } from '.';
import { cpuPool } from '../cpu';
import { buildBody } from '../../render/body';
import { faceOf } from '../../render/face';
import { WOMEN_TAKERS, WOMEN_KEEPERS } from './women';

describe('women athletes', () => {
  const women = [...WOMEN_TAKERS, ...WOMEN_KEEPERS];
  it('appends a woman at every rarity for both positions without rewriting existing cards', () => {
    expect(WOMEN_TAKERS.map(c=>c.rarity)).toEqual([1,2,3,4,5]);
    expect(WOMEN_KEEPERS.map(c=>c.rarity)).toEqual([1,2,3,4,5]);
    expect(TAKERS.slice(-6,-1)).toEqual(WOMEN_TAKERS);
    expect(GOALIES.slice(-5)).toEqual(WOMEN_KEEPERS);
    expect(CARDS.slice(-11,-1)).toEqual(women);
    expect(validSquad(STARTERS,STARTER_CARDS)).toBe(true);
    for(const c of women){
      const existing=CARDS.filter(x=>x.kind===c.kind&&x.rarity===c.rarity&&x.profile.look.silhouette!=='woman').map(x=>strengthOf(x,1));
      expect(strengthOf(c,1),c.id).toBeGreaterThanOrEqual(Math.min(...existing));
      expect(strengthOf(c,1),c.id).toBeLessThanOrEqual(Math.max(...existing));
      expect(figuresOf(c,1)).toEqual(c.figures);
      expect(cpuPool(c.kind,c.rarity<=2?'beginner':c.rarity<=3?'amateur':c.rarity===4?'pro':'legend',STARTERS)).toContain(c.id);
    }
  });
  it('provides the actual heel and cross-leg forms on the new cards only',()=>{
    const mina=WOMEN_TAKERS.find(c=>c.id==='mina_kisaragi')!,sofia=WOMEN_TAKERS.find(c=>c.id==='sofia_vale')!;
    expect(takerProfile(mina.id).form).toBe('backheel');expect(takerSkill(mina,1).form).toBe('backheel');
    expect(mina.rarity).toBe(1);expect(mina.signature).toBe('low');expect(mina.figures).toEqual([65,72,57,58,71,65]);
    expect(takerProfile(sofia.id).form).toBe('rabona');expect(takerSkill(sofia,1).form).toBe('rabona');
    expect(sofia.rarity).toBe(5);expect(sofia.signature).toBe('outside');expect(sofia.profile.foot).toBe('left');
    expect(sofia.figures).toEqual([90,94,97,95,98,93]);
    expect(TAKERS.filter(c=>c.profile.form==='rabona'||c.profile.form==='backheel').map(c=>c.id)).toEqual([mina.id,sofia.id]);
  });
  it('ships a real WebP portrait for each athlete', () => {
    for(const c of women){
      const file=readFileSync(new URL(`../../../public/cards/${c.id}.webp`,import.meta.url));
      expect(file.subarray(0,4).toString(),c.id).toBe('RIFF');
      expect(file.subarray(8,12).toString(),c.id).toBe('WEBP');
      expect(file.length,c.id).toBeGreaterThan(4000);
    }
  });
  it('uses distinguishable athletic silhouettes and valid skinned geometry in every detail tier', () => {
    expect(new Set(women.map(c=>JSON.stringify(faceOf(c.profile.look)))).size).toBe(women.length);
    const l=women[0]!.profile.look, shape=buildBody({look:l,keeper:false,detail:'low'}), previous=buildBody({look:{...l,silhouette:undefined},keeper:false,detail:'low'});
    expect(Array.from(shape.attributes.position!.array)).not.toEqual(Array.from(previous.attributes.position!.array));
    shape.dispose();previous.dispose();
    for(const c of women) for(const detail of ['low','high','far'] as const){
      const g=buildBody({look:c.profile.look,keeper:c.kind==='keeper',detail});
      expect(g.attributes.position!.count).toBeGreaterThan(100);
      expect(Array.from(g.attributes.position!.array).every(Number.isFinite)).toBe(true);
      const weights=g.attributes.skinWeight!;
      for(let i=0;i<weights.count;i++)expect(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)).toBeCloseTo(1,5);
      g.dispose();
    }
  });
});
