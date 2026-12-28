import {afterEach,describe,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame,emptyHud} from './store';
import {DEFAULTS} from '../storage/db';
import {practiceTechnique} from './practiceScenario';
import type {Scenario} from './scenarios';

const free:Scenario={human:'shooter',view:'shooter',shooter:'aoi',keeper:'mizuno',difficulty:'pro',patch:{},scale:1,marks:null,gaze:false,choose:true};
const trial:Scenario={...free,trialCard:{id:'aoi',level:1},limit:5};
afterEach(()=>useGame.getState().set({hud:emptyHud,settings:DEFAULTS}));

describe('practice technique selection',()=>{
  it('starts a shooter card trial on its actual signature and lets a deliberate choice override it for the current set',()=>{
    expect(practiceTechnique(trial,'inside','outside')).toBe('outside');
    expect(practiceTechnique(trial,'inside','outside','curl')).toBe('curl');
    expect(practiceTechnique(trial,'inside',null)).toBe('inside');
  });
  it('keeps the normal preferred technique for new free practice and does not override nonchoosing or keeper drills',()=>{
    expect(practiceTechnique(free,'inside','curl')).toBe('inside');
    expect(practiceTechnique(free,'inside','curl','knuckle')).toBe('knuckle');
    expect(practiceTechnique({...free,choose:false},'inside','curl','knuckle')).toBe('inside');
    expect(practiceTechnique({...trial,human:'keeper',view:'keeper'},'inside','curl','knuckle')).toBe('inside');
  });
  it('stores a deliberate choice only in the current free practice flow, never in global settings',()=>{
    const flow={kind:'practice',s:trial,chosenTechnique:undefined as string|undefined};
    const c=Object.create(GameController.prototype) as GameController,saveSettings=vi.fn(),hub={kind:'inside'},audio={play:vi.fn()};
    Object.assign(c,{flow,scenario:trial,hub,audio,saveSettings});
    useGame.getState().set({settings:{...DEFAULTS,technique:'inside'},hud:{...emptyHud,choosing:true}});
    c.choose('curl');
    expect(flow.chosenTechnique).toBe('curl');expect(hub.kind).toBe('curl');
    expect(useGame.getState().hud.technique).toBe('curl');expect(useGame.getState().settings.technique).toBe('inside');
    expect(saveSettings).not.toHaveBeenCalled();
    useGame.getState().patchHud({choosing:false});c.choose('knuckle');
    expect(flow.chosenTechnique).toBe('curl');
    Object.assign(c,{flow:{kind:'match'},scenario:null});useGame.getState().patchHud({choosing:true});c.choose('instep');
    expect(saveSettings).toHaveBeenCalledExactlyOnceWith({technique:'instep'});
  });
});
