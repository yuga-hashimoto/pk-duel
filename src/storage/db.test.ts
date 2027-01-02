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

it('waits for pending history and settings writes before allowing a graphics restart', async () => {
  const a = await Storage.open('restart1');
  const writing = a.addKick(kick());
  const previous = a.saveSettings({...DEFAULTS,quality:'high'});
  expect(await a.flushForRestart({...DEFAULTS,quality:'low'})).toBe(true);
  await Promise.all([writing,previous]);a.close();
  const b = await Storage.open('restart1');
  expect(b.all()).toHaveLength(1);
  expect((await b.loadSettings()).quality).toBe('low');
  b.close();
});
it('never reloads a session whose history exists only in memory', async () => {
  vi.stubGlobal('indexedDB',undefined);
  const s = await Storage.open('restart2');await s.addKick(kick());
  expect(await s.flushForRestart({...DEFAULTS,quality:'low'})).toBe(false);
  expect(s.all()).toHaveLength(1);
});
it('blocks a restart even if IndexedDB was open but an earlier write failed', async () => {
  const a = await Storage.open('restart3');a.close();
  await a.addKick(kick());
  expect(await a.flushForRestart({...DEFAULTS,quality:'low'})).toBe(false);
  expect(a.all()).toHaveLength(1);
});
it('remembers a previous failed write even when a later settings write can succeed',async()=>{
  const a=await Storage.open('restart4');
  await a.save('uncloneable',()=>undefined);
  await a.saveSettings({...DEFAULTS,quality:'low'});
  expect(a.persistent).toBe(true);
  expect((await a.loadSettings()).quality).toBe('low');
  expect(await a.flushForRestart({...DEFAULTS,quality:'low'})).toBe(false);
  a.close();
});
it('keeps a short solo series preference on the next launch',async()=>{
  const a=await Storage.open('solo-length');await a.saveSettings({...DEFAULTS,soloLength:3});a.close();
  const b=await Storage.open('solo-length');expect((await b.loadSettings()).soloLength).toBe(3);b.close();
});

it('ignores invalid record dimensions without deleting the stored rows or dropping older optional fields',async()=>{
  const a=await Storage.open('record-dimensions');await a.addKick(kick());a.close();
  const raw=await openDB('record-dimensions',1);
  await raw.add('kicks',{...kick(),difficulty:'unknown'});
  await raw.add('kicks',{...kick(),mode:'ranked'});
  await raw.add('kicks',{...kick(),at:Infinity});
  await raw.add('kicks',{...kick(),role:'keeper'});
  raw.close();
  const b=await Storage.open('record-dimensions');expect(b.all()).toEqual([kick()]);b.close();
  const check=await openDB('record-dimensions',1);
  expect(await check.count('kicks')).toBe(5);check.close();
});

it('retains bounded drill records independently of match history and manual settings',async()=>{
  const a=await Storage.open('practice-records');
  const practiceRecords=[{key:'[1,"keeper","aoi","mizuno","pro",0.75,"shooter",false,0,null,null,false,"right","auto"]',best:4}];
  await a.saveSettings({...DEFAULTS,practiceRecords});await a.addKick(kick());a.close();
  const b=await Storage.open('practice-records');
  expect((await b.loadSettings()).practiceRecords).toEqual(practiceRecords);
  expect((await b.loadSettings()).practice).toEqual(DEFAULTS.practice);
  await b.clearKicks();
  expect((await b.loadSettings()).practiceRecords).toEqual(practiceRecords);
  b.close();
});

it('keeps the most recent in-memory value when a later IndexedDB write fails',async()=>{
  const a=await Storage.open('failed-latest-value');
  await a.save('draft',{value:'old'});
  const newValue={value:'new',uncloneable:()=>undefined};
  await a.save('draft',newValue);
  expect(await a.load('draft')).toBe(newValue);
  a.close();
});
it('notifies the UI once if an open database stops reliably saving',async()=>{
  const a=await Storage.open('durability-lost'),warn=vi.fn();
  a.onDurabilityLost=warn;
  expect(a.durable).toBe(true);
  await a.save('first',()=>undefined);
  expect(a.persistent).toBe(true);
  expect(a.durable).toBe(false);
  expect(warn).toHaveBeenCalledTimes(1);
  await a.save('second',()=>undefined);
  await a.saveSettings({...DEFAULTS,quality:'low'});
  expect(warn).toHaveBeenCalledTimes(1);
  expect(a.durable).toBe(false);
  expect((await a.loadSettings()).quality).toBe('low');
  expect(await a.flushForRestart({...DEFAULTS,quality:'low'})).toBe(false);
  a.close();
});

