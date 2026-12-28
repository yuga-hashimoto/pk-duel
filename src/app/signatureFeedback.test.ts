import {expect,it,vi} from 'vitest';
import {GameController} from './controller';
import {cardOf,takerSkill} from '../core/cards';
import {emptyHud,useGame} from './store';
import {PLAIN_SHOOTER} from '../core/cards/skills';
import type {KickSim} from '../core/session';

it('does not claim a real signature bonus for standard practice using plain shooter skill',()=>{
  const card=cardOf('aoi')!;if(card.kind!=='taker')throw Error('test card');
  const c=Object.create(GameController.prototype) as GameController;
  Object.assign(c,{stage:'live',view:{kickFx:null,sparks:{burst:vi.fn()}},world:{ball:{pos:{x:0,y:0,z:0}}},audio:{play:vi.fn()}});
  const ignite=(GameController.prototype as unknown as {ignite(s:KickSim):void}).ignite;
  useGame.getState().set({hud:{...emptyHud}});
  const plain={o:{shooter:card.profile,skill:{shooter:PLAIN_SHOOTER}},technique:card.signature} as unknown as KickSim;
  ignite.call(c,plain);
  expect(useGame.getState().hud.signature).toBe(false);
  const real={...plain,o:{...plain.o,skill:{shooter:takerSkill(card,3)}}} as KickSim;
  ignite.call(c,real);expect(useGame.getState().hud.signature).toBe(true);
});

it('does not celebrate an automatic fallback as a signature kick, even for an Inside specialist',()=>{
  const card=cardOf('tsurugi')!;if(card.kind!=='taker'||card.signature!=='inside'||card.fx==='none')throw Error('test card');
  const burst=vi.fn(),audio=vi.fn(),c=Object.create(GameController.prototype) as GameController;
  const view={kickFx:'none',sparks:{burst}};
  Object.assign(c,{stage:'live',view,world:{ball:{pos:{x:0,y:0,z:0}}},audio:{play:audio}});
  const ignite=(GameController.prototype as unknown as {ignite(s:KickSim):void}).ignite;
  for(const human of ['shooter','both'] as const){
    useGame.getState().set({hud:{...emptyHud}});
    view.kickFx='none';burst.mockClear();audio.mockClear();
    const fallback={o:{human,shooter:card.profile,skill:{shooter:takerSkill(card,3)}},technique:'inside',releaseAnalysis:null} as unknown as KickSim;
    ignite.call(c,fallback);
    expect(useGame.getState().hud.signature).toBe(false);
    expect(view.kickFx).toBe('none');expect(burst).not.toHaveBeenCalled();expect(audio).not.toHaveBeenCalled();
    const real={...fallback,releaseAnalysis:{beforeContactMs:150,idealBeforeContactMs:150,lateWindowMs:30,penalty:false}} as KickSim;
    ignite.call(c,real);expect(useGame.getState().hud.signature).toBe(true);expect(view.kickFx).toBe(card.fx);expect(burst).toHaveBeenCalledOnce();
  }
  useGame.getState().set({hud:{...emptyHud}});
  // A CPU's actual autonomous choice has no human release report.
  const cpu={o:{human:'keeper',shooter:card.profile,skill:{shooter:takerSkill(card,3)}},technique:'inside',releaseAnalysis:null} as unknown as KickSim;
  ignite.call(c,cpu);expect(useGame.getState().hud.signature).toBe(true);
});
