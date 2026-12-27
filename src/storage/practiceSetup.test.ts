import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DEFAULTS, sanitize, Storage } from './db';
import { DEFAULT_PRACTICE, sanitizePractice } from './practiceSetup';

describe('manual practice preferences', () => {
  it('uses the old difficulty for an existing player, without changing match settings', () => {
    const s = sanitize({ difficulty: 'world', foot: 'left' });
    expect(s.difficulty).toBe('world');
    expect(s.practice).toEqual({ ...DEFAULT_PRACTICE, difficulty: 'world' });
    expect(s.foot).toBe('left');
    expect(sanitize(null).practice).toEqual(DEFAULT_PRACTICE);
  });
  it('repairs invalid values and rejects opponents of the wrong role', () => {
    expect(sanitizePractice({
      role: 'duel', speed: .3, marks: true, feints: 'maybe', technique: 'unknown',
      runUp: 'unknown', difficulty: 'ultra', opponents: { shooter: 'aoi', keeper: 'mizuno' },
    }, 'pro')).toEqual({ ...DEFAULT_PRACTICE, difficulty: 'pro' });
    expect(sanitizePractice(42, 'amateur')).toEqual(DEFAULT_PRACTICE);
  });
  it('defaults to free shooting and validates a fixed goal area without dropping zone zero', () => {
    expect(sanitizePractice({},'pro').targetZone).toBe('free');
    expect(sanitizePractice({targetZone:0},'pro').targetZone).toBe(0);
    expect(sanitizePractice({targetZone:5},'pro').targetZone).toBe(5);
    expect(sanitizePractice({targetZone:'tour'},'pro').targetZone).toBe('tour');
    expect(sanitizePractice({targetZone:6},'pro').targetZone).toBe('free');
    expect(sanitizePractice({targetZone:'0'},'pro').targetZone).toBe('free');
  });
  it('defaults to saves and validates an optional direction-read objective', () => {
    expect(sanitizePractice({},'pro').keeperObjective).toBe('save');
    expect(sanitizePractice({keeperObjective:'read'},'pro').keeperObjective).toBe('read');
    expect(sanitizePractice({keeperObjective:'unknown'},'pro').keeperObjective).toBe('save');
  });
  it('remembers a complete started drill across database sessions without changing normal match difficulty or records', async () => {
    const practice = { ...DEFAULT_PRACTICE, role: 'keeper', speed: .5, marks: 'off', feints: 'on', technique: 'curl', runUp: 'hop', targetZone: 3, keeperObjective: 'read', difficulty: 'beginner', opponents: { shooter: 'brandt', keeper: 'okoro' } } as const;
    const a = await Storage.open('practice-prefs-v1');
    await a.saveSettings({ ...DEFAULTS, difficulty: 'legend', practice }); a.close();
    const b = await Storage.open('practice-prefs-v1');
    const saved = await b.loadSettings();
    expect(saved.practice).toEqual(practice);
    expect(saved.difficulty).toBe('legend');
    expect(b.all()).toHaveLength(0); b.close();
  });
});

describe('saved practice presets',()=>{
  it('keeps three independent slots and rejects malformed slots without silently creating drills',()=>{
    const setup={...DEFAULT_PRACTICE,role:'shooter',targetZone:'tour',difficulty:'pro'} as const;
    expect(sanitize(null).practicePresets).toEqual([null,null,null]);
    expect(sanitize({practicePresets:[setup,7,{role:'duel'},setup]}).practicePresets).toEqual([setup,null,null]);
    expect(sanitize({practicePresets:[{role:'keeper',speed:12,opponents:{shooter:'aoi',keeper:'mizuno'}}]}).practicePresets[0]).toEqual(DEFAULT_PRACTICE);
  });
  it('persists slots separately from last played drill and normal match difficulty',async()=>{
    const preset={...DEFAULT_PRACTICE,role:'shooter',targetZone:0,speed:.5,difficulty:'pro',opponents:{shooter:'brandt',keeper:'okoro'}} as const;
    const a=await Storage.open('practice-preset-slots-v1');
    await a.saveSettings({...DEFAULTS,difficulty:'legend',practicePresets:[null,preset,null]});a.close();
    const b=await Storage.open('practice-preset-slots-v1');const s=await b.loadSettings();
    expect(s.practicePresets).toEqual([null,preset,null]);expect(s.practice).toEqual(DEFAULT_PRACTICE);expect(s.difficulty).toBe('legend');expect(b.all()).toHaveLength(0);b.close();
  });
});

it('restores finite practice lengths and defaults legacy or invalid settings to unlimited',()=>{
  const prior={...DEFAULT_PRACTICE};
  expect(sanitizePractice({},'pro').length).toBe(0);
  expect(sanitizePractice({length:5},'pro').length).toBe(5);
  expect(sanitizePractice({length:10},'pro').length).toBe(10);
  expect(sanitizePractice({length:6},'pro').length).toBe(0);
  expect(sanitize({practice:{...prior,length:undefined},practiceStarted:true}).practiceStarted).toBe(true);
  expect(sanitize({practice:{...prior,length:6},practiceStarted:true}).practiceStarted).toBe(false);
});

it('persists a manual keeper bait drill and accepts it in a preset without changing match difficulty',async()=>{
  const bait={...DEFAULT_PRACTICE,keeperObjective:'bait',length:5,difficulty:'world'} as const;
  expect(sanitizePractice(bait,'pro')).toEqual(bait);
  const a=await Storage.open('practice-bait-v1');await a.saveSettings({...DEFAULTS,difficulty:'pro',practice:bait,practiceStarted:true,practicePresets:[bait,null,null]});a.close();
  const b=await Storage.open('practice-bait-v1'),s=await b.loadSettings();
  expect(s.practice).toEqual(bait);expect(s.practiceStarted).toBe(true);expect(s.practicePresets[0]).toEqual(bait);expect(s.difficulty).toBe('pro');b.close();
});
