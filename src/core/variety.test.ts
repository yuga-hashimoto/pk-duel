import { beforeAll, describe, expect, it } from 'vitest';
import { predictCrossing } from './ball';
import { BALL_SPOT, launch, TECHNIQUE_ORDER } from './kick';
import { PLAIN_SHOOTER } from './cards/skills';
import { FORM_ORDER, FORMS } from './motion/forms';
import { REAL, zonesFor } from './realData';
import { Rng } from './rng';
import { KEEPERS, SHOOTERS } from './roster';
import { DT, LAST_RELEASE } from './constants';
import { idleInput, KickSim } from './session';
import { zoneIndex } from './stats';
import { DIFFICULTIES } from './difficulty';
import { makeSim, noHabits, play } from './testkit';
import { decisionReview } from './decisionReview';
import { courseMap } from './shotMap';
import type { KickResult, Technique } from './types';
import { initPhysics, PkWorld } from './world';

let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });
const sim = (i: number, human: 'shooter' | 'keeper' | null, extra: { technique?: Technique; shooter?: number; keeper?: number; difficulty?: 'pro' | 'world' } = {}) => new KickSim({
  world, cfg: DIFFICULTIES[extra.difficulty ?? 'world'], seed: i * 7919 + 13, habits: noHabits, pressure: 0, human, playerFoot: 'right', technique: extra.technique ?? null,
  shooter: SHOOTERS[extra.shooter ?? i % SHOOTERS.length]!, keeper: KEEPERS[extra.keeper ?? Math.floor(i / 8) % KEEPERS.length]!,
});

describe('CPU penalties look like professional ones', () => {
  it('goal rate, corners and pace stay close to 1026 real kicks', () => {
    const n = 192, rows: { r: KickResult; left: boolean }[] = [];
    for (let i = 0; i < n; i++) { const s = sim(i, null); rows.push({ r: play(s, idleInput), left: s.o.shooter.foot === 'left' }); }
    const goals = rows.filter((x) => x.r.outcome === 'goal');
    expect(Math.abs(goals.length / n - REAL.goal)).toBeLessThan(0.1);
    const share = [0, 0, 0, 0, 0, 0];
    for (const { r, left } of rows) { const p = r.crossing ?? r.target; share[zoneIndex({ x: left ? -p.x : p.x, y: p.y })]! += 1 / n; }
    share.forEach((v, i) => expect(Math.abs(v - REAL.zones[i]!), `zone ${i}`).toBeLessThan(0.09));
    const speed = goals.map((x) => x.r.speed * 0.94).sort((a, b) => a - b);
    expect(Math.abs(speed[speed.length >> 1]! - REAL.speed[2])).toBeLessThan(2.5);
  });
});

