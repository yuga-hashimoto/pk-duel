import {expect,it,vi} from 'vitest';
import {cardOf,goalieSkill,MAX_LEVEL,membersOf,STARTERS,takerSkill} from '../core/cards';
import {cardTrialScenario,trialSkill} from './cardTrial';
import {GameController} from './controller';
import {useClub} from './club';
import {useGame} from './store';
import {keyForPractice} from './practiceRecord';
import {DEFAULTS} from '../storage/db';
import {createPracticeSummary} from './practiceSummary';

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
it('uses actual MAX skill only in an explicit owned-card preview, never changing ownership or records',()=>{
  for(const id of ['aoi','silva'] as const){
    const c=cardOf(id)!,ordinary=cardTrialScenario(id,profile,'pro')!;
    const max=cardTrialScenario(id,profile,'pro',undefined,undefined,true)!;
    expect(max.trialCard).toEqual({id,level:MAX_LEVEL,maxPreview:true});
    expect(max.limit).toBe(5);
    expect(max.shooter).toBe(ordinary.shooter);expect(max.keeper).toBe(ordinary.keeper);
    expect(trialSkill(max)).toEqual(c.kind==='taker'?{shooter:takerSkill(c,MAX_LEVEL)}:{keeper:goalieSkill(c,MAX_LEVEL)});
    expect(trialSkill(max)).not.toEqual(trialSkill(ordinary));
    expect(keyForPractice(max,max.shooter,max.keeper,'right','auto')).toBeNull();
    expect(profile.owned[id]).toBe(ordinary.trialCard!.level);
  }
  expect(cardTrialScenario('nyberg',profile,'pro',undefined,undefined,true)).toBeNull();
  expect(cardTrialScenario('aoi',{...profile,owned:{...profile.owned,aoi:MAX_LEVEL}},'pro',undefined,undefined,true)).toBeNull();
  expect(cardTrialScenario('aoi',profile,'pro',undefined,'shop',true)).toBeNull();
});
it('matches all five fresh starting seeds across owned and MAX trial levels for the same card, opponent and difficulty',()=>{
  for(const id of ['aoi','silva'] as const){
    for(const difficulty of ['beginner','amateur','pro','world','legend'] as const){
      const normal=cardTrialScenario(id,profile,difficulty)!;
      const max=cardTrialScenario(id,profile,difficulty,undefined,undefined,true)!;
      expect(normal.seeds).toHaveLength(5);
      expect(new Set(normal.seeds).size).toBe(5);
      expect(normal.seeds!.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff)).toBe(true);
      expect(max.seeds).toEqual(normal.seeds);
      expect(cardTrialScenario(id,{...profile,owned:{...profile.owned,[id]:MAX_LEVEL}},difficulty)!.seeds).toEqual(normal.seeds);
      expect(cardTrialScenario(id,profile,difficulty)!.seeds).toEqual(normal.seeds);
      const rival=id==='aoi'?normal.keeper:normal.shooter;
      const changedSquad=id==='aoi'?{...profile.squad,keeper:rival}:{...profile.squad,takers:[rival,...profile.squad.takers.slice(1)]};
      const changed=cardTrialScenario(id,{...profile,squad:changedSquad},difficulty)!;
      expect(changed.seeds).not.toEqual(normal.seeds);
    }
    expect(cardTrialScenario(id,profile,'beginner')!.seeds).not.toEqual(cardTrialScenario(id,profile,'legend')!.seeds);
  }
});
it('opens a MAX preview from the team without mutating the visible account, preferences or ownership',()=>{
  useClub.getState().set({profile:{...useClub.getState().profile,...profile}});
  useGame.getState().set({screen:'team',settings:{...DEFAULTS,difficulty:'pro'}});
  const c=Object.create(GameController.prototype) as GameController,startPractice=vi.fn();
  Object.assign(c,{startPractice});
  const p=useClub.getState().profile,settings=useGame.getState().settings;
  c.startCardTrial('aoi',2,undefined,undefined,true);
  expect(startPractice).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({trialCard:{id:'aoi',level:MAX_LEVEL,maxPreview:true,slot:2},limit:5}));
  expect(useClub.getState().profile).toBe(p);expect(useGame.getState().settings).toBe(settings);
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
  c.startCardTrial('aoi',2);expect(startPractice).toHaveBeenLastCalledWith(cardTrialScenario('aoi',profile,'pro',2));
  expect(useClub.getState().profile).toBe(before);expect(useGame.getState().settings).toBe(settings);
});

