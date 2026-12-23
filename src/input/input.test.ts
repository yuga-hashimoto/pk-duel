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
  const fire = (type: string, x: number, y: number, t: number, kind = 'touch') => { const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }) as unknown as PointerEvent; Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: kind }, timeStamp: { value: t } }); el.dispatchEvent(e); };
  const key = (type: string, code: string, t: number) => { const e = new KeyboardEvent(type, { code, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: t }); window.dispatchEvent(e); };
  beforeEach(() => { hub?.dispose(); el = document.createElement('div'); document.body.append(el); el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 375, height: 700 }) as DOMRect; hub = new InputHub(el); hub.enabled = true; });

  const flick = (t0: number, kind = 'touch', lift = true) => { fire('pointerdown', 100, 500, t0, kind); for (let i = 1; i <= 8; i++) fire('pointermove', 100 + i * 12, 500 - i * 12, t0 + i * 15, kind); if (lift) fire('pointerup', 196, 404, t0 + 122, kind); };
  it('a tap starts the run-up, a flick anywhere on the screen strikes at the moment it ends', () => {
    hub.reset('shooter'); fire('pointerdown', 100, 500, 10); fire('pointerup', 100, 500, 60);
    expect(hub.sample(12)).toMatchObject({ start: true, shot: null }); expect(hub.sample(70)).toMatchObject({ start: false, shot: null });
    flick(1000); expect(hub.sample(1100).shot).toBeNull(); const s = hub.sample(1123).shot!; expect(s.aim.x).toBeGreaterThan(2); expect(hub.sample(1130).shot).toBeNull();
  });
  it('the finger may rest on the screen since the start, and may stay there after the flick', () => {
    hub.reset('shooter'); flick(1000, 'touch', false); expect(hub.sample(1001).start).toBe(true); hub.poll(1150); expect(hub.sample(1150).shot).toBeNull();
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
  it('keys and wheel choose the kick, only for the shooter', () => {
    const kick = vi.fn(), run = vi.fn(); hub.onKick = kick; hub.onRunUp = run;
    hub.reset('shooter'); key('keydown', 'Digit3', 1); expect(kick).toHaveBeenLastCalledWith(2, 0); key('keydown', 'KeyR', 2); expect(run).toHaveBeenCalledWith(1);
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
  it('while disabled a tap only skips', () => { const skip = vi.fn(); hub.reset('shooter'); hub.enabled = false; hub.onSkip = skip; fire('pointerdown', 1, 1, 1); expect(skip).toHaveBeenCalledOnce(); expect(hub.sample(9).start).toBe(false); });
});
