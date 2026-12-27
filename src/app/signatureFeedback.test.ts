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
