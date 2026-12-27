import {afterEach,expect,it} from 'vitest';
import {GameController} from './controller';
import {emptyHud,useGame} from './store';

afterEach(()=>useGame.getState().set({hud:emptyHud}));
it('publishes the selected practice replay angle without changing the recorded cursor or playback pause',()=>{
  const shape={flow:{kind:'practice'},stage:'replay',reviewAngle:'strike',replayT:-.25,reviewPaused:true};
  const c=Object.assign(Object.create(GameController.prototype) as object,shape) as unknown as GameController;
  c.practiceAngle();expect(useGame.getState().hud.reviewAngle).toBe('front');
  c.practiceAngle();c.practiceAngle();expect(useGame.getState().hud.reviewAngle).toBe('wide');
  const state=c as unknown as typeof shape;expect(state.replayT).toBe(-.25);expect(state.reviewPaused).toBe(true);
  c.practiceAngle();expect(useGame.getState().hud.reviewAngle).toBe('strike');
});
