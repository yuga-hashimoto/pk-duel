// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {useClub} from '../app/club';
import {membersOf} from '../core/cards';
import { useGame } from '../app/store';
import type { GameController } from '../app/controller';
import type { KickRecord } from '../core/types';
import { DEFAULTS } from '../storage/db';
import { Ctl } from './hooks';
import { Stats } from './Reports';

const kick = (p: Partial<KickRecord> = {}): KickRecord => ({
  at: 0, mode: 'shootout', role: 'keeper', difficulty: 'amateur', opponentId: 'aoi', success: false,
  outcome: 'goal', target: { x: 2, y: 1 }, crossing: { x: 2, y: 1 }, speed: 18,
  keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.3, reactionMs: null,
  timingErrorMs: null, decisions: [], technique: 'instep', ...p,
});
const shots = (n: number, p: Partial<KickRecord> = {}) => Array.from({ length: n }, () => kick(p));
const saved = { success: true, outcome: 'saved' } as const;

describe('personal keeper drill from the stats screen', () => {
  let host: HTMLDivElement, root: Root;
  const startPractice = vi.fn();
  const ctl = { startPractice } as unknown as GameController;
  const drill = () => host.querySelector<HTMLButtonElement>('.coach-drill');
  const record = (records: KickRecord[]) => act(() => useGame.getState().set({ records }));
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.clearAllMocks();
    useGame.getState().set({ screen: 'stats', statsRole:'shooter', lang: 'ja', settings: { ...DEFAULTS, difficulty: 'amateur' }, records: [] });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    act(() => root.render(<Ctl.Provider value={ctl}><Stats /></Ctl.Provider>));
    act(() => host.querySelectorAll<HTMLButtonElement>('.tabs button')[1]!.click());
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

  it('inspects actual recent goalkeeper records by difficulty without inventing a replay or modifying history',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    const records=[
      kick({...saved,difficulty:'pro',opponentId:'vega',reactionMs:155,target:{x:2,y:1},crossing:{x:2,y:1},keeperTarget:{x:2.2,y:1}}),
      kick({difficulty:'legend',outcome:'miss',opponentId:'old-unknown',crossing:null,keeperTarget:null,speed:0,reactionMs:-1}),
      kick({mode:'practice',outcome:'goal',difficulty:'pro'}),kick({role:'shooter',difficulty:'pro'}),
    ];
    record(records);
    const section=()=>host.querySelector('.recent-kick-history')!;
    expect(section().querySelectorAll('.recent [role=listitem]')).toHaveLength(2);
    expect(section().querySelector('.course-pitch')).toBeNull();
    act(()=>section().querySelector<HTMLButtonElement>('.recent-kick-toggle')!.click());
    expect(section().querySelector('.recent-kick-detail')?.textContent).toContain('2/2');
    expect(section().textContent).toContain('Legend');
    expect(section().querySelector('svg [data-kind=crossing]')).toBeNull();
    expect(section().querySelector('.recent-kick-rival')).toBeNull();
    expect(section().querySelector('.recent-kick-measurements')?.textContent??'').not.toMatch(/0 km\/h|Reaction -1/);
    act(()=>section().querySelector<HTMLButtonElement>('.recent-kick-prev')!.click());
    expect(section().querySelector('.recent-kick-detail')?.textContent).toContain('1/2');
    expect(section().textContent).toContain('Pro');
    expect(section().querySelector('.recent-kick-rival')?.getAttribute('data-opponent-card')).toBe('vega');
    expect(section().querySelector('svg [data-kind=crossing]')?.getAttribute('transform')).toBe('translate(90 89)');
    expect(section().querySelector('.recent-kick-measurements')?.textContent).toContain('155 ms');
    expect(section().querySelector('input[type=range]')?.getAttribute('aria-valuetext')).toContain('Kick 1');
    act(()=>host.querySelector<HTMLButtonElement>('.stats-difficulty-scope [data-scope=pro]')!.click());
    expect(section().querySelectorAll('.recent [role=listitem]')).toHaveLength(1);
    expect(section().querySelector('.course-pitch')).toBeNull();
    act(()=>section().querySelector<HTMLButtonElement>('.recent-kick-toggle')!.click());
    expect(section().querySelector('.recent-kick-detail')?.textContent).toContain('1/1');
    expect(section().querySelector('input[type=range]')).toBeNull();
    expect(useGame.getState().records).toEqual(records);
    expect(startPractice).not.toHaveBeenCalled();
  });

  it('shows no accepted release rather than the automatic Inside fallback in recent shooter records',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    act(()=>host.querySelectorAll<HTMLButtonElement>('.tabs button')[0]!.click());
    record([
      kick({role:'shooter',technique:'inside',releaseGrade:'within',timingErrorMs:0}),
      kick({role:'shooter',technique:'inside',releaseGrade:'none',timingErrorMs:null,outcome:'miss'}),
    ]);
    const history=host.querySelector('.recent-kick-history')!;
    act(()=>history.querySelector<HTMLButtonElement>('.recent-kick-toggle')!.click());
    const detail=()=>history.querySelector('.recent-kick-detail p.note')?.textContent;
    expect(detail()).toContain('No release recorded');
    expect(detail()).not.toContain('Side-foot');
    act(()=>history.querySelector<HTMLButtonElement>('.recent-kick-prev')!.click());
    expect(detail()).toContain('Side-foot');
    expect(detail()).not.toContain('No release recorded');
  });

  it('shows difficulty-specific success counts and the actual reaction sample denominator',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    record([kick({...saved,difficulty:'pro',reactionMs:100}),kick({difficulty:'pro',reactionMs:null}),kick({difficulty:'pro',reactionMs:-10}),
      kick({difficulty:'legend',reactionMs:300}),kick({mode:'practice',difficulty:'pro',reactionMs:1000}),kick({role:'shooter',difficulty:'pro',reactionMs:2000})]);
    const pro=host.querySelector<HTMLElement>('.difficulty-report [data-difficulty="pro"]')!;
    expect(pro.textContent).toContain('Saves 1/3');expect(pro.textContent).toContain('100ms');
    expect(pro.querySelector('[data-reaction-samples]')?.getAttribute('data-reaction-samples')).toBe('1');
    expect(host.querySelector('.difficulty-report [data-difficulty="legend"]')?.textContent).toContain('300ms');
    const empty=host.querySelector<HTMLElement>('.difficulty-report [data-difficulty="beginner"]')!;
    expect(empty.textContent).toContain('0/0');expect(empty.querySelector('[data-reaction-samples]')?.getAttribute('data-reaction-samples')).toBe('0');
  });

  it('shows goalkeeper on-target save rate and all-kick no-goal rate on their actual denominators',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    record([kick({...saved,difficulty:'pro'}),kick({difficulty:'pro'}),kick({outcome:'miss',difficulty:'pro'}),kick({outcome:'post',difficulty:'pro'}),kick({difficulty:'legend'})]);
    const card=()=>host.querySelector('.keeper-outcome-report')!;
    expect(card()).not.toBeNull();
    expect(card().querySelector('[data-keeper-stat="on-target"]')?.textContent).toContain('1/3');
    expect(card().querySelector('[data-keeper-stat="on-target"]')?.textContent).toContain('33%');
    expect(card().querySelector('[data-keeper-stat="no-goal"]')?.textContent).toContain('3/5');
    act(()=>host.querySelector<HTMLButtonElement>('.stats-difficulty-scope [data-scope="pro"]')!.click());
    expect(card().querySelector('[data-keeper-stat="on-target"]')?.textContent).toContain('1/2');
    expect(card().querySelector('[data-keeper-stat="on-target"]')?.textContent).toContain('50%');
    expect(card().querySelector('[data-keeper-stat="no-goal"]')?.textContent).toContain('3/4');
    expect(card().querySelector('[data-keeper-stat="no-goal"]')?.textContent).toContain('75%');
    record([kick({difficulty:'pro',outcome:'miss'}),kick({difficulty:'pro',outcome:'post'})]);
    expect(card().querySelector('[data-keeper-stat="on-target"]')?.textContent).toContain('0/0');
    expect(card().querySelector('[data-keeper-stat="on-target"]')?.textContent).toContain('–');
    expect(card().querySelector('[data-keeper-stat="no-goal"]')?.textContent).toContain('2/2');
  });

  it('mirrors keeper goal-map cells and strength labels to the view actually used by the player',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    record([...shots(3,{...saved,target:{x:2.5,y:.5},crossing:{x:2.5,y:.5}}),
      ...shots(3,{outcome:'goal',target:{x:-2.5,y:.5},crossing:{x:-2.5,y:.5}})]);
    const cells=host.querySelectorAll<HTMLButtonElement>('.goal [data-practice-zone]');
    expect(cells[3]?.getAttribute('aria-label')).toContain('low left 3/3');
    expect(cells[3]?.textContent).toContain('100%');
    expect(cells[5]?.getAttribute('aria-label')).toContain('low right 0/3');
    expect(host.querySelector('.verdict')?.textContent).toContain('Strong: low left');
    expect(host.querySelector('.verdict')?.textContent).toContain('Weak: low right');
    act(()=>cells[3]!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({human:'keeper',keeperZone:2,technique:'inside',returnToStats:true}));

  });

  it('offers a one-tap drill for a repeatedly conceded shot type at the selected difficulty', () => {
    record([...shots(4), kick(saved), ...shots(3, { technique: 'curl' }), ...shots(2, { ...saved, technique: 'curl' })]);
    expect(drill()?.textContent).toContain('強打');
    expect(drill()?.textContent).toContain('1/5');
    act(() => drill()!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({
      returnToStats:true, human: 'keeper', view: 'keeper', technique: 'instep', difficulty: 'amateur',
      scale: 0.75, marks: 'shooter', patch: { feintRate: 0, punish: 0, bait: 0 },
    }));
    expect(useGame.getState().records).toHaveLength(10);
  });
  it('offers targeted rival practice only after enough failures against that eligible CPU player',()=>{
    record(shots(4,{opponentId:'aoi'}));
    expect(host.querySelector('.rival-coach')).toBeNull();
    record(shots(5,{opponentId:'aoi'}));
    const rival=host.querySelector<HTMLButtonElement>('.rival-coach')!;
    expect(rival.dataset.rival).toBe('aoi');expect(rival.textContent).toContain('0/5');
    act(()=>rival.click());
    expect(startPractice).toHaveBeenLastCalledWith(expect.objectContaining({human:'keeper',shooter:'aoi',returnToStats:true,scale:.75}));
    expect(useGame.getState().records).toHaveLength(5);
  });
  it('does not diagnose a weakness without five on-target CPU attempts', () => {
    record([...shots(4), ...shots(5, { outcome: 'miss' }), ...shots(5, { outcome: 'post' }), ...shots(5, { role: 'shooter' }), ...shots(5, { mode: 'practice' }), ...shots(5, { mode: 'tutorial' }), ...shots(5, { mode: 'duel' }), ...shots(5, { difficulty: 'pro' })]);
    expect(drill()).toBeNull();
  });
  it('does not recommend old difficulties, stale form or a technique consistently saved', () => {
    record([...shots(10), ...shots(60, { ...saved, technique: 'curl' })]);
    expect(drill()).toBeNull();
    record([...shots(5, { ...saved }), ...shots(2, { technique: 'curl' })]);
    expect(drill()).toBeNull();
  });
  it('hides the keeper drill on the shooter tab', () => {
    record(shots(5));
    expect(drill()).not.toBeNull();
    act(() => host.querySelectorAll<HTMLButtonElement>('.tabs button')[0]!.click());
    expect(drill()).toBeNull();
  });
});

