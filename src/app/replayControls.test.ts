import {afterEach,describe,expect,it} from 'vitest';
import {GameController} from './controller';
import {emptyHud,useGame} from './store';

type State={flow:{kind:string};stage:string;buffer:{start:number;end:number};reviewPaused:boolean;reviewLoop:boolean;replayT:number;replayEffectsDirty:boolean};
function controller(overrides:Partial<State>={}) {
  return Object.assign(Object.create(GameController.prototype) as object,{
    flow:{kind:'practice'},stage:'replay',buffer:{start:-1.234,end:.567},reviewPaused:false,reviewLoop:false,replayT:-.25,replayEffectsDirty:false,...overrides,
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
  it('loops the actual pre-contact interval and leaves inspection of ball flight available',()=>{
    const c=controller({reviewPaused:true,replayT:.3}),state=c as unknown as State;
    c.practiceToggleLoop();
    expect(useGame.getState().hud.reviewLoop).toBe(true);
    expect(state.replayT).toBe(-1.234);expect(state.reviewPaused).toBe(false);expect(state.replayEffectsDirty).toBe(true);
    c.practiceSeek(-.2);expect(state.reviewLoop).toBe(true);expect(state.reviewPaused).toBe(true);
    c.practiceSeek(.2);expect(state.reviewLoop).toBe(false);expect(useGame.getState().hud.reviewLoop).toBe(false);
    expect(state.replayT).toBe(.2);expect(state.reviewPaused).toBe(true);
    c.practiceToggleLoop();c.practiceToggleLoop();
    expect(state.replayT).toBe(-1.234);expect(state.reviewPaused).toBe(false);expect(state.reviewLoop).toBe(false);
  });
  it('rejects lead-up loops without a recorded ball-contact boundary or outside practice',()=>{
    for(const c of [controller({buffer:{start:.01,end:.567}}),controller({buffer:{start:-1,end:-.1}}),controller({flow:{kind:'duel'}})]){
      c.practiceToggleLoop();expect((c as unknown as State).reviewLoop).toBe(false);
    }
  });
  it('never seeks in online or ordinary match replays',()=>{
    const c=controller({flow:{kind:'duel'}});c.practiceSeek(0);expect(useGame.getState().hud.reviewTimeline).toBeUndefined();
  });
});
