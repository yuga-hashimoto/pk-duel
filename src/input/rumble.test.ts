import {afterEach,expect,it,vi} from 'vitest';
import {rumbleGamepad} from './rumble';
import {GameController,setHaptics} from '../app/controller';
import {useGame} from '../app/store';
import {DEFAULTS} from '../storage/db';
import type {InputHub} from './hub';

afterEach(()=>{vi.unstubAllGlobals();setHaptics(()=>undefined);useGame.getState().set({settings:DEFAULTS,paused:false});});

it('sends bounded dual-rumble impact pulses to a connected supported controller',async()=>{
  const playEffect=vi.fn(async()=> 'complete');
  const pad={connected:true,vibrationActuator:{playEffect}} as unknown as Gamepad;
  expect(rumbleGamepad(pad,18)).toBe(true);
  expect(rumbleGamepad(pad,70)).toBe(true);
  const [kick,goal]=playEffect.mock.calls as unknown as [string,GamepadEffectParameters][];
  expect(kick![0]).toBe('dual-rumble');expect(goal![0]).toBe('dual-rumble');
  expect(kick![1].duration!).toBeLessThan(goal![1].duration!);
  expect(kick![1].strongMagnitude!).toBeLessThan(goal![1].strongMagnitude!);
  expect(goal![1].strongMagnitude).toBeLessThanOrEqual(1);expect(goal![1].duration).toBeLessThanOrEqual(120);
  expect(rumbleGamepad(pad,Infinity)).toBe(false);
  expect(rumbleGamepad({...pad,connected:false},70)).toBe(false);
  expect(rumbleGamepad(null,70)).toBe(false);
});
it('unsupported or rejecting browser implementations are harmless',async()=>{
  expect(rumbleGamepad({connected:true} as Gamepad,18)).toBe(false);
  const rejecting={connected:true,vibrationActuator:{playEffect:vi.fn(async()=>{throw Error('blocked');})}} as unknown as Gamepad;
  const throwing={connected:true,vibrationActuator:{playEffect:vi.fn(()=>{throw Error('blocked');})}} as unknown as Gamepad;
  expect(rumbleGamepad(rejecting,18)).toBe(true);
  expect(rumbleGamepad(throwing,18)).toBe(false);
  await Promise.resolve();
});
it('respects settings, pause, background and active input rather than vibrating every connected controller',()=>{
  const mobile=vi.fn(),rumble=vi.fn();
  setHaptics(mobile);
  const hub:{device:InputHub['device'];rumble:(ms:number)=>void}={device:'gamepad',rumble};
  const c=Object.assign(Object.create(GameController.prototype) as object,{hub,stage:'live'}) as unknown as {buzz(ms:number):void;stage:string};
  c.buzz(28);expect(rumble).toHaveBeenCalledExactlyOnceWith(28);expect(mobile).not.toHaveBeenCalled();
  hub.device='touch';c.buzz(18);expect(mobile).toHaveBeenCalledExactlyOnceWith(18);
  useGame.getState().set({settings:{...DEFAULTS,haptics:false}});c.buzz(70);expect(mobile).toHaveBeenCalledTimes(1);
  useGame.getState().set({settings:DEFAULTS,paused:true});c.buzz(70);expect(mobile).toHaveBeenCalledTimes(1);
  useGame.getState().set({paused:false});vi.stubGlobal('document',{hidden:true});c.buzz(70);expect(mobile).toHaveBeenCalledTimes(1);
  vi.stubGlobal('document',{hidden:false});c.stage='menu';c.buzz(70);expect(mobile).toHaveBeenCalledTimes(1);
});
