import { describe, expect, it } from 'vitest';
import { bowl, crowdLoop, GameAudio, rainLoop, songLoop, SOUNDS } from './audio';

describe('synthesised sounds', () => {
  it.each(Object.keys(SOUNDS) as (keyof typeof SOUNDS)[])('%s is audible, clean and ends silent', (n) => {
    const b = SOUNDS[n](); let peak = 0;
    for (const v of b) { expect(Number.isFinite(v)).toBe(true); peak = Math.max(peak, Math.abs(v)); }
    expect(peak).toBeGreaterThan(0.2); expect(peak).toBeLessThanOrEqual(1); expect(Math.abs(b[b.length - 1]!)).toBeLessThan(0.001);
  });
  it.each([['crowd', () => crowdLoop(3)], ['song', songLoop], ['rain', () => rainLoop(2)]] as const)('the %s loop has no click at its seam', (_, loop) => {
    const b = loop(), typical = Math.max(...Array.from({ length: 500 }, (_, i) => Math.abs(b[i + 5001]! - b[i + 5000]!)));
    expect(Math.abs(b[0]! - b[b.length - 1]!)).toBeLessThan(typical * 2.5);
  });
  it('the echo of the bowl comes late, fades away and differs from ear to ear', () => {
    const sr = 8000, a = bowl(1.9, sr, 81), b = bowl(1.9, sr, 86), power = (x: Float32Array, from: number, to: number) => x.slice(from * sr, to * sr).reduce((n, v) => n + v * v, 0) / (to - from);
    expect(power(a, 0, 0.03)).toBe(0); expect(power(a, 0.1, 0.3)).toBeGreaterThan(power(a, 0.7, 0.9) * 8); expect(power(a, 0.7, 0.9)).toBeGreaterThan(power(a, 1.6, 1.8) * 4); expect(a[a.length - 1]).toBeCloseTo(0, 3); expect(a).not.toEqual(b);
  });
  it('never throws without WebAudio', () => { const a = new GameAudio(); expect(() => { a.unlock(); a.play('kick'); a.setTension(1); a.setSlow(true); a.sing(1); a.hush(true); a.setRain(true); a.rest(true); a.suspend(); }).not.toThrow(); });
});
