import { describe, expect, it } from 'vitest';
import { IDEAL_RELEASE } from '../core/constants';
import { idleInput } from '../core/session';
import type { Shot } from '../core/types';
import type { Asked } from './hub';
import { DECIDE, DIVE_FROM, FINAL_FROM, Intent, STAY_FROM } from './intent';

const asked = (o: Partial<Asked> = {}): Asked => ({ ...idleInput(), stay: false, ...o });
const kick = (x: number): Shot => ({ technique: 'inside', aim: { x, y: 1 }, power: 0.5, curl: 0 });
const at = (t: number, phase: 'ready' | 'runup' | 'flight' | 'result' = 'runup', locked = false) => ({ phase, t, locked });
const off = { touching: false, drawing: false };

describe('the taker', () => {
  it('one swipe before the run-up is kept and struck when the time has come', () => {
    const m = new Intent(); expect(m.shoot(asked({ start: true, shot: kick(2) }), at(-2, 'ready'), off)).toMatchObject({ start: true, shot: null });
    expect(m.shoot(asked(), at(-1), off).shot).toBeNull(); expect(m.shoot(asked(), at(DECIDE - 0.01), off).shot).toBeNull(); expect(m.shoot(asked(), at(DECIDE), off).shot!.aim.x).toBe(2);
  });
  it('another swipe while running replaces it, and from the last moment on a swipe is final', () => {
    const m = new Intent(); m.shoot(asked({ shot: kick(2) }), at(-2, 'ready'), off); expect(m.shoot(asked({ shot: kick(-2) }), at(FINAL_FROM - 0.1), off).shot).toBeNull(); expect(m.plan!.aim.x).toBe(-2);
    expect(m.shoot(asked({ shot: kick(1) }), at(FINAL_FROM + 0.05), off).shot!.aim.x).toBe(1);
  });
  it('waits for the finger that is still drawing, and falls back on the plan when that comes to nothing', () => {
    const m = new Intent(); m.shoot(asked({ shot: kick(2) }), at(-2, 'ready'), off); const i = m.shoot(asked({ pending: () => null }), at(-0.2), { touching: true, drawing: true }); expect(i.shot).toBeNull(); expect(i.pending!()!.aim.x).toBe(2);
    expect(m.shoot(asked(), at(DECIDE), { touching: true, drawing: false }).shot).toBeNull(); expect(m.shoot(asked(), at(IDEAL_RELEASE), { touching: true, drawing: false }).shot!.aim.x).toBe(2);
  });
  it('is not asked again once the kick is decided', () => { const m = new Intent(); m.shoot(asked({ shot: kick(2) }), at(-2, 'ready'), off); expect(m.shoot(asked(), at(-0.1, 'runup', true), off).shot).toBeNull(); m.reset(); expect(m.plan).toBeNull(); });
});

describe('the keeper', () => {
  const right = { x: -3, y: 1 };
  it('a swipe before anybody could dive does not cost the dive', () => {
    const m = new Intent(); expect(m.keep(asked({ dive: right }), at(-2, 'ready'), 100)).toMatchObject({ dive: null, feint: 0 }); expect(m.tooEarly).toBe(100);
    expect(m.keep(asked({ dive: right }), at(DIVE_FROM - 0.1), 200)).toMatchObject({ dive: null, feint: -1 }); expect(m.tooEarly).toBe(200);
    expect(m.keep(asked({ dive: right }), at(DIVE_FROM), 300).dive).toEqual(right); expect(m.keep(asked({ dive: right }), at(0.1, 'flight'), 400).dive).toEqual(right);
  });
  it('a tap holds the middle, but only when the ball is about to be struck', () => {
    const m = new Intent(); expect(m.keep(asked({ stay: true }), at(-1), 0).dive).toBeNull(); expect(m.keep(asked({ stay: true }), at(STAY_FROM), 0).dive).toEqual({ x: 0, y: 1 }); expect(m.keep(asked({ stay: true, dive: right }), at(0), 0).dive).toEqual(right);
  });
});
