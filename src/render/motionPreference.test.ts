import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, sanitize, Storage } from '../storage/db';
import { cameraShakeEnabled, reducedMotionQuery } from './motionPreference';

afterEach(() => vi.unstubAllGlobals());

describe('motion sensitivity', () => {
  it('tracks the device only in auto mode and honours explicit choices', () => {
    expect(cameraShakeEnabled('auto', true)).toBe(false);
    expect(cameraShakeEnabled('auto', false)).toBe(true);
    expect(cameraShakeEnabled(true, true)).toBe(true);
    expect(cameraShakeEnabled(true, false)).toBe(true);
    expect(cameraShakeEnabled(false, false)).toBe(false);
    expect(cameraShakeEnabled(false, true)).toBe(false);
  });
  it('starts new or damaged preferences in auto without replacing older explicit choices', () => {
    expect(sanitize(null).shake).toBe('auto');
    expect(sanitize({ shake: 'wrong' }).shake).toBe('auto');
    expect(sanitize({ shake: true }).shake).toBe(true);
    expect(sanitize({ shake: false }).shake).toBe(false);
    expect(sanitize({ shake: 'auto' }).shake).toBe('auto');
  });
  it('keeps a live media query reference and falls back safely without matchMedia', () => {
    const live = { matches: true };
    vi.stubGlobal('matchMedia', vi.fn(() => live));
    const q = reducedMotionQuery();
    expect(q?.matches).toBe(true);
    live.matches = false;
    expect(q?.matches).toBe(false);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    vi.stubGlobal('matchMedia', undefined);
    expect(reducedMotionQuery()).toBeNull();
    vi.stubGlobal('matchMedia', () => { throw new Error('unavailable'); });
    expect(reducedMotionQuery()).toBeNull();
  });
  it('restores manual preferences and returning to auto across sessions', async () => {
    const a = await Storage.open('camera-motion-pref');
    expect((await a.loadSettings()).shake).toBe('auto');
    await a.saveSettings({ ...DEFAULTS, shake: true }); a.close();
    const b = await Storage.open('camera-motion-pref');
    expect((await b.loadSettings()).shake).toBe(true);
    await b.saveSettings({ ...DEFAULTS, shake: 'auto' }); b.close();
    const c = await Storage.open('camera-motion-pref');
    expect((await c.loadSettings()).shake).toBe('auto'); c.close();
  });
});
