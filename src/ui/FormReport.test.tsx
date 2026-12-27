// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGame } from '../app/store';
import type { KickRecord } from '../core/types';
import { DEFAULTS } from '../storage/db';
import { FormReport } from './FormReport';

const sample = (success: boolean, extra: Partial<KickRecord> = {}): KickRecord => ({
  at: 0, mode: 'shooter', role: 'shooter', difficulty: 'pro', success, outcome: success ? 'goal' : 'saved',
  target: { x: 1, y: 1 }, crossing: null, speed: 25, keeperTarget: null, keeperCommitAt: null, shooterLockedAt: -0.3,
  reactionMs: null, timingErrorMs: null, decisions: [], opponentId: 'aoi', ...extra,
});
const row = (n: number, successes: number, extra: Partial<KickRecord> = {}) => Array.from({length:n}, (_,i) => sample(i < successes, extra));
describe('recent form report', () => {
  let root: Root, host: HTMLDivElement;
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    useGame.getState().set({ lang:'en', settings:{...DEFAULTS, difficulty:'pro'}, records:[] });
    host=document.createElement('div'); document.body.append(host); root=createRoot(host);
  });
  afterEach(() => { act(()=>root.unmount());host.remove();vi.unstubAllGlobals(); });
  const render = (role: 'shooter'|'keeper',records: KickRecord[]) => {
    useGame.getState().set({records}); act(()=>root.render(<FormReport role={role} />));
  };
  it('compares ten against ten for the selected difficulty and shows counts', () => {
    render('shooter',[...row(10,2),...row(10,8),...row(4,1,{difficulty:'amateur'})]);
    expect(host.querySelector('.form-delta')?.textContent).toBe('20% → 80%');
    expect([...host.querySelectorAll('.form-col small')].map(e=>e.textContent)).toEqual(['2/10','8/10']);
    act(()=>[...host.querySelectorAll<HTMLButtonElement>('.form-levels button')].find(b=>b.textContent==='Amateur')!.click());
    expect(host.querySelector('.form-delta')).toBeNull();
    expect(host.textContent).toContain('Compare after 20 attempts: 4/20');
    expect([...host.querySelectorAll('.form-col small')].map(e=>e.textContent)).toEqual(['–','1/4']);
  });
  it('defaults to a difficulty with recorded comparable attempts', () => {
    render('keeper',row(3,2,{difficulty:'world',role:'keeper',mode:'keeper',outcome:'saved'}));
    expect(host.querySelector('[aria-pressed=true]')?.textContent).toBe('World class');
    expect(host.textContent).toContain('Goalkeeper: saves and goals conceded only');
  });
  it('does not show a misleading comparison for online or tutorial-only data', () => {
    render('shooter',[...row(20,20,{mode:'duel'}),...row(20,20,{mode:'tutorial'})]);
    expect(host.querySelector('.recent-form')).toBeNull();
  });
  it('ignores an unrecognized latest difficulty and selects real comparable history',()=>{
    render('shooter',[...row(3,2,{difficulty:'world'}),sample(false,{difficulty:'legacy' as KickRecord['difficulty']})]);
    expect(host.querySelector('[aria-pressed=true]')?.textContent).toBe('World class');
    expect(host.textContent).toContain('2/3');
  });
  it('does not crash on history with no recognized comparable difficulty',()=>{
    render('shooter',row(10,5,{difficulty:'legacy' as KickRecord['difficulty']}));
    expect(host.querySelector('.recent-form')).toBeNull();
  });

  it('offers one explicit five-kick challenge only after two strong samples, without changing the saved difficulty',()=>{
    const onTry=vi.fn();useGame.getState().set({records:[...row(10,8),...row(10,9)]});
    act(()=>root.render(<FormReport role="shooter" onTry={onTry}/>));
    const button=host.querySelector<HTMLButtonElement>('.form-difficulty-try')!;
    expect(button).not.toBeNull();expect(button.textContent).toContain('World class');
    act(()=>button.click());expect(onTry).toHaveBeenCalledWith('world');
    expect(useGame.getState().settings.difficulty).toBe('pro');
    act(()=>useGame.getState().set({records:[...row(10,4),...row(10,8)]}));
    expect(host.querySelector('.form-difficulty-try')).toBeNull();
  });

});
