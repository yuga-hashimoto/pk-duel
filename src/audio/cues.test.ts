import { describe, expect, it } from 'vitest';
import { cuesFor, gladFor } from './cues';

const names = (c: ReturnType<typeof cuesFor>) => c.map((x) => x.name);
const loud = (c: ReturnType<typeof cuesFor>) => Math.max(0, ...c.filter((x) => x.name === 'cheer').map((x) => x.gain));
const half = () => 0.5;

describe('what the stadium answers to a kick', () => {
  it('a goal of your own brings the whistle and the full roar', () => {
    const c = cuesFor('goal', true, half);
    expect(names(c)).toEqual(expect.arrayContaining(['whistle', 'cheer', 'claps'])); expect(loud(c)).toBe(1);
    expect(names(c)).not.toContain('groan');
  });
  it('a save of your own is cheered, and nobody whistles', () => {
    const c = cuesFor('saved', true, half);
    expect(loud(c)).toBe(1); expect(names(c)).not.toContain('whistle');
  });
  it('a goal against you is a groan here and a smaller cheer far away', () => {
    const c = cuesFor('goal', false, half), far = c.find((x) => x.name === 'cheer')!;
    expect(names(c)).toEqual(expect.arrayContaining(['whistle', 'groan'])); expect(far.gain).toBeLessThan(0.6); expect(Math.abs(far.pan)).toBeGreaterThan(0.5);
  });
  it('a near miss of your own gets an ooh', () => { for (const o of ['miss', 'post'] as const) expect(names(cuesFor(o, false, half))).toContain('ooh'); });
});

describe('who is glad', () => {
  it('a keeper is glad of every kick that did not go in, a taker only of a goal', () => {
    for (const o of ['saved', 'miss', 'post'] as const) { expect(gladFor('keeper', o)).toBe(true); expect(gladFor('shooter', o)).toBe(false); }
    expect(gladFor('keeper', 'goal')).toBe(false); expect(gladFor('shooter', 'goal')).toBe(true); expect(gladFor(null, 'goal')).toBe(true);
  });
});
