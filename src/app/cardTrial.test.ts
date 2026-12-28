import {expect,it,vi} from 'vitest';
import {cardOf,goalieSkill,membersOf,STARTERS,takerSkill} from '../core/cards';
import {cardTrialScenario,trialSkill} from './cardTrial';
import {GameController} from './controller';
import {useClub} from './club';
import {useGame} from './store';
import {keyForPractice} from './practiceRecord';
import {DEFAULTS} from '../storage/db';

const profile={squad:STARTERS,owned:{...Object.fromEntries(membersOf(STARTERS).map(id=>[id,1])),aoi:3,silva:2}};
it('allows an owned off-squad card with its current level and an eligible fixed CPU rival',()=>{
  for(const [id,role,level] of [['aoi','shooter',3],['silva','keeper',2]] as const){
    const s=cardTrialScenario(id,profile,'pro')!;
    expect(s).toMatchObject({trialCard:{id,level},human:role,view:role,scale:1,difficulty:'pro',limit:5});
    expect(s.manualRecord).toBeUndefined();
    expect(role==='shooter'?s.shooter:s.keeper).toBe(id);
    expect(membersOf(STARTERS)).not.toContain(role==='shooter'?s.keeper:s.shooter);
    const c=cardOf(id)!;
    expect(trialSkill(s)).toEqual(c.kind==='taker'?{shooter:takerSkill(c,level)}:{keeper:goalieSkill(c,level)});
  }
  for(const id of ['mina_kisaragi','nyberg','sofia_vale', 'silva']) {
    const c=cardOf(id)!;
    const without={...profile,owned:Object.fromEntries(Object.entries(profile.owned).filter(([key])=>key!==id))};
    const s=cardTrialScenario(id,without,'pro')!;
    expect(s).toMatchObject({trialCard:{id,level:1,preview:true},limit:5});
    expect(s.manualRecord).toBeUndefined();
    expect(keyForPractice(s,s.shooter,s.keeper,'right','auto')).toBeNull();
    expect(trialSkill(s)).toEqual(c.kind==='taker'?{shooter:takerSkill(c,1)}:{keeper:goalieSkill(c,1)});
  }
  expect(cardTrialScenario('not-a-card',profile,'pro')).toBeNull();
  expect(cardTrialScenario('aoi',{...profile,owned:{aoi:99}},'pro')).toBeNull();
});
it('launches the trial without changing squad, settings, or ownership',()=>{
  useClub.getState().set({profile:{...useClub.getState().profile,...profile}});
  useGame.getState().set({settings:{...DEFAULTS,difficulty:'pro'}});
  const c=Object.create(GameController.prototype) as GameController,startPractice=vi.fn();
  Object.assign(c,{startPractice});
  const before=useClub.getState().profile,settings=useGame.getState().settings;
  c.startCardTrial('not-a-card');expect(startPractice).not.toHaveBeenCalled();
  c.startCardTrial('nyberg');expect(startPractice).toHaveBeenCalledWith(cardTrialScenario('nyberg',profile,'pro'));
  c.startCardTrial('aoi');expect(startPractice).toHaveBeenCalledWith(cardTrialScenario('aoi',profile,'pro'));
  expect(useClub.getState().profile).toBe(before);expect(useGame.getState().settings).toBe(settings);
});
