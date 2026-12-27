import { expect, test } from '@playwright/test';
import type { KickSim } from '../src/core/session';
import type { GameView } from '../src/render/gameView';
import type { GameController } from '../src/app/controller';

interface Pk {
  controller: Pick<GameController,'startMatch'> & { sim: KickSim; onResult(): void; advance(): void };
  view: GameView;
}

test('a series rotates the takers without rebuilding the unchanged keeper and its GPU resources', async ({ page }) => {
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  const result = await page.evaluate(() => {
    const {controller:c,view} = window.__pk as unknown as Pk;
    // A costume keeper keeps the same appearance even if a taker is from the same club.
    c.startMatch({mode:'shooter',difficulty:'beginner',opponent:'kerberos'});
    const keeper = view.keeper!, mesh = keeper.mesh, geometry = mesh.geometry, material = mesh.material, texture = material.map, own = keeper.own;
    const takers = new Set([view.shooter!.mesh.uuid]);
    const ids = new Set([c.sim.o.shooter.id]);
    let same = true, neutral = true;
    for (let i=0;i<4;i++) {
      const sim = c.sim;
      for (let tick=0;tick<1600 && !sim.result;tick++) sim.step({start:true,look:0,feint:0,shot:null,dive:null,pending:null});
      if (!sim.result) throw Error('Kick did not finish');
      // Simulate the previous camera fading the body, and a previous celebration.
      keeper.opacity = 0; keeper.shout = 1; keeper.express(1,1);
      c.onResult(); c.advance();
      same &&= view.keeper === keeper && keeper.mesh === mesh && mesh.geometry === geometry && mesh.material === material && material.map === texture && keeper.own === own;
      neutral &&= keeper.root.visible && mesh.visible && material.opacity === 1 && keeper.shout === 0;
      takers.add(view.shooter!.mesh.uuid); ids.add(c.sim.o.shooter.id);
    }
    return {same,neutral,distinctTakers:takers.size,distinctIds:ids.size};
  });
  expect(result).toEqual({same:true,neutral:true,distinctTakers:5,distinctIds:5});
  await expect(page.locator('.score')).toBeVisible();
});
