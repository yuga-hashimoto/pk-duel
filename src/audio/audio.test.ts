import { describe, expect, it } from 'vitest';
import { crowdLoop, GameAudio, SOUNDS } from './audio';

describe('synthesised sounds', () => {
  it.each(Object.keys(SOUNDS) as (keyof typeof SOUNDS)[])('%s is audible, clean and ends silent', (n) => {
    const b = SOUNDS[n](); let peak = 0;
    for (const v of b) { expect(Number.isFinite(v)).toBe(true); peak = Math.max(peak, Math.abs(v)); }
    expect(peak).toBeGreaterThan(0.2); expect(peak).toBeLessThanOrEqual(1); expect(Math.abs(b[b.length - 1]!)).toBeLessThan(0.001);
  });
  it('the crowd loop has no click at its seam', () => {
    const b = crowdLoop(3), typical = Math.max(...Array.from({ length: 500 }, (_, i) => Math.abs(b[i + 5001]! - b[i + 5000]!)));
    expect(Math.abs(b[0]! - b[b.length - 1]!)).toBeLessThan(typical * 2.5);
  });
  it('never throws without WebAudio', () => { const a = new GameAudio(); expect(() => { a.unlock(); a.play('kick'); a.setTension(1); a.setSlow(true); a.suspend(); }).not.toThrow(); });
});