it('keeps the chosen slot with the trial, accepting only a compatible lineup position',()=>{
  expect(cardTrialScenario('aoi',profile,'pro',2)?.trialCard).toEqual({id:'aoi',level:3,slot:2});
  expect(cardTrialScenario('silva',profile,'pro',-1)?.trialCard).toEqual({id:'silva',level:2,slot:-1});
  for(const slot of [-1,5,1.5,NaN])expect(cardTrialScenario('aoi',profile,'pro',slot)?.trialCard).toEqual({id:'aoi',level:3});
  expect(cardTrialScenario('silva',profile,'pro',0)?.trialCard).toEqual({id:'silva',level:2});
});
it('returns to the tested card from a live trial, without selecting or changing the lineup',()=>{
  const s=cardTrialScenario('aoi',profile,'pro',2)!;
  const c=Object.create(GameController.prototype) as GameController,quit=vi.fn();Object.assign(c,{flow:{kind:'practice',s},quit});
  const before=useClub.getState().profile;useGame.getState().set({screen:'play',teamReturn:null});
  c.returnToTeam();expect(quit).toHaveBeenCalledOnce();
  expect(useGame.getState()).toMatchObject({screen:'team',teamReturn:{id:'aoi',slot:2}});
  expect(useClub.getState().profile).toBe(before);
  useGame.getState().set({screen:'title',teamReturn:null});
});
it('returns to the tested card from a summary, but not from a nested attempt review',()=>{
  const s=cardTrialScenario('silva',profile,'pro',-1)!,summary=createPracticeSummary(s,{attempts:5,successes:2,best:2,streak:0},null,[])!;
  const c=Object.create(GameController.prototype) as GameController,quit=vi.fn();Object.assign(c,{flow:null,quit});
  useGame.getState().set({screen:'practiceSummary',practiceSummary:{...summary,scenario:{...s,returnToPracticeSummary:true}},teamReturn:null});
  expect(c.canReturnToTeam).toBe(false);c.returnToTeam();expect(useGame.getState().screen).toBe('practiceSummary');
  useGame.getState().set({practiceSummary:summary});expect(c.canReturnToTeam).toBe(true);c.returnToTeam();
  expect(useGame.getState()).toMatchObject({screen:'team',practiceSummary:null,teamReturn:{id:'silva',slot:-1}});
  expect(quit).not.toHaveBeenCalled();useGame.getState().set({screen:'title',teamReturn:null});
});

it('previews shop cards without charging and returns to the originating shop detail',()=>{
  useClub.getState().set({profile:{...useClub.getState().profile,...profile}});
  useGame.getState().set({screen:'shop',settings:{...DEFAULTS,difficulty:'pro'},teamReturn:null,shopReturn:null});
  const c=Object.create(GameController.prototype) as GameController,startPractice=vi.fn(),quit=vi.fn();
  Object.assign(c,{startPractice,quit});
  const before=useClub.getState().profile,settings=useGame.getState().settings;
  c.startCardTrial('sofia_vale',undefined,'shop');
  const s=startPractice.mock.calls[0]![0];
  expect(s.trialCard).toEqual({id:'sofia_vale',level:1,preview:true,origin:'shop'});
  const card=cardOf('sofia_vale')!;if(card.kind!=='taker')throw Error('Expected taker');
  expect(trialSkill(s)).toEqual({shooter:takerSkill(card,1)});
  Object.assign(c,{flow:{kind:'practice',s}});
  useGame.getState().set({screen:'play'});
  expect(c.canReturnToTeam).toBe(false);expect(c.canReturnToShop).toBe(true);
  c.returnToShop();expect(quit).toHaveBeenCalledOnce();
  expect(useGame.getState()).toMatchObject({screen:'shop',shopReturn:'sofia_vale',teamReturn:null});
  const summary=createPracticeSummary(s,{attempts:5,successes:2,best:2,streak:0},null,[])!;
  useGame.getState().set({screen:'practiceSummary',practiceSummary:{...summary,scenario:{...s,returnToPracticeSummary:true}},shopReturn:null});
  expect(c.canReturnToShop).toBe(false);c.returnToShop();expect(useGame.getState().screen).toBe('practiceSummary');
  useGame.getState().set({practiceSummary:summary});expect(c.canReturnToShop).toBe(true);
  c.returnToShop();expect(useGame.getState()).toMatchObject({screen:'shop',shopReturn:'sofia_vale',practiceSummary:null});
  expect(quit).toHaveBeenCalledOnce();
  expect(useClub.getState().profile).toBe(before);expect(useGame.getState().settings).toBe(settings);
  useGame.getState().set({screen:'title',shopReturn:null});
});

