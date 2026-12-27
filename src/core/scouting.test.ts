import { describe, expect, it } from 'vitest';
import { GOALIES, TAKERS } from './cards';
import { RUN_UP_ORDER, TECHNIQUE_ORDER } from './kick';
import { tendencies } from './scouting';
import type { Strategy } from './roster';
const STRATEGIES = ['early','read','late','hold'] as const satisfies readonly Strategy[];

describe('CPU scouting weights', () => {
  it('normalizes nonzero profile weights and ranks them in descending order', () => {
    expect(tendencies(['a','b','c','d'] as const,{a:2,b:6,c:2,d:0})).toEqual([{key:'b',fraction:0.6},{key:'a',fraction:0.2},{key:'c',fraction:0.2}]);
  });
  it('has no fake values for unavailable or zero weights', () => {
    expect(tendencies(['a','b'] as const,{a:0})).toEqual([]);
  });
  it('matches every actual shooter and keeper profile, including character cards', () => {
    for(const c of TAKERS) {
      const {kicks,runUps}=c.profile;
      for(const result of [tendencies(TECHNIQUE_ORDER,kicks),tendencies(RUN_UP_ORDER,runUps)]) {
        expect(result.length,c.id).toBeGreaterThan(0);
        expect(result.reduce((n,x)=>n+x.fraction,0),c.id).toBeCloseTo(1);
      }
      expect(tendencies(TECHNIQUE_ORDER,kicks)[0]!.fraction).toBeCloseTo(Math.max(...Object.values(kicks))/Object.values(kicks).reduce((n,x)=>n+x,0));
    }
    for(const c of GOALIES) expect(tendencies(STRATEGIES,c.profile.strategy).reduce((n,x)=>n+x.fraction,0),c.id).toBeCloseTo(1);
  });
});