it('reports a failed deletion truthfully, preserving existing records in memory and on disk',async()=>{
  const a=await Storage.open('clear-failure');await a.addKick(kick());a.close();
  expect(await a.clearKicks()).toBe(false);expect(a.all()).toHaveLength(1);
  const b=await Storage.open('clear-failure');expect(b.all()).toHaveLength(1);b.close();
});
it('does not erase a new kick queued after the deletion transaction',async()=>{
  const a=await Storage.open('clear-order');await a.addKick(kick({at:1}));
  const deleting=a.clearKicks(),added=a.addKick(kick({at:2}));
  expect(await deleting).toBe(true);await added;
  expect(a.all().map(k=>k.at)).toEqual([2]);a.close();
  const b=await Storage.open('clear-order');expect(b.all().map(k=>k.at)).toEqual([2]);b.close();
});

it('restores only whole completed five-cross header personal bests',async()=>{
  for(const invalid of [undefined,null,NaN,Infinity,-1,6,2.5,'4',true,{}]){
    expect(sanitize({headerTargetBest:invalid}).headerTargetBest).toBeNull();
  }
  expect(sanitize({headerTargetBest:0}).headerTargetBest).toBe(0);
  expect(sanitize({headerTargetBest:5}).headerTargetBest).toBe(5);
  const a=await Storage.open('header-target-best');
  await a.saveSettings({...DEFAULTS,headerTargetBest:3});a.close();
  const b=await Storage.open('header-target-best');
  expect((await b.loadSettings()).headerTargetBest).toBe(3);
  expect((await b.loadSettings()).practiceRecords).toEqual(DEFAULTS.practiceRecords);
  expect(b.all()).toEqual([]);b.close();
});

it('retains independent completed FK and guarded-cross bests without inventing older records',async()=>{
  expect(sanitize({headerTargetBest:3})).toMatchObject({headerTargetBest:3,freeKickBest:null,guardedCrossBest:null});
  for(const bad of [undefined,null,NaN,Infinity,-1,1.5,6,'3',{}]){
    expect(sanitize({freeKickBest:bad,guardedCrossBest:bad,cornerBest:bad})).toMatchObject({freeKickBest:null,guardedCrossBest:null,cornerBest:null});
  }
  const a=await Storage.open('new-challenge-bests');
  await a.saveSettings({...DEFAULTS,headerTargetBest:3,freeKickBest:0,guardedCrossBest:5,cornerBest:4});a.close();
  const b=await Storage.open('new-challenge-bests');
  expect(await b.loadSettings()).toEqual({...DEFAULTS,headerTargetBest:3,freeKickBest:0,guardedCrossBest:5,cornerBest:4});
  expect(b.all()).toHaveLength(0);b.close();
});

it('keeps a separate validated best for completed volley challenges across old data and reload',async()=>{
  expect(sanitize({guardedCrossBest:4})).toMatchObject({guardedCrossBest:4,volleyCrossBest:null});
  for(const v of [undefined,null,NaN,Infinity,-1,1.5,6,'3',{}])expect(sanitize({volleyCrossBest:v}).volleyCrossBest).toBeNull();
  expect(sanitize({volleyCrossBest:0}).volleyCrossBest).toBe(0);
  const a=await Storage.open('volley-cross-best');await a.saveSettings({...DEFAULTS,guardedCrossBest:1,volleyCrossBest:5});a.close();
  const b=await Storage.open('volley-cross-best');expect(await b.loadSettings()).toMatchObject({guardedCrossBest:1,volleyCrossBest:5});expect(b.all()).toHaveLength(0);b.close();
});
