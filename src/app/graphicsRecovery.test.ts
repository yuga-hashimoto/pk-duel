import {afterEach,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {useGame} from './store';

afterEach(()=>useGame.getState().set({screen:'title',paused:false,pauseReason:null,graphicsLost:false}));
function setup(kind:'practice'|'duel',paused=false){
  const pause=vi.fn((reason?:'graphics')=>useGame.getState().set({paused:true,pauseReason:reason??null}));
  useGame.getState().set({screen:'play',paused,graphicsLost:false});
  const fake={flow:{kind},stage:'live',pause,hub:{suspended:paused},audio:{rest:vi.fn()},last:0,acc:0};
  return {c:Object.assign(Object.create(GameController.prototype) as object,fake) as unknown as GameController,pause,fake};
}
it('temporarily lost graphics pauses only the offline kick and never auto-resumes',()=>{
  const {c,pause}=setup('practice');
  c.graphicsChanged(true);expect(useGame.getState().graphicsLost).toBe(true);
  expect(pause).toHaveBeenCalledExactlyOnceWith('graphics');expect(useGame.getState().paused).toBe(true);
  c.resume();expect(useGame.getState().paused).toBe(true);
  c.graphicsChanged(false);expect(useGame.getState().graphicsLost).toBe(false);
  expect(useGame.getState().paused).toBe(true);expect(useGame.getState().pauseReason).toBe('graphics');
  c.resume();expect(useGame.getState().paused).toBe(false);expect(useGame.getState().pauseReason).toBeNull();
});
it('never stops the online clock or changes an existing pause reason',()=>{
  const duel=setup('duel');duel.c.graphicsChanged(true);expect(duel.pause).not.toHaveBeenCalled();expect(useGame.getState().paused).toBe(false);
  const offline=setup('practice',true);useGame.getState().set({pauseReason:'controller'});
  offline.c.graphicsChanged(true);expect(offline.pause).not.toHaveBeenCalled();
  expect(useGame.getState().pauseReason).toBe('controller');
});
