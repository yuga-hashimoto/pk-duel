import {expect,it} from 'vitest';
import {keeperZoneScenario,shooterForKeeperZone} from './practiceScenario';
import {STARTERS,takerProfile,membersOf,cardOf} from '../core/cards';
import {ShooterAI} from '../core/ai/shooterAI';
import {DIFFICULTIES} from '../core/difficulty';
import {Rng} from '../core/rng';
import {habits,zoneIndex} from '../core/stats';
import {TARGET_ZONES} from '../core/targetDrill';
import type {KeeperCues} from '../core/types';

it('starts an isolated keeper reach/timing drill at the requested world area with a real eligible CPU',()=>{
  for(const zone of TARGET_ZONES){
    const s=keeperZoneScenario('legend',zone,STARTERS)!;
    expect(s).toMatchObject({human:'keeper',view:'keeper',keeperZone:zone,difficulty:'legend',scale:.75,technique:'inside',returnToStats:true,patch:{feintRate:0,bait:0,punish:0}});
    expect(cardOf(s.shooter)?.kind).toBe('taker');expect(membersOf(STARTERS)).not.toContain(s.shooter);expect(s.manualRecord).toBeUndefined();
  }
});
it('pins the intended world zone for either-foot CPU without modifying the original profile or suppressing physical execution error',()=>{
  const normal=takerProfile('aoi'),original=[...normal.zones],cue:KeeperCues={weightShift:1,hipDrop:0,pushLegLoad:.8,shoulderLean:0,gazeYaw:0,armSpread:0,stepPhase:0,footTurn:1};
  const cfg={...DIFFICULTIES.legend,bait:0,punish:0,feintRate:0};
  let hasScatter=false;
  for(const foot of ['left','right'] as const)for(const zone of TARGET_ZONES)for(let seed=1;seed<=5;seed++){
    const profile=shooterForKeeperZone({...normal,foot},zone);
    const ai=new ShooterAI(profile,cfg,habits([]),new Rng(seed),'inside');
    for(let t=-1.5;t<=0;t+=.02)ai.act(t,cue);
    expect(zoneIndex(ai.log!.target)).toBe(zone);
    const launched=ai.command(0);
    if(zoneIndex(launched.target)!==zone)hasScatter=true;
  }
  expect(normal.zones).toEqual(original);
  expect(hasScatter).toBe(true);
});
