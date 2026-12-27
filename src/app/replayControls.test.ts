import {afterEach,describe,expect,it} from 'vitest';
import {GameController} from './controller';
import {emptyHud,useGame} from './store';

type State={flow:{kind:string};stage:string;buffer:{start:number;end:number};reviewPaused:boolean;replayT:number;replayEffectsDirty:boolean};
function controller(overrides:Partial<State>={}) {
  return Object.assign(Object.create(GameController.prototype) as object,{
    flow:{kind:'practice'},stage:'replay',buffer:{start:-1.234,end:.567},reviewPaused:false,replayT:-.25,replayEffectsDirty:false,...overrides,
  }) as unknown as GameController;
}
afterEach(()=>useGame.getState().set({hud:emptyHud}));
describe('practice replay controls',()=>{
  it('publishes the actual recorded boundaries and paused cursor immediately on seek',()=>{
    const c=controller();c.practiceSeek(-.5);
    expect(useGame.getState().hud.reviewTimeline).toEqual({start:-1.234,end:.567,current:-.5});
    expect(useGame.getState().hud.reviewPaused).toBe(true);
  });
  it('clamps seeking to the real available recording and ignores non-finite input',()=>{
    const c=controller();c.practiceSeek(-100);expect(useGame.getState().hud.reviewTimeline?.current).toBe(-1.234);
    c.practiceSeek(100);expect(useGame.getState().hud.reviewTimeline?.current).toBe(.567);
    c.practiceSeek(NaN);expect(useGame.getState().hud.reviewTimeline?.current).toBe(.567);
  });
  it('restarts playback from the beginning when play is pressed at the end',()=>{
    const c=controller({reviewPaused:true,replayT:.567});c.practiceToggle();
    expect(useGame.getState().hud.reviewPaused).toBe(false);
    expect(useGame.getState().hud.reviewTimeline?.current).toBe(-1.234);
  });
  it('resumes from the same cursor when paused in the middle',()=>{
    const c=controller({reviewPaused:true,replayT:-.31});c.practiceToggle();
    expect(useGame.getState().hud.reviewTimeline?.current).toBe(-.31);
    expect(useGame.getState().hud.reviewPaused).toBe(false);
  });
  it('marks visual effects for reconstruction only after an actual cursor jump',()=>{
    const c=controller(),state=c as unknown as State;
    c.practiceSeek(-.25);expect(state.replayEffectsDirty).toBe(false);
    c.practiceSeek(.1);expect(state.replayEffectsDirty).toBe(true);
    state.replayEffectsDirty=false;c.practiceSeek(.1);expect(state.replayEffectsDirty).toBe(false);
    c.practiceSeek(NaN);expect(state.replayEffectsDirty).toBe(false);
    const end=controller({reviewPaused:true,replayT:.567}),endState=end as unknown as State;
    end.practiceToggle();expect(endState.replayEffectsDirty).toBe(true);
  });
  it('never seeks in online or ordinary match replays',()=>{
    const c=controller({flow:{kind:'duel'}});c.practiceSeek(0);expect(useGame.getState().hud.reviewTimeline).toBeUndefined();
  });
});
