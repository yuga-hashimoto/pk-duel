import {afterEach,describe,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {emptyHud,useGame} from './store';

afterEach(()=>useGame.getState().set({hud:emptyHud,paused:false}));
function setup(kind='practice',stage='replay'){
  const advance=vi.fn(),fake={flow:{kind},stage,replayT:-.18,reviewPaused:true,advance};
  const c=Object.assign(Object.create(GameController.prototype) as object,fake) as unknown as GameController;
  useGame.getState().set({paused:false,hud:{...emptyHud,mode:'practice',replay:true,reviewHidden:false}});
  return {c,advance,state:c as unknown as typeof fake};
}
describe('clean practice replay',()=>{
  it('toggles only the visibility of the recorded replay controls',()=>{
    const {c,state,advance}=setup();c.practiceToggleControls();
    expect(useGame.getState().hud.reviewHidden).toBe(true);expect(state.replayT).toBe(-.18);expect(state.reviewPaused).toBe(true);expect(advance).not.toHaveBeenCalled();
    c.practiceToggleControls();expect(useGame.getState().hud.reviewHidden).toBe(false);
  });
  it('reveals hidden controls on a stage tap instead of skipping the recording',()=>{
    const {c,state,advance}=setup();useGame.getState().patchHud({reviewHidden:true});c.skip();
    expect(useGame.getState().hud.reviewHidden).toBe(false);expect(advance).not.toHaveBeenCalled();expect(state.replayT).toBe(-.18);
    c.skip();expect(advance).toHaveBeenCalledOnce();
  });
  it('does not hide normal match replays or a live practice kick',()=>{
    const {c}=setup('match');c.practiceToggleControls();expect(useGame.getState().hud.reviewHidden).toBe(false);
    const live=setup('practice','live');live.c.practiceToggleControls();expect(useGame.getState().hud.reviewHidden).toBe(false);
  });
});

describe('practice replay motion cue overlays',()=>{
  it('toggles markers independently of controls, without changing the recorded frame or play state',()=>{
    const {c,state,advance}=setup();
    c.practiceToggleMarks();expect(useGame.getState().hud.reviewMarks).toBe(false);
    expect(useGame.getState().hud.reviewHidden).toBe(false);expect(state.replayT).toBe(-.18);expect(state.reviewPaused).toBe(true);expect(advance).not.toHaveBeenCalled();
    c.practiceToggleControls();c.practiceToggleControls();expect(useGame.getState().hud.reviewMarks).toBe(false);
    c.practiceToggleMarks();expect(useGame.getState().hud.reviewMarks).toBe(true);
  });
  it('does not alter live practice or normal match replay cues',()=>{
    setup('match').c.practiceToggleMarks();expect(useGame.getState().hud.reviewMarks).toBeUndefined();
    setup('practice','live').c.practiceToggleMarks();expect(useGame.getState().hud.reviewMarks).toBeUndefined();
  });
});
