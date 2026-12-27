import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import type { KickRecord } from '../core/types';
import { DEFAULTS, sanitize, Storage } from './db';

const kick = (o: Partial<KickRecord> = {}): KickRecord => ({ at: 1, mode: 'shooter', role: 'shooter', difficulty: 'pro', opponentId: 'a', success: true, outcome: 'goal', target: { x: 1, y: 1 }, crossing: null, speed: 20, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.1, reactionMs: null, timingErrorMs: 5, decisions: [], ...o });
afterEach(() => vi.unstubAllGlobals());

it('keeps kicks and settings across sessions', async () => {
  const a = await Storage.open('t1'); await a.addKick(kick()); await a.addKick(kick({ success: false })); await a.saveSettings({ ...DEFAULTS, foot: 'left', master: 0.2 }); a.close();
  const b = await Storage.open('t1'); expect(b.persistent).toBe(true); expect(b.all()).toHaveLength(2); expect(await b.loadSettings()).toMatchObject({ foot: 'left', master: 0.2 });
  await b.clearKicks(); expect(b.all()).toHaveLength(0); expect((await b.loadSettings()).foot).toBe('left'); b.close();
  const c = await Storage.open('t1'); expect(c.all()).toHaveLength(0); c.close();
});
it('skips damaged rows', async () => {
  const a = await Storage.open('t2'); await a.addKick(kick()); a.close();
  const d = await openDB('t2', 1); await d.add('kicks', { junk: true }); d.close();
  const b = await Storage.open('t2'); expect(b.all()).toHaveLength(1); b.close();
});
it('works in memory when IndexedDB is missing', async () => {
  vi.stubGlobal('indexedDB', undefined);
  const s = await Storage.open('t3'); expect(s.persistent).toBe(false); await s.addKick(kick()); await s.saveSettings({ ...DEFAULTS, crowd: 0 });
  expect(s.all()).toHaveLength(1); expect((await s.loadSettings()).crowd).toBe(0);
});
it('repairs any settings value', () => {
  expect(sanitize(null)).toEqual(DEFAULTS);
  expect(sanitize({ master: 9, crowd: 'x', quality: 'ultra', foot: 'left', sensitivity: -3 })).toEqual({ ...DEFAULTS, master: 1, foot: 'left', sensitivity: 0.5 });
});
it('keeps a short solo series preference on the next launch',async()=>{
  const a=await Storage.open('solo-length');await a.saveSettings({...DEFAULTS,soloLength:3});a.close();
  const b=await Storage.open('solo-length');expect((await b.loadSettings()).soloLength).toBe(3);b.close();
});
