import { describe, expect, it } from 'vitest';
import { pickAmbience } from './ambience';

describe('the weather of a match', () => {
  it('left to chance, it never rains', () => {
    const seen = new Set(Array.from({ length: 100 }, (_, i) => pickAmbience('auto', i / 100)));
    expect([...seen].sort()).toEqual(['day', 'dusk', 'night']);
  });
  it('rains when the player asks for rain', () => { expect(pickAmbience('rain', 0.1)).toBe('rain'); });
});