describe('every kick is its own kick', () => {
  it('reaches the chosen spot, whatever the spin or wobble', () => {
    for (const foot of ['right', 'left'] as const) for (const t of TECHNIQUE_ORDER) for (const x of [-2.9, 0, 2.9]) {
      const l = launch(t, { x, y: 1 }, t === 'panenka' ? 12.5 : 21, foot, 0.8, 0, new Rng(5)), c = predictCrossing(BALL_SPOT, l.vel, l.spin, 0, t === 'low', l.wobble)!;
      expect(Math.abs(c.x - x), t).toBeLessThan(0.02);
      if (t === 'low') expect(c.y).toBeLessThan(0.35); else expect(Math.abs(c.y - 1), t).toBeLessThan(0.02);
    }
  });
  it('rabona, backheel and the arcade diving header keep the chosen launch and timing rather than silently changing shot physics',()=>{
    for(const playerFoot of ['left','right'] as const) {
      const base={...sim(5,'shooter').o,human:'both' as const,playerFoot};
      for(const technique of ['inside','curl','outside','instep','low','panenka','knuckle'] as const) {
        const shoot=(form:'classic'|'rabona'|'backheel'|'divingHeader')=>{
          const s=new KickSim({...base,skill:{shooter:{...PLAIN_SHOOTER,form}}});
          const shot={technique,aim:{x:-2.4,y:1.2},power:0.7,curl:0.35};
          return play(s,x=>({...idleInput(),start:true,shot:x.t>LAST_RELEASE-0.04?shot:null}));
        };
        const ordinary=shoot('classic');
        for(const form of ['rabona','backheel','divingHeader'] as const){
        const cross=shoot(form);
        expect(cross.technique).toBe(technique);
        expect(cross.speed).toBe(ordinary.speed);
        expect(cross.target).toEqual(ordinary.target);
        expect(cross.shooterLockedAt).toBe(ordinary.shooterLockedAt);
        expect(cross.crossing).toEqual(ordinary.crossing);
        expect(cross.outcome).toBe(ordinary.outcome);
        }
      }
    }
  });
  it('the real toe-poke surface preserves the former short-run launch and verdict',()=>{
    for(const playerFoot of ['left','right'] as const)for(const technique of TECHNIQUE_ORDER){
      const base={...sim(5,'shooter').o,human:'both' as const,playerFoot,runUp:'short' as const};
      const shoot=(form:'classic'|'toePoke')=>{
        const s=new KickSim({...base,skill:{shooter:{...PLAIN_SHOOTER,form}}});
        const shot={technique,aim:{x:2.4,y:1.2},power:.7,curl:.35};
        return play(s,x=>({...idleInput(),start:true,shot:x.t>LAST_RELEASE-.04?shot:null}));
      };
      const ordinary=shoot('classic'),toe=shoot('toePoke');
      expect(toe.technique).toBe(technique);
      expect(toe.speed).toBe(ordinary.speed);
      expect(toe.target).toEqual(ordinary.target);
      expect(toe.shooterLockedAt).toBe(ordinary.shooterLockedAt);
      expect(toe.crossing).toEqual(ordinary.crossing);
      expect(toe.outcome).toBe(ordinary.outcome);
    }
  });
  it('curl bends away from the straight line, the outside of the boot bends the other way, a knuckleball does not spin', () => {
    const start = (t: Technique, foot: 'right' | 'left') => { const l = launch(t, { x: 0, y: 1 }, 21, foot, 0.8, 0, new Rng(5)); return l.vel.x; };
    expect(start('curl', 'right')).toBeGreaterThan(1); expect(start('curl', 'left')).toBeLessThan(-1); expect(start('outside', 'right')).toBeLessThan(-0.8);
    const k = launch('knuckle', { x: 0, y: 1 }, 24, 'right', 0.8, 0, new Rng(5));
    expect(Math.hypot(k.spin.x, k.spin.y, k.spin.z)).toBe(0); expect(k.wobble).not.toBeNull(); expect(k.slippery).toBe(true);
  });
  it('the run-up belongs to the form of whoever kicks; the flick decides the kick', () => {
    for (const form of FORM_ORDER) {
      const mine = new KickSim({ ...sim(1, 'shooter').o, skill: { shooter: { ...PLAIN_SHOOTER, form } } });
      expect([mine.form, mine.runUp], form).toEqual([form, FORMS[form].runUp]);
    }
    for (let i = 0; i < SHOOTERS.length; i++) expect(sim(i, null).runUp).toBe(FORMS[SHOOTERS[i]!.form].runUp);
    expect(new KickSim({ ...sim(1, 'shooter').o, runUp: 'hop' }).runUp).toBe('hop'); // staged practice
    for (const technique of TECHNIQUE_ORDER) {
      const k = sim(2, 'shooter'), shot = { technique, aim: { x: 2.4, y: 1 }, power: 0.6, curl: 0 }, r = play(k, (x) => ({ ...idleInput(), start: true, shot: x.t > -0.3 ? shot : null }));
      expect(r.technique).toBe(technique); expect(r.shooterLockedAt).toBeLessThan(-0.28);
    }
  });
});

describe('opponents differ', () => {
  it('each shooter has a favourite kick of its own and professional-looking corners overall', () => {
    const mean = REAL.zones.map((_, i) => SHOOTERS.reduce((a, s) => a + s.zones[i]! / s.zones.reduce((x, y) => x + y, 0), 0) / SHOOTERS.length);
    mean.forEach((v, i) => expect(Math.abs(v - REAL.zones[i]!), `zone ${i}`).toBeLessThan(0.05));
    expect(zonesFor([1, 2, 3, 4, 5, 6], 'left')).toEqual([3, 2, 1, 6, 5, 4]);
    expect(new Set(SHOOTERS.map((s) => s.tag.ja)).size).toBe(SHOOTERS.length); expect(new Set(KEEPERS.map((k) => k.tag.ja)).size).toBe(KEEPERS.length);
  });
  it('the late keeper waits, the giant goes early, the wall stays more than anyone', () => {
    const log = (id: string) => { const k = KEEPERS.findIndex((x) => x.id === id); let at = 0, stay = 0; for (let i = 0; i < 20; i++) { const s = sim(i, null, { keeper: k }), r = play(s, idleInput); at += r.keeperCommitAt! / 20; if (s.keeper.dive!.dir === 0) stay++; } return { at, stay }; };
    const seo = log('seo'), brandt = log('brandt'), holm = log('holm');
    expect(seo.at).toBeGreaterThan(brandt.at + 0.12); expect(holm.stay).toBeGreaterThan(seo.stay + 3); expect(holm.stay).toBeGreaterThan(brandt.stay + 3);
  });
  it('a fake step fools some takers into the side it leaves open, and never after their lock', () => {
    let fooled = 0; const n = 30, waiter = SHOOTERS.findIndex((s) => s.id === 'nyberg');
    for (let i = 0; i < n; i++) {
      const s = sim(i, 'keeper', { shooter: waiter, difficulty: 'pro' }), r = play(s, (x) => ({ ...idleInput(), feint: x.t > -0.95 && x.t < -0.94 ? 1 : 0 })), l = r.decisions.find((d) => d.by === 'shooter')!;
      if (l.strategy === 'baited') { fooled++; expect(l.target.x).toBeLessThan(0.2); }
      expect(l.newestObservation).toBeLessThanOrEqual(l.lockedAt - l.reactionDelay + 1e-6);
    }
    expect(fooled).toBeGreaterThan(n * 0.3); expect(fooled).toBeLessThan(n * 0.95);
  });
});

