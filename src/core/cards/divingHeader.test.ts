import {expect,it} from 'vitest';
import {CARDS,TAKERS,cardOf,takerProfile,takerSkill,validSquad,STARTERS,STARTER_CARDS} from '.';
import {cpuPool} from '../cpu';
import {CATALOG_REVISION} from '../catalog';
import {PROTOCOL} from '../duel/protocol';
import {readFileSync} from 'node:fs';

it('adds the dedicated arcade header card at the end of the existing catalog with an actual PK form and compatible version gate',()=>{
  const player=cardOf('maya_torpedo');
  expect(player?.kind).toBe('taker');
  if(player?.kind!=='taker')throw Error('Missing taker');
  expect(CARDS.at(-1)).toBe(player);expect(TAKERS.at(-1)).toBe(player);
  expect(takerProfile(player.id).form).toBe('divingHeader');expect(takerSkill(player,1).form).toBe('divingHeader');
  expect(player.signature).toBe('low');expect(player.rarity).toBe(3);
  expect(validSquad({...STARTERS,takers:[player.id,...STARTERS.takers.slice(1)]},{...STARTER_CARDS,[player.id]:1})).toBe(true);
  expect(cpuPool('taker','amateur',STARTERS)).toContain(player.id);
  expect(CATALOG_REVISION).toBe('3');expect(PROTOCOL).toBe(7);
  const file=readFileSync(new URL('../../../public/cards/maya_torpedo.webp',import.meta.url));
  expect(file.subarray(0,4).toString()).toBe('RIFF');expect(file.subarray(8,12).toString()).toBe('WEBP');
  expect(file.length).toBeGreaterThan(4000);
});