describe('personal shooter placement drill from the stats screen', () => {
  let host: HTMLDivElement, root: Root;
  const startPractice = vi.fn();
  const ctl = { startPractice } as unknown as GameController;
  const drill = () => host.querySelector<HTMLButtonElement>('.coach-drill');
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.clearAllMocks();
    useGame.getState().set({ screen:'stats',statsRole:'shooter',lang:'ja',settings:{...DEFAULTS,difficulty:'pro'},records:[] });
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    act(()=>root.render(<Ctl.Provider value={ctl}><Stats/></Ctl.Provider>));
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();});
  it('does not display an invented aim for old or unaccepted shooter inputs',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    const {timingErrorMs,...old}=kick({role:'shooter',mode:'shooter',opponentId:'brandt',target:{x:2,y:1},crossing:null,keeperTarget:null,speed:0});
    void timingErrorMs;
    const records=[old as KickRecord,kick({role:'shooter',mode:'shooter',opponentId:'brandt',timingErrorMs:0,releaseGrade:'none',crossing:null,keeperTarget:null})];
    act(()=>useGame.getState().set({records}));
    const history=host.querySelector('.recent-kick-history')!;
    act(()=>history.querySelector<HTMLButtonElement>('.recent-kick-toggle')!.click());
    expect(history.querySelector('svg [data-kind=aim]')).toBeNull();
    act(()=>history.querySelector<HTMLButtonElement>('.recent-kick-prev')!.click());
    expect(history.querySelector('svg [data-kind=aim]')).toBeNull();
    expect(history.querySelector('svg [data-kind=crossing]')).toBeNull();
    expect(useGame.getState().records).toEqual(records);
  });

  it('offers specific target practice and does not modify manual settings or history',()=>{
    const records=shots(5,{role:'shooter',difficulty:'pro',mode:'shooter',outcome:'saved',target:{x:2.3,y:2},timingErrorMs:0});
    act(()=>useGame.getState().set({records}));
    const before=useGame.getState().settings.practice;
    expect(drill()?.textContent).toContain('右上');
    expect(drill()?.textContent).toContain('0/5');
    act(()=>drill()!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({
      returnToStats:true,human:'shooter',view:'shooter',targetZone:5,difficulty:'pro',scale:.75,marks:'keeper',gaze:false,choose:true,
    }));
    expect(membersOf(useClub.getState().profile.squad)).not.toContain(startPractice.mock.lastCall?.[0].keeper);
    expect(useGame.getState().settings.practice).toEqual(before);
    expect(useGame.getState().records).toEqual(records);
    act(()=>host.querySelectorAll<HTMLButtonElement>('.tabs button')[1]!.click());
    expect(drill()).toBeNull();
  });
  it('filters goal maps and practice recommendations by selected report difficulty, without changing match settings',()=>{
    const records=[...shots(5,{role:'shooter',difficulty:'legend',mode:'shooter',outcome:'saved',target:{x:2.3,y:2},timingErrorMs:0}),
      ...shots(4,{role:'shooter',difficulty:'pro',mode:'shooter',outcome:'goal',success:true,target:{x:2.3,y:2},timingErrorMs:0})];
    act(()=>useGame.getState().set({records,lang:'en'}));
    const filter=()=>host.querySelector<HTMLElement>('.stats-difficulty-scope')!;
    expect(filter()).not.toBeNull();
    const choose=(key:string)=>act(()=>filter().querySelector<HTMLButtonElement>('[data-scope="'+key+'"]')!.click());
    const highRight=()=>host.querySelector<HTMLButtonElement>('.goal [data-practice-zone="5"]');
    expect(highRight()?.textContent).toContain('4/9');
    choose('legend');expect(highRight()?.textContent).toContain('0/5');
    expect(drill()?.textContent).toContain('0/5');
    act(()=>drill()!.click());
    expect(startPractice).toHaveBeenLastCalledWith(expect.objectContaining({difficulty:'legend',targetZone:5}));
    act(()=>highRight()!.click());
    expect(startPractice).toHaveBeenLastCalledWith(expect.objectContaining({difficulty:'legend',targetZone:5}));
    expect(host.querySelector('.difficulty-report [data-difficulty="pro"]')?.textContent).toContain('4/4');
    choose('beginner');expect(highRight()).toBeNull();
    expect(host.querySelector('.difficulty-report [data-difficulty="pro"]')?.textContent).toContain('4/4');
    choose('all');expect(highRight()?.textContent).toContain('4/9');
    expect(useGame.getState().settings.difficulty).toBe('pro');
    expect(useGame.getState().records).toEqual(records);
  });
  it('starts any visible goal-map area, including an unattempted one, without changing manual settings',()=>{
    const records=shots(1,{role:'shooter',difficulty:'pro',mode:'shooter',outcome:'saved',target:{x:2.3,y:2}});
    act(()=>useGame.getState().set({records}));
    const old=useGame.getState().settings.practice;
    const cells=host.querySelectorAll<HTMLButtonElement>('.goal [data-practice-zone]');
    expect([...cells].map(c=>c.dataset.practiceZone)).toEqual(['3','4','5','0','1','2']);
    expect(cells[3]!.textContent).toContain('0/0');
    act(()=>cells[3]!.click());
    expect(startPractice).toHaveBeenCalledWith(expect.objectContaining({returnToStats:true,human:'shooter',view:'shooter',targetZone:0,difficulty:'pro',scale:.75,choose:true,marks:'keeper'}));
    expect(useGame.getState().settings.practice).toEqual(old);
    expect(useGame.getState().records).toEqual(records);
    act(()=>useGame.getState().set({records:[...records,kick()]}));
    act(()=>host.querySelectorAll<HTMLButtonElement>('.tabs button')[1]!.click());
    expect(host.querySelectorAll('.goal [data-practice-zone]')).toHaveLength(6);
  });

});
