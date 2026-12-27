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

});
