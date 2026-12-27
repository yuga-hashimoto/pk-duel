import {expect,it} from 'vitest';
import {GameplayFrameMeter} from './frameMeter';

it('does not report fake FPS for menus, pauses, or a short sample',()=>{
  const m=new GameplayFrameMeter();
  for(let i=0;i<80;i++)m.observe(16.67,false);
  expect(m.report()).toBeNull();
  for(let i=0;i<20;i++)m.observe(16.67,true);
  expect(m.report()).toBeNull();
  for(let i=0;i<20;i++)m.observe(16.67,true);
  expect(m.report()?.fps).toBeCloseTo(60,0);
});
it('measures uncapped frame times and ignores the interval across inactive or interrupted frames',()=>{
  const m=new GameplayFrameMeter();
  m.observe(5000,true); // first frame does not have a continuous gameplay interval
  for(let i=0;i<60;i++)m.observe(20,true);
  expect(m.report()).toMatchObject({fps:50,p95Ms:20,samples:60});
  m.observe(5000,false);m.observe(3000,true);
  expect(m.report()).toMatchObject({fps:50,p95Ms:20,samples:60});
  for(let i=0;i<8;i++)m.observe(150,true);
  expect(m.report()?.fps).toBeLessThan(50);
  expect(m.report()?.p95Ms).toBe(150);
  m.interrupt();m.observe(10000,true);expect(m.report()?.samples).toBe(68);
});
it('uses a bounded recent window and ignores invalid timestamps',()=>{
  const m=new GameplayFrameMeter();
  m.observe(0,true);
  for(let i=0;i<240;i++)m.observe(100,true);
  for(let i=0;i<240;i++)m.observe(16,true);
  m.observe(NaN,true);m.observe(-1,true);
  expect(m.report()).toMatchObject({fps:62.5,p95Ms:16,samples:240});
});

it('returns the same accepted continuous interval used for measurements and rendering adaptation',()=>{
  const m=new GameplayFrameMeter();
  expect(m.observe(5000,true)).toBeNull();
  expect(m.observe(20,true)).toBe(20);
  expect(m.observe(3000,false)).toBeNull();
  expect(m.observe(2000,true)).toBeNull();
  expect(m.observe(140,true)).toBe(140);
  expect(m.observe(NaN,true)).toBeNull();
});
