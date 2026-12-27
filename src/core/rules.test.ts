import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, DIFFICULTY_ORDER } from './difficulty';
import { createShootout, isSuddenDeath, nextTeam, recordKick, stakes, winnerOf, type Shootout } from './match';
import { CLUBS, KEEPERS, SHOOTERS } from './roster';
import { bestStreak, counted, habits, strengths, summarize, techniqueStats, zoneIndex, zoneStats } from './stats';
import type { KickRecord } from './types';

const play = (s: string, first: 'you' | 'cpu' = 'you'): Shootout => [...s].reduce((m, c) => recordKick(m, c === 'o'), createShootout(first));

describe('shootout rules', () => {
  it('alternates and ends as soon as it is decided', () => {
    expect(nextTeam(play('o'))).toBe('cpu');
    expect(winnerOf(play('oxoxox'))).toBe('you');
    expect(winnerOf(play('oxoxo'))).toBeNull();
    expect(winnerOf(play('xoxoxo'))).toBe('cpu');
    expect(() => recordKick(play('oxoxox'), true)).toThrow();
  });
  it('goes to sudden death in pairs', () => {
    const level = play('oooooooooo');
    expect(winnerOf(level)).toBeNull(); expect(isSuddenDeath(level)).toBe(true);
    expect(winnerOf(recordKick(level, true))).toBeNull();
    expect(winnerOf(recordKick(recordKick(level, true), false))).toBe('you');
    expect(winnerOf(recordKick(recordKick(level, false), false))).toBeNull();
  });
  it('knows what a kick is worth', () => {
    expect(stakes(play('oxoxoo' + 'x'))).toBe('must');
    expect(stakes(play('oooooooooo' + 'o'))).toBe('must');
    expect(stakes(play('oooooooooo' + 'x'))).toBe('win');
  });
});

describe('difficulty', () => {
  const v = DIFFICULTY_ORDER.map((d) => DIFFICULTIES[d]);
  it('gets harder step by step', () => {
    for (let i = 1; i < v.length; i++) {
      const a = v[i - 1]!, b = v[i]!;
      expect(b.tell).toBeLessThan(a.tell); expect(b.tellLead).toBeLessThan(a.tellLead); expect(b.keeperLoad).toBeLessThan(a.keeperLoad);
      expect(b.feintRate).toBeGreaterThan(a.feintRate); expect(b.reaction).toBeLessThan(a.reaction); expect(b.shotSigma).toBeLessThan(a.shotSigma);
      expect(b.speed[0]).toBeGreaterThan(a.speed[0]); expect(b.window).toBeLessThan(a.window);
    }
  });
  it('never drops below what a person can see or do', () => {
    for (const c of v) { expect(c.tellLead).toBeGreaterThanOrEqual(0.4); expect(c.keeperLoad).toBeGreaterThanOrEqual(0.16); expect(c.reaction).toBeGreaterThanOrEqual(0.18); }
  });
});

it('roster is consistent', () => {
  for (const s of SHOOTERS) { expect(s.zones.reduce((a, b) => a + b)).toBeCloseTo(1); expect(CLUBS.some((c) => c.id === s.club)).toBe(true); }
  for (const k of KEEPERS) expect(Object.values(k.strategy).reduce((a, b) => a + b)).toBeCloseTo(1);
  for (const c of CLUBS) for (const kit of [c.outfield, c.keeper]) expect(kit.shorts).not.toBe(kit.socks);
});

describe('statistics', () => {
  const k = (o: Partial<KickRecord>): KickRecord => ({ at: 0, mode: 'shooter', role: 'shooter', difficulty: 'pro', opponentId: 'x', success: true, outcome: 'goal', target: { x: 2.5, y: 0.4 }, crossing: { x: 2.5, y: 0.4 }, speed: 22, keeperTarget: { x: -2, y: 1 }, keeperCommitAt: -0.2, shooterLockedAt: -0.12, reactionMs: 250, timingErrorMs: -20, decisions: [], ...o });
  it('handles no data', () => { expect(summarize([]).rate).toBeNull(); expect(strengths([], 'shooter')).toEqual({ best: null, worst: null }); });
  it('averages and splits by role', () => {
    const r = [k({}), k({ success: false, reactionMs: 350, timingErrorMs: 40 }), k({ role: 'keeper', reactionMs: null })];
    const s = summarize(r, { role: 'shooter' });
    expect(s).toMatchObject({ kicks: 2, success: 1, rate: 0.5, reactionMs: 300, bestReactionMs: 250, leadMs: 90 });
  });
  it('maps zones and finds strong and weak corners', () => {
    expect([zoneIndex({ x: -3, y: 0.2 }), zoneIndex({ x: 0, y: 0.2 }), zoneIndex({ x: 3, y: 2 })]).toEqual([0, 1, 5]);
    const r = [...Array(3)].flatMap(() => [k({}), k({ target: { x: -3, y: 2 }, success: false })]);
    expect(zoneStats(r, 'shooter')[2]).toEqual({ attempts: 3, success: 3 });
    expect(strengths(r, 'shooter')).toEqual({ best: 2, worst: 3 });
  });
  it('ignores practice, tracks streaks and learns recent habits more', () => {
    expect(counted([k({ mode: 'practice' }), k({})])).toHaveLength(1);
    expect(bestStreak([k({}), k({}), k({ success: false }), k({})], 'shooter')).toBe(2);
    const old = [...Array(10)].map(() => k({ target: { x: -3, y: 0.3 } })), recent = [...Array(10)].map(() => k({ target: { x: 3, y: 0.3 } }));
    const h = habits([...old, ...recent]); expect(h.shots[2]!).toBeGreaterThan(h.shots[0]! * 1.5);
  });
});

it('counts success per kind of kick and skips records from before kinds existed', () => {
  const k = (technique: 'curl' | undefined, success: boolean) => ({ role: 'shooter', success, target:{x:0,y:1},timingErrorMs:0, ...(technique ? { technique } : {}) }) as KickRecord;
  expect(techniqueStats([k('curl', true), k('curl', false), k(undefined, true)], 'shooter')).toEqual({ curl: { attempts: 2, success: 1 } });
});
