// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGame, type ReviewedKick } from '../app/store';
import type { GameController } from '../app/controller';
import { Ctl } from './hooks';
import { ResultActions } from './ResultActions';

const kick = (p: Partial<ReviewedKick> = {}): ReviewedKick => ({
  at: 0, mode: 'shootout', role: 'shooter', difficulty: 'amateur', opponentId: 'aoi',
  outcome: 'saved', success: false, target: { x: 0, y: 1 }, crossing: { x: 0, y: 1 },
  speed: 18, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.3,
  reactionMs: null, timingErrorMs: null, decisions: [], reason: 'tooCentral', ...p,
});
describe('post-match practice recommendation', () => {
  let host: HTMLDivElement, root: Root;
  const practiceFromResult = vi.fn();
  const ctl = { practiceFromResult } as unknown as GameController;
  const render = (kicks?: ReviewedKick[]) => act(() => root.render(<Ctl.Provider value={ctl}><ResultActions kicks={kicks} score={{ you: [false], them: [true], cpu: !!kicks }} /></Ctl.Provider>));
  const coach = () => host.querySelector('.res-coach');
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.clearAllMocks();
    useGame.getState().set({ lang: 'ja' });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
  it('highlights the most frequent player-controlled mistake and retries the latest relevant setup', () => {
    render([kick(), kick({ role: 'keeper', outcome: 'goal', reason: 'wrongWay' }), kick(), kick({ success: true, outcome: 'goal', reason: 'calmFinish' })]);
    expect(coach()?.textContent).toContain('3本目');
    expect(coach()?.textContent).toContain('コースが甘かった');
    expect(coach()?.textContent).toContain('2×');
    act(() => coach()!.querySelector('button')!.click());
    expect(practiceFromResult).toHaveBeenCalledWith(2);
  });
  it('chooses the most recent actionable mistake on a tie, including a keeper mistake', () => {
    render([kick(), kick({ role: 'keeper', outcome: 'goal', reason: 'tooLate' })]);
    expect(coach()?.textContent).toContain('2本目');
    expect(coach()?.textContent).toContain('あと少し早く');
    act(() => coach()!.querySelector('button')!.click());
    expect(practiceFromResult).toHaveBeenCalledWith(1);
  });
  it('does not blame the player for an opponent missing, a success, or an unexplained kick', () => {
    render([kick({ role: 'keeper', outcome: 'miss', reason: 'theyMissed' }), kick({ success: true, outcome: 'goal', reason: 'calmFinish' }), kick({ reason: null })]);
    expect(coach()).toBeNull();
    expect(host.querySelector('.res-actions button')).not.toBeNull();
  });
  it('offers score sharing for a completed daily attempt without an opponent score',()=>{
    act(()=>root.render(<Ctl.Provider value={ctl}><ResultActions daily={{date:'2026-12-27',challenge:'Daily PK challenge',role:'Shooter',metric:'Goals',score:1,kicks:[true,false,false,false,false]}}/></Ctl.Provider>));
    expect(host.querySelector('.res-actions button')?.textContent??'').toContain('共有');
    expect(coach()).toBeNull();
  });
  it('does not offer local practice when no local match setups exist', () => {
    render();
    expect(coach()).toBeNull();
    expect(host.querySelector('.res-actions button')?.textContent).toContain('共有');
  });
  it('identifies each real rival and opens only that opponent’s scouting card beside the exact retry',()=>{
    render([kick({opponentId:'brandt'}),kick({role:'keeper',opponentId:'vega',outcome:'goal',reason:'wrongWay'}),kick({opponentId:'unknown-legacy'})]);
    act(()=>host.querySelector<HTMLButtonElement>('.res-actions > div > button')!.click());
    const rows=host.querySelectorAll<HTMLLIElement>('.res-review > li');
    expect(rows).toHaveLength(3);
    expect(rows[0]?.querySelector('[data-review-opponent]')?.getAttribute('data-review-opponent')).toBe('brandt');
    expect(rows[1]?.querySelector('[data-review-opponent]')?.getAttribute('data-review-opponent')).toBe('vega');
    expect(rows[2]?.querySelector('.review-scout')).toBeNull();
    act(()=>rows[1]!.querySelector<HTMLButtonElement>('.review-scout')!.click());
    expect(rows[1]!.querySelector('.opponent-scout')?.getAttribute('data-opponent-id')).toBe('vega');
    expect(rows[0]!.querySelector('.opponent-scout')).toBeNull();
    act(()=>rows[0]!.querySelector<HTMLButtonElement>('.review-scout')!.click());
    expect(rows[0]!.querySelector('.opponent-scout')?.getAttribute('data-opponent-id')).toBe('brandt');
    expect(rows[1]!.querySelector('.opponent-scout')).toBeNull();
    act(()=>rows[0]!.querySelector<HTMLButtonElement>('.review-retry')!.click());
    expect(practiceFromResult).toHaveBeenCalledWith(0);
  });

  it('labels automatic fallback kicks as no release, but preserves actual and legacy recorded techniques',()=>{
    act(()=>useGame.getState().set({lang:'en'}));
    render([kick({technique:'inside',releaseGrade:'none',outcome:'miss'}),kick({technique:'inside',releaseGrade:'within',timingErrorMs:0}),kick({role:'keeper',technique:'inside'})]);
    act(()=>host.querySelector<HTMLButtonElement>('.res-actions > div > button')!.click());
    const rows=[...host.querySelectorAll('.res-review > li')];
    expect(rows[0]?.querySelector('small')?.textContent).toContain('No release recorded');
    expect(rows[0]?.querySelector('small')?.textContent).not.toContain('Side-foot');
    expect(rows[1]?.querySelector('small')?.textContent).toContain('Side-foot');
    expect(rows[2]?.querySelector('small')?.textContent).toContain('Side-foot');
  });

  it('shows the actual shot course for one reviewed kick at a time and preserves the retry target',()=>{
    render([kick({opponentId:'brandt',target:{x:1,y:1},crossing:{x:2,y:1},timingErrorMs:10}),
      kick({role:'keeper',opponentId:'vega',target:{x:2,y:1},crossing:null,keeperTarget:{x:-1,y:.5}})]);
    act(()=>host.querySelector<HTMLButtonElement>('.res-actions > div > button')!.click());
    const rows=host.querySelectorAll<HTMLLIElement>('.res-review > li');
    expect(rows[0]!.querySelector('.course-pitch')).toBeNull();
    act(()=>rows[0]!.querySelector<HTMLButtonElement>('.review-course')!.click());
    const first=rows[0]!.querySelector('.review-course-map')!;
    expect(first.querySelector('[data-kind="aim"]')?.getAttribute('transform')).toBe('translate(180 89)');
    expect(first.querySelector('[data-kind="crossing"]')?.getAttribute('transform')).toBe('translate(210 89)');
    expect(rows[1]!.querySelector('.review-course-map')).toBeNull();
    act(()=>rows[1]!.querySelector<HTMLButtonElement>('.review-course')!.click());
    expect(rows[0]!.querySelector('.review-course-map')).toBeNull();
    const second=rows[1]!.querySelector('.review-course-map')!;
    expect(second.querySelector('[data-kind="aim"]')?.getAttribute('transform')).toBe('translate(90 89)');
    expect(second.querySelector('.course-pitch [data-kind="crossing"]')).toBeNull();
    expect(second.querySelector('[data-kind="dive"]')?.getAttribute('transform')).toBe('translate(180 104)');
    act(()=>rows[1]!.querySelector<HTMLButtonElement>('.review-scout')!.click());
    expect(rows[1]!.querySelector('.review-course-map')).toBeNull();
    expect(rows[1]!.querySelector('.opponent-scout')).not.toBeNull();
    act(()=>rows[1]!.querySelector<HTMLButtonElement>('.review-retry')!.click());
    expect(practiceFromResult).toHaveBeenCalledWith(1);
  });

  it('offers share for a finished survival streak with no invented opposing score',()=>{
    act(()=>root.render(<Ctl.Provider value={ctl}><ResultActions survival={{challenge:'Clean-sheet streak challenge',role:'Goalkeeper',metric:'No-goal kicks',difficulty:'Pro',kicksLabel:'Kicks',score:2,attempts:3}}/></Ctl.Provider>));
    expect(host.querySelector('.res-actions button')?.textContent).toContain('共有');
    expect(host.querySelector('.res-actions button')?.getAttribute('aria-label')).toBe('結果を共有');
    expect(coach()).toBeNull();
  });

  it('filters missed shots and conceded goals without blaming an off-target keeper kick or renumbering retries',()=>{
    render([kick({opponentId:'brandt'}),kick({role:'keeper',opponentId:'vega',outcome:'miss',reason:'theyMissed'}),kick({role:'keeper',opponentId:'vega',outcome:'goal',reason:'wrongWay'}),kick({success:true,outcome:'goal',reason:'calmFinish'})]);
    act(()=>host.querySelector<HTMLButtonElement>('.res-actions > div > button')!.click());
    expect(host.querySelectorAll('.res-review > li')).toHaveLength(4);
    act(()=>host.querySelector<HTMLButtonElement>('.review-failures')!.click());
    const rows=[...host.querySelectorAll<HTMLLIElement>('.res-review > li')];
    expect(rows.map(r=>r.dataset.reviewIndex)).toEqual(['0','2']);
    expect(rows[1]?.textContent).toContain('3本目');
    act(()=>rows[1]!.querySelector<HTMLButtonElement>('.review-retry')!.click());
    expect(practiceFromResult).toHaveBeenCalledWith(2);
    act(()=>host.querySelector<HTMLButtonElement>('.review-all')!.click());expect(host.querySelectorAll('.res-review > li')).toHaveLength(4);
  });

});