describe('the flick', () => {
  const shot = { technique: 'inside', aim: { x: 2.6, y: 0.6 }, power: 0.6, curl: 0 } as const;
  const kick = (from: number, to = 9) => { const s = sim(3, 'shooter'); play(s, (x) => ({ ...idleInput(), start: true, shot: x.t >= from && x.t < to ? shot : null })); return s; };
  it('is ignored far from the ball, works during the approach and shows on the body only afterwards', () => {
    expect(kick(-2, -1.1).reasons).toContain('noRelease');
    const s = sim(3, 'shooter'); s.step({ ...idleInput(), start: true });
    while (s.t < -0.3) { s.step(idleInput()); expect(Math.abs(s.shooter.cues.hipYaw)).toBeLessThan(1e-6); }
    s.step({ ...idleInput(), shot }); expect(s.locked).toBe(true); while (s.t < -0.02) s.step(idleInput()); expect(s.shooter.cues.hipYaw).toBeGreaterThan(0.15);
  });
  it('doing nothing never scores: the ball goes over the bar', () => {
    for (const d of ['beginner', 'legend'] as const) for (let i = 0; i < 20; i++) { const s = makeSim(world, d, i, 'shooter'), r = play(s, () => ({ ...idleInput(), start: true })); expect(r.outcome).not.toBe('goal'); expect(s.reasons).toContain('noRelease'); expect(s.result!.crossing!.y).toBeGreaterThan(2.7); }
  });
  it('records no timing, input time or intended aim when no flick was made', () => {
    const s = sim(3, 'shooter'), r = play(s, () => ({ ...idleInput(), start: true }));
    expect(s.reasons).toContain('noRelease');
    expect(r.timingErrorMs).toBeNull();
    expect(decisionReview(r, 'shooter')).toMatchObject({ ownAt: null, offsetMs: null });
    expect(courseMap(r, 'shooter')).toMatchObject({ aim: null, gap: null });
  });
  it('an unfinished flick still counts when the foot meets the ball', () => {
    const s = sim(3, 'shooter'), r = play(s, () => ({ ...idleInput(), start: true, pending: () => shot })); expect(r.target.x).toBeCloseTo(2.6); expect(r.timingErrorMs).toBeGreaterThan(70);
  });
  it('a flick made just before contact still counts instead of being called noRelease', () => {
    const s = sim(3, 'shooter'), r = play(s, (x) => ({ ...idleInput(), start: true, shot: x.t > LAST_RELEASE && !x.locked ? shot : null }));
    expect(r.target.x).toBeCloseTo(2.6); expect(s.reasons).not.toContain('noRelease'); expect(r.timingErrorMs).toBeGreaterThan(80);
  });
  it('does not accept a flick that only arrives at or after contact', () => {
    const s = sim(3, 'shooter'); s.step({ ...idleInput(), start: true }); s.t = -DT / 2;
    s.step({ ...idleInput(), start: true, shot });
    while (!s.result) s.step(idleInput());
    expect(s.reasons).toContain('noRelease'); expect(s.result!.timingErrorMs).toBeNull(); expect(s.result!.target.x).not.toBeCloseTo(2.6);
  });
  it('only a late one costs accuracy, and easier levels keep it inside the frame', () => {
    expect(kick(-0.9).result!.timingErrorMs).toBeLessThan(-700);
    const wide = { ...shot, aim: { x: 4, y: 2.9 } }, aim = (d: 'beginner' | 'pro') => { const s = makeSim(world, d, 3, 'shooter'); play(s, (x) => ({ ...idleInput(), start: true, shot: x.t > -0.3 ? wide : null })); return s.aim; };
    expect(aim('beginner').x).toBeLessThan(3.4); expect(aim('pro').x).toBeCloseTo(4);
  });
});
