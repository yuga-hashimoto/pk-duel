// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {Ranking} from './Ranking';
import {Ctl} from './hooks';
import {useClub,NEWCOMER} from '../app/club';
import {useGame} from '../app/store';
import type {GameController} from '../app/controller';
import type {Ranking as Table} from '../core/account';

const rows=Array.from({length:45},(_,i)=>({rank:i+1,id:i===39?'me':'cpu'+i,name:i===39?'My team':'Opponent '+i,avatar:'',rating:1800-i,keeper:'mizuno',ace:'sato',wins:1,losses:0,me:i===39,cpu:i!==39}));
const unrankedAi=Array.from({length:45},(_,i)=>({id:'unplayed'+i,name:'Unplayed team '+i,avatar:'',rating:1820-i,keeper:'mizuno',ace:'sato'}));
const table:Table={season:'2026-12',ends:Date.parse('2027-01-01T00:00:00Z'),rows,mine:40,players:45,cpuTeams:44,unrankedAi};
describe('season ranking home',()=>{
  let host:HTMLDivElement,root:Root;
  const ranking=vi.fn<()=>Promise<Table>>(),weekly=vi.fn();
  const ctl={club:{ranking,weekly}} as unknown as GameController;
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
    ranking.mockReset();weekly.mockClear();useClub.getState().set({net:'online',profile:{...NEWCOMER,id:'me',name:'My team'}});
    useGame.getState().set({lang:'en',screen:'ranking'});host=document.createElement('div');document.body.append(host);root=createRoot(host);
  });
  afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals();useClub.getState().set({net:'idle',profile:NEWCOMER});});
  const render=()=>act(async()=>root.render(<Ctl.Provider value={ctl}><Ranking/></Ctl.Provider>));
  const rankingRows=()=>host.querySelectorAll('.table > li');
  it('prioritizes the season leaderboard, leaves CPU entries unmarked and keeps the own rank visible without loading them all',async()=>{
    ranking.mockResolvedValue(table);await render();
    expect(host.textContent).not.toContain('Weekly PK challenge');
    expect(weekly).not.toHaveBeenCalled();
    expect(host.querySelector('.standing')?.textContent).not.toMatch(/AI|CPU/);
    expect(host.querySelector('.table')?.textContent).not.toMatch(/AI|CPU/);
    expect(host.querySelector('.table li[data-cpu=true] button')).toBeNull();
    expect(host.textContent).not.toContain('AI');
    expect(rankingRows().length).toBeLessThan(table.rows.length);
    expect(host.querySelector('.table li[data-me=true]')?.textContent).toContain('40');
    expect(host.querySelectorAll('.table li[data-me=true]')).toHaveLength(1);
    const more=host.querySelector<HTMLButtonElement>('.ranking-more')!;
    await act(async()=>more.click());expect(rankingRows()).toHaveLength(45);
    expect(host.querySelectorAll('.table li[data-me=true]')).toHaveLength(1);
  });
  it('lists unplayed CPU teams separately with starting rating instead of rank or fake wins',async()=>{
    ranking.mockResolvedValue({...table,rows:[],mine:null,players:0,cpuTeams:0});await render();
    expect(host.querySelectorAll('.table li')).toHaveLength(0);
    const details=host.querySelector<HTMLDetailsElement>('.ranking-ai-candidates')!;
    expect(details.open).toBe(false);expect(details.querySelector('summary')?.textContent).toContain('Unranked CPU teams (45)');
    await act(async()=>details.querySelector('summary')!.click());
    expect(details.open).toBe(true);
    const first=details.querySelector('.ai-candidate-list li')!;
    expect(first.textContent).toContain('Unplayed team 0');expect(first.textContent).toContain('Starting rating');expect(first.textContent).toContain('1820');
    expect(first.textContent).not.toMatch(/0 wins|CPU/);expect(first.querySelector('[data-rank]')).toBeNull();
    expect(details.querySelectorAll('.ai-candidate-list li')).toHaveLength(30);
    await act(async()=>details.querySelector<HTMLButtonElement>('.ai-candidate-more')!.click());
    expect(details.querySelectorAll('.ai-candidate-list li')).toHaveLength(45);
  });
  it('shows a network error instead of an unranked profile and lets the player reload',async()=>{
    ranking.mockRejectedValueOnce(new Error('temporary')).mockResolvedValue(table);
    await render();
    expect(host.querySelector('.ranking-status [role=alert]')?.textContent).toBe('Network error');
    const retry=host.querySelector<HTMLButtonElement>('.ranking-status button')!;
    await act(async()=>retry.click());
    expect(host.querySelector('.ranking-status [role=alert]')).toBeNull();
    expect(host.querySelector('.table li[data-me=true]')?.textContent).toContain('My team');
  });
});
