// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InputHub } from './hub';
import { cursorDive, directionDive, swipeDive } from './mapping';

describe('mappings', () => {
  it('keeper: screen right is world -x for swipe, cursor and keys', () => {
    expect(swipeDive(80, 0, 1, 375, 1).x).toBeLessThan(-2.5); expect(cursorDive(0.95, 0.5).x).toBeLessThan(-2.5); expect(directionDive(1, 0).x).toBeLessThan(-2);
    expect(swipeDive(-80, -50, 1, 375, 1)).toSatisfy((p: { x: number; y: number }) => p.x > 2 && p.y > 1.4);
    expect(swipeDive(-80, 40, 1, 375, 1).y).toBeLessThan(0.5);
  });
  it('keeper: vertical swipes stay central and short fast flicks reach the corner', () => {
    expect(swipeDive(4, -90, 1, 375, 1)).toEqual({ x: 0, y: 2.2 }); expect(swipeDive(-4, 90, 1, 375, 1).x).toBe(0);
    expect(Math.abs(swipeDive(24, 0, 1.4, 375, 1).x)).toBeGreaterThan(3);
  });
});

describe('InputHub', () => {
  let el: HTMLElement, hub: InputHub;
  const fire = (type: string, x: number, y: number, t: number, kind = 'touch', id = 1, on: HTMLElement = el) => { const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }) as unknown as PointerEvent; Object.defineProperties(e, { pointerId: { value: id }, pointerType: { value: kind }, timeStamp: { value: t } }); on.dispatchEvent(e); };
  const key = (type: string, code: string, t: number) => { const e = new KeyboardEvent(type, { code, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: t }); window.dispatchEvent(e); };
  beforeEach(() => { hub?.dispose(); el = document.createElement('div'); document.body.append(el); el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 375, height: 700 }) as DOMRect; hub = new InputHub(el); hub.enabled = true; });

  const flick = (t0: number, kind = 'touch', lift = true) => { fire('pointerdown', 100, 500, t0, kind); for (let i = 1; i <= 8; i++) fire('pointermove', 100 + i * 12, 500 - i * 12, t0 + i * 15, kind); if (lift) fire('pointerup', 196, 404, t0 + 122, kind); };
  it('a tap starts the run-up, a flick anywhere on the screen strikes at the moment it ends', () => {
    hub.reset('shooter'); fire('pointerdown', 100, 500, 10); fire('pointerup', 100, 500, 60);
    expect(hub.sample(12)).toMatchObject({ start: false, shot: null }); expect(hub.sample(70)).toMatchObject({ start: true, shot: null }); expect(hub.sample(80).start).toBe(false);
    flick(1000); expect(hub.sample(1100).shot).toBeNull(); const s = hub.sample(1123).shot!; expect(s.aim.x).toBeGreaterThan(2); expect(hub.sample(1130).shot).toBeNull();
  });
  it('one swipe is enough: it starts the run-up and is the kick', () => {
    hub.reset('shooter'); hub.patient = true; flick(1000); expect(hub.sample(1110)).toMatchObject({ start: false, shot: null });
    const i = hub.sample(1123); expect(i.start).toBe(true); expect(i.shot!.aim.x).toBeGreaterThan(2);
  });
  it('before the run-up only lifting the finger is an answer, so there is time to aim', () => {
    hub.reset('shooter'); hub.patient = true; flick(1000, 'touch', false); hub.poll(2500); expect(hub.sample(2500)).toMatchObject({ start: false, shot: null }); expect(hub.preview()!.aim.x).toBeGreaterThan(2);
    for (let i = 0; i < 60; i++) fire('pointermove', 196 - i * 3, 404, 2600 + i * 16); expect(hub.preview()!.aim.x).toBeLessThan(-1); fire('pointerup', 19, 404, 4000);
    const s = hub.sample(4001); expect(s.start).toBe(true); expect(s.shot!.aim.x).toBeLessThan(-1);
  });
  it('the finger may rest on the screen since the start, and may stay there after the flick', () => {
    hub.reset('shooter'); fire('pointerdown', 100, 500, 100); hub.poll(200); expect(hub.sample(200).start).toBe(false); hub.poll(340); expect(hub.sample(340).start).toBe(true);
    for (let i = 1; i <= 8; i++) fire('pointermove', 100 + i * 12, 500 - i * 12, 1000 + i * 15); hub.poll(1150); expect(hub.sample(1150).shot).toBeNull();
    hub.poll(1200); expect(hub.sample(1200).shot!.technique).toBe('inside'); fire('pointerup', 196, 404, 1500); expect(hub.sample(1510).shot).toBeNull();
  });
  it('a flick with the mouse button held works the same, and an unfinished one can be asked for', () => {
    hub.reset('shooter'); fire('pointermove', 300, 300, 5, 'mouse'); flick(1000, 'mouse', false); expect(hub.sample(1125).pending!()!.aim.x).toBeGreaterThan(2);
    fire('pointerup', 196, 404, 1126, 'mouse'); expect(hub.sample(1130).shot).not.toBeNull();
  });
  it('a swipe dives as soon as it is clearly a swipe, once', () => {
    hub.reset('keeper'); fire('pointerdown', 180, 400, 10); fire('pointermove', 190, 400, 18); expect(hub.sample(18).dive).toBeNull();
    fire('pointermove', 230, 400, 34); const d = hub.sample(34).dive!; expect(d.x).toBeLessThan(-2.5);
    fire('pointermove', 60, 400, 60); expect(hub.sample(60).dive).toBeNull();
  });
  it('a whole swipe between two frames is a dive to that side, not a block in the middle', () => {
    hub.reset('keeper'); fire('pointerdown', 180, 400, 10); fire('pointermove', 215, 396, 14); fire('pointermove', 250, 392, 18); fire('pointerup', 250, 392, 20);
    const i = hub.sample(30); expect(i.dive!.x).toBeLessThan(-2.5); expect(i.stay).toBe(false); expect(hub.sample(40).dive).toBeNull();
    hub.reset('keeper'); fire('pointerdown', 180, 400, 110); fire('pointerup', 214, 400, 112); expect(hub.sample(120).dive!.x).toBeLessThan(-1.5); // no move event at all: where the finger left counts
    hub.reset('keeper'); fire('pointerdown', 180, 400, 210); fire('pointermove', 206, 400, 214); fire('pointerup', 206, 400, 216); expect(hub.sample(220).dive!.x).toBeLessThan(-1.5);
  });
  it('a tap of the keeper only asks to stay', () => { hub.reset('keeper'); fire('pointerdown', 180, 400, 10); fire('pointerup', 181, 400, 60); expect(hub.sample(70)).toMatchObject({ dive: null, stay: true }); });
  it('every swipe counts, the first one does not use up the others', () => {
    hub.reset('keeper'); const swipe = (t: number, d: number) => { fire('pointerdown', 180, 400, t); for (let i = 1; i < 6; i++) fire('pointermove', 180 + d * i, 400, t + i * 10); fire('pointerup', 180 + d * 5, 400, t + 55); return hub.sample(t + 60).dive; };
    expect(swipe(100, 14)!.x).toBeLessThan(-2); expect(swipe(900, -14)!.x).toBeGreaterThan(2);
  });
  it('a thumb that rests on the screen can swipe, and so can another finger beside it', () => {
    hub.reset('keeper'); fire('pointerdown', 180, 400, 10); for (let i = 1; i < 6; i++) fire('pointermove', 180 - i * 14, 400, 2000 + i * 10); expect(hub.sample(2060).dive!.x).toBeGreaterThan(2);
    hub.reset('keeper'); fire('pointerdown', 180, 400, 3000); fire('pointerdown', 260, 500, 5000, 'touch', 2); for (let i = 1; i < 6; i++) fire('pointermove', 260 + i * 14, 500, 5000 + i * 10, 'touch', 2); expect(hub.sample(5060).dive!.x).toBeLessThan(-2);
  });
  it('a finger that was down before the whistle can swipe after it, but lifting it is no answer', () => {
    hub.reset('keeper'); hub.enabled = false; fire('pointerdown', 180, 400, 10); hub.enabled = true; for (let i = 1; i < 6; i++) fire('pointermove', 180 + i * 14, 400, 1000 + i * 10); expect(hub.sample(1060).dive!.x).toBeLessThan(-2);
    fire('pointerup', 250, 400, 1100); hub.reset('shooter'); hub.enabled = false; fire('pointerdown', 180, 400, 2000); hub.enabled = true; fire('pointerup', 180, 400, 2050); expect(hub.sample(2060).start).toBe(false);
  });
  it('a swipe that begins on a fake button is a dive, a tap on it is the fake', () => {
    const b = document.createElement('button'); b.dataset.swipe = ''; b.dataset.feint = '-1'; document.body.append(b); const on = (type: string, x: number, t: number) => fire(type, x, 600, t, 'touch', 1, b);
    hub.reset('keeper'); on('pointerdown', 60, 10); on('pointerup', 61, 70); expect(hub.sample(80)).toMatchObject({ feint: 1, dive: null, stay: false });
    on('pointerdown', 60, 200); for (let i = 1; i < 6; i++) on('pointermove', 60 + i * 14, 200 + i * 10); expect(hub.sample(260).dive!.x).toBeLessThan(-2); on('pointerup', 130, 270); expect(hub.sample(280)).toMatchObject({ feint: 0, dive: null }); b.remove();
  });
  it('keys and wheel choose the kick, only for the shooter', () => {
    const kick = vi.fn(); hub.onKick = kick;
    hub.reset('shooter'); key('keydown', 'Digit3', 1); expect(kick).toHaveBeenLastCalledWith(2, 0);
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: 60, cancelable: true })); expect(kick).toHaveBeenLastCalledWith(null, 1);
    kick.mockClear(); hub.reset('keeper'); key('keydown', 'Digit3', 3); expect(kick).not.toHaveBeenCalled(); expect(hub.sample(5)).toMatchObject({ start: false, dive: null });
  });
  it('a fake step to the left of the screen goes to world +x and does not use up the dive', () => {
    hub.reset('keeper'); key('keydown', 'KeyZ', 1); expect(hub.sample(2)).toMatchObject({ feint: 1, dive: null }); expect(hub.sample(3).feint).toBe(0);
    hub.feint(1, 4); expect(hub.sample(5).feint).toBe(-1); key('keydown', 'KeyA', 6); expect(hub.sample(7).dive!.x).toBeGreaterThan(2);
  });
  it('keyboard: space starts, arrows and space strike; arrows + space or a letter dive', () => {
    hub.reset('shooter'); hub.kind = 'curl'; key('keydown', 'Space', 1); key('keyup', 'Space', 40); expect(hub.sample(41)).toMatchObject({ start: true, shot: null });
    key('keydown', 'ArrowRight', 900); key('keydown', 'Space', 1000); expect(hub.sample(1100).pending!()!.technique).toBe('curl'); key('keyup', 'Space', 1200); expect(hub.sample(1201).shot!.aim.x).toBeGreaterThan(2);
    key('keyup', 'ArrowRight', 1202); hub.reset('keeper'); key('keydown', 'ArrowLeft', 3); key('keydown', 'Space', 4); expect(hub.sample(5).dive!.x).toBeGreaterThan(2);
    hub.reset('keeper'); key('keydown', 'KeyE', 6); expect(hub.sample(7).dive).toEqual(directionDive(1, 1));
  });
  it('gamepad: A starts, stick and A strike', () => {
    const pad = { connected: true, axes: [1, 0], buttons: Array.from({ length: 10 }, () => ({ pressed: false, value: 0 })) }; vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    const a = pad.buttons[0]!; hub.reset('shooter'); a.pressed = true; hub.poll(5); expect(hub.sample(6).start).toBe(true); a.pressed = false; hub.poll(50); a.pressed = true; hub.poll(1000); a.pressed = false; hub.poll(1200);
    expect(hub.sample(1201).shot!.aim.x).toBeGreaterThan(2); vi.unstubAllGlobals();
  });
  it('uses the D-pad for a high shot or a mirrored keeper dive when the stick is neutral',()=>{
    const pad={connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    vi.stubGlobal('navigator',{getGamepads:()=>[pad]});
    const a=pad.buttons[0]!,up=pad.buttons[12]!,right=pad.buttons[15]!,left=pad.buttons[14]!;
    hub.reset('shooter');a.pressed=true;hub.poll(5);expect(hub.sample(6).start).toBe(true);
    a.pressed=false;hub.poll(50);up.pressed=true;right.pressed=true;a.pressed=true;hub.poll(1000);
    expect(hub.sample(1100).pending?.()?.aim).toEqual({x:2.8,y:1.85});
    a.pressed=false;hub.poll(1200);expect(hub.sample(1201).shot?.aim).toEqual({x:2.8,y:1.85});
    hub.reset('keeper');right.pressed=false;left.pressed=true;a.pressed=true;hub.poll(1300);
    expect(hub.sample(1301).dive).toEqual(directionDive(-1,1));vi.unstubAllGlobals();
  });
  it('keeps a deflected analogue stick authoritative if a direction button is also held',()=>{
    const pad={connected:true,axes:[-.8,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    vi.stubGlobal('navigator',{getGamepads:()=>[pad]});
    pad.buttons[15]!.pressed=true;pad.buttons[12]!.pressed=true;hub.reset('keeper');pad.buttons[0]!.pressed=true;hub.poll(5);
    const dive=hub.sample(6).dive!;expect(dive.x).toBeGreaterThan(2);expect(dive.y).toBe(.85);vi.unstubAllGlobals();
  });
  it('while disabled a tap only skips', () => { const skip = vi.fn(); hub.reset('shooter'); hub.enabled = false; hub.onSkip = skip; fire('pointerdown', 1, 1, 1); expect(skip).toHaveBeenCalledOnce(); expect(hub.sample(9).start).toBe(false); });
});
