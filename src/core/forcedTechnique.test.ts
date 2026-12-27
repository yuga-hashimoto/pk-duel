import {expect,it} from 'vitest';
import {ShooterAI} from './ai/shooterAI';
import {takerProfile} from './cards';
import {DIFFICULTIES} from './difficulty';
import {TECHNIQUE_ORDER} from './kick';
import {Rng} from './rng';
import {habits} from './stats';
import type {KeeperCues} from './types';

it('keeps every explicitly selected CPU shot type when reacting to actual early dives or fakes',()=>{
  const profile=takerProfile('aoi');
  for(const kind of TECHNIQUE_ORDER){
    for(const fake of [false,true]){
      let reactions=0;
      for(let seed=1;seed<=8;seed++){
        const cfg={...DIFFICULTIES.legend,punish:fake?0:5,bait:fake?5:0};
        const ai=new ShooterAI(profile,cfg,habits([]),new Rng(seed),kind);
        const side=ai.aim.x>=0?1:-1;
        const cue:KeeperCues={weightShift:side,hipDrop:.2,pushLegLoad:fake?0:.8,shoulderLean:side*.4,gazeYaw:0,armSpread:0,stepPhase:0,footTurn:fake?0:.4};
        for(let n=0;n<100;n++)ai.act(-1.5+n*.02,cue);
        expect(ai.log).not.toBeNull();
        if(ai.log!.strategy===(fake?'baited':'punish'))reactions++;
        expect(ai.technique,`${kind}, fake=${fake}`).toBe(kind);
        expect(ai.command(0).command.technique).toBe(kind);
        expect(ai.log!.newestObservation).toBeLessThanOrEqual(ai.log!.lockedAt-ai.log!.reactionDelay+1e-6);
      }
      expect(reactions).toBeGreaterThan(0);
    }
  }
});

it('ordinary unrestricted CPU can still switch its shot type to punish an early dive',()=>{
  const profile={...takerProfile('aoi'),kicks:{curl:1}};
  const ai=new ShooterAI(profile,{...DIFFICULTIES.legend,punish:5,bait:0},habits([]),new Rng(17));
  const dir=ai.aim.x>=0?1:-1;
  const cue:KeeperCues={weightShift:dir,hipDrop:.2,pushLegLoad:.8,shoulderLean:dir*.4,gazeYaw:0,armSpread:0,stepPhase:0,footTurn:.4};
  for(let n=0;n<100;n++)ai.act(-1.5+n*.02,cue);
  expect(ai.log?.strategy).toBe('punish');
  expect(ai.command(0).command.technique).toBe('inside');
});