it('carries a local album return point through both live and summary trials, not shop previews',()=>{
  useClub.getState().set({profile:{...useClub.getState().profile,...profile}});
  const c=Object.create(GameController.prototype) as GameController,startPractice=vi.fn(),quit=vi.fn();
  Object.assign(c,{startPractice,quit});
  const album={options:{filter:'owned',order:'strength',query:'Aoi',rarity:2,signature:'any',form:'any'},limit:72,expanded:true,scrollTop:485} as const;
  useGame.getState().set({screen:'team',settings:{...DEFAULTS,difficulty:'pro'},teamReturn:null,shopReturn:null});
  c.startCardTrial('aoi',2,undefined,album);
  const s=startPractice.mock.lastCall?.[0];
  expect(s.trialCard.album).toEqual(album);expect(s.trialCard.album).not.toBe(album);expect(s.trialCard.album.options).not.toBe(album.options);
  Object.assign(c,{flow:{kind:'practice',s}});
  useGame.getState().set({screen:'play'});
  c.returnToTeam();expect(useGame.getState().teamReturn).toEqual({id:'aoi',slot:2,album});
  const summary=createPracticeSummary(s,{attempts:5,successes:2,best:2,streak:0},null,[])!;
  useGame.getState().set({screen:'practiceSummary',practiceSummary:summary});
  c.returnToTeam();expect(useGame.getState().teamReturn).toEqual({id:'aoi',slot:2,album});
  c.startCardTrial('aoi',undefined,'shop',album);
  expect(startPractice.mock.lastCall?.[0].trialCard.album).toBeUndefined();
  useGame.getState().set({screen:'title',teamReturn:null,practiceSummary:null});
});

it('switches a completed owned-card trial to the other level under the same setup without leaving the result',()=>{
  useClub.getState().set({profile:{...useClub.getState().profile,...profile}});
  const c=Object.create(GameController.prototype) as GameController,startPractice=vi.fn();
  Object.assign(c,{startPractice});
  const album={options:{filter:'owned',order:'strength',query:'Aoi',rarity:2,signature:'any',form:'any'},limit:72,expanded:true,scrollTop:485} as const;
  const normal=cardTrialScenario('aoi',profile,'pro',2)!;
  normal.trialCard={...normal.trialCard!,album};
  normal.scale=.75;
  const progress={attempts:5,successes:2,best:2,streak:0};
  const summary=createPracticeSummary(normal,progress,null)!;
  useGame.getState().set({screen:'practiceSummary',practiceSummary:summary,settings:{...DEFAULTS,difficulty:'legend'}});
  const before=useClub.getState().profile,settings=useGame.getState().settings;
  c.switchCardTrialLevel();
  const max=startPractice.mock.lastCall?.[0];
  expect(max).toMatchObject({trialCard:{id:'aoi',level:MAX_LEVEL,maxPreview:true,slot:2,album},seeds:normal.seeds,shooter:normal.shooter,keeper:normal.keeper,difficulty:'pro',scale:.75,limit:5});
  expect(max.trialCard.album).not.toBe(album);
  expect(keyForPractice(max,max.shooter,max.keeper,'right','auto')).toBeNull();
  useGame.getState().set({practiceSummary:createPracticeSummary(max,progress,null)});
  c.switchCardTrialLevel();
  expect(startPractice.mock.lastCall?.[0]).toEqual(normal);
  expect(useClub.getState().profile).toBe(before);expect(useGame.getState().settings).toBe(settings);
});

it('never switches a non-complete, nested, unowned, shop, actual MAX, or stale rival card trial',()=>{
  useClub.getState().set({profile:{...useClub.getState().profile,...profile}});
  const c=Object.create(GameController.prototype) as GameController,startPractice=vi.fn();
  Object.assign(c,{startPractice});
  const normal=cardTrialScenario('aoi',profile,'pro')!,progress={attempts:5,successes:2,best:2,streak:0};
  const max=cardTrialScenario('aoi',profile,'pro',undefined,undefined,true)!;
  const shop=cardTrialScenario('aoi',profile,'pro',undefined,'shop')!;
  for(const s of [{...normal,returnToPracticeSummary:true as const},shop,cardTrialScenario('nyberg',profile,'pro')!,{...normal,seeds:normal.seeds!.map(n=>n+1)},{...normal,trialCard:{id:'aoi',level:MAX_LEVEL}}]){
    useGame.getState().set({screen:'practiceSummary',practiceSummary:createPracticeSummary(s,progress,null)});
    c.switchCardTrialLevel();
  }
  useGame.getState().set({screen:'practiceSummary',practiceSummary:createPracticeSummary(normal,{...progress,attempts:4},null)});
  c.switchCardTrialLevel();
  const base=useClub.getState().profile;
  useGame.getState().set({practiceSummary:createPracticeSummary(max,progress,null)});
  useClub.getState().set({profile:{...base,owned:{...base.owned,aoi:MAX_LEVEL}}});c.switchCardTrialLevel();
  useClub.getState().set({profile:{...base,squad:{...base.squad,keeper:normal.keeper}}});c.switchCardTrialLevel();
  useClub.getState().set({profile:base});
  useGame.getState().set({screen:'title'});c.switchCardTrialLevel();
  expect(startPractice).not.toHaveBeenCalled();
});
