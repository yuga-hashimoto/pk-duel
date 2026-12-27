import {afterEach,expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {advancePracticeReplay,nextPracticeReplayRate} from './replay';
import {emptyHud,useGame} from './store';

afterEach(()=>useGame.getState().set({hud:emptyHud}));
it('advances recorded simulation time at the selected rate, clamps at the recording end and stops when paused',()=>{
  expect(advancePracticeReplay(-.5,.2,.25,false,1)).toBeCloseTo(-.45);
  expect(advancePracticeReplay(-.5,.2,.5,false,1)).toBeCloseTo(-.4);
  expect(advancePracticeReplay(-.5,.2,1,false,1)).toBeCloseTo(-.3);
  expect(advancePracticeReplay(.95,.2,1,false,1)).toBe(1);
  expect(advancePracticeReplay(-.5,.2,1,true,1)).toBe(-.5);
});
it('cycles clearly labeled playback speeds, without seeking or unpausing the current recording',()=>{
  expect(nextPracticeReplayRate(.25)).toBe(.5);expect(nextPracticeReplayRate(.5)).toBe(1);expect(nextPracticeReplayRate(1)).toBe(.25);
  const audio={setSlow:vi.fn()},state={flow:{kind:'practice'},stage:'replay',reviewRate:.5,replayT:-.1,reviewPaused:true,audio};
  const c=Object.assign(Object.create(GameController.prototype) as object,state) as unknown as GameController;
  c.practiceCycleRate();expect(useGame.getState().hud.reviewRate).toBe(1);expect(audio.setSlow).toHaveBeenCalledWith(false,2600);
  c.practiceCycleRate();expect(useGame.getState().hud.reviewRate).toBe(.25);expect(audio.setSlow).toHaveBeenLastCalledWith(true,2600);
  const actual=c as unknown as typeof state;expect(actual.replayT).toBe(-.1);expect(actual.reviewPaused).toBe(true);
});


it('loops only the recorded lead-up at playback speed, preserving pause and the exact wrap',()=>{
  expect(advancePracticeReplay(-.03,.2,.5,false,1,-1.5)).toBeCloseTo(-1.43);
  expect(advancePracticeReplay(-.03,.2,.5,true,1,-1.5)).toBe(-.03);
  expect(advancePracticeReplay(-.5,.2,.5,false,1,-1.5)).toBeCloseTo(-.4);
  expect(advancePracticeReplay(0,.2,.5,false,1,-1.5)).toBeCloseTo(-1.4);
  expect(advancePracticeReplay(.95,.2,1,false,1)).toBe(1);
});
