import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {KickSim,Input} from '../src/core/session';
import type {useGame} from '../src/app/store';

interface Pk{controller:Pick<GameController,'saveSettings'|'startMatch'> & {sim:KickSim;onResult():void;advance():void};store:typeof useGame}

test('recent match history opens real recorded courses, mirrors goalkeeper view and respects filters',async({page,isMobile})=>{
  await page.setViewportSize(isMobile?{width:320,height:568}:{width:800,height:600});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  const before=await page.evaluate(()=>{
    const {controller:c,store}=window.__pk as unknown as Pk;
    c.saveSettings({language:'en',tutorialDone:true});
    for(const role of ['shooter','keeper'] as const){
      c.startMatch({mode:role,difficulty:'pro',opponent:role==='shooter'?'silva':'vega',soloLength:3});
      for(let n=0;n<3;n++){
        const s=c.sim;
        for(let i=0;i<1600&&!s.result;i++){
          const input:Input={start:true,look:0,feint:0,shot:null,dive:null,pending:null};
          if(role==='shooter'&&s.armed&&!s.locked&&s.t>-.15)input.shot={technique:'inside',aim:{x:n%2===0?2.1:-2.1,y:.8},power:.8,curl:0};
          if(role==='keeper'&&s.phase==='runup'&&s.t>-.15)input.dive={x:n%2===0?2:-2,y:1};
          s.step(input);
        }
        if(!s.result)throw Error('Kick did not finish');
        c.onResult();c.advance();
      }
    }
    return store.getState().records;
  });
  expect(before).toHaveLength(6);
  await page.locator('.res-foot').getByRole('button',{name:'Records',exact:true}).click();
  const history=page.locator('.recent-kick-history'),detail=history.locator('.recent-kick-detail');
  const chooseRole=async(role:'Shooter'|'Goalkeeper')=>page.locator('.tabs').getByRole('button',{name:role,exact:true}).click();
  const expectMap=async(role:'shooter'|'keeper',i:number)=>{
    const k=before.filter(r=>r.role===role)[i]!;
    await expect(detail.locator('.recent-kick-outcome')).toContainText(`${i+1}/3`);
    await expect(detail.locator('.recent-kick-rival')).toHaveAttribute('data-opponent-card',k.opponentId);
    const side=role==='keeper'?-1:1;
    const format=(p:{x:number;y:number})=>`${side*p.x>0?'+':''}${(side*p.x).toFixed(2)} / ${p.y.toFixed(2)} m`;
    const legend=detail.locator('.course-legend > div');
    if(role==='keeper'||k.timingErrorMs!==null)await expect(legend.nth(0)).toContainText(format(k.target));
    if(k.crossing)await expect(legend.nth(1)).toContainText(format(k.crossing));
    else await expect(detail.locator('svg [data-kind=crossing]')).toHaveCount(0);
    if(k.keeperTarget)await expect(legend.nth(2)).toContainText(format(k.keeperTarget));
    else await expect(detail.locator('svg [data-kind=dive]')).toHaveCount(0);
    expect(await detail.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  };
  await chooseRole('Shooter');
  await expect(history.locator('.recent [role=listitem]')).toHaveCount(3);
  await expect(detail).toHaveCount(0);await history.locator('.recent-kick-toggle').click();
  await expectMap('shooter',2);
  const slider=history.locator('input[type=range]');
  await slider.focus();await page.keyboard.press('Home');await expectMap('shooter',0);
  await history.locator('.recent-kick-next').click();await expectMap('shooter',1);
  await chooseRole('Goalkeeper');
  await expect(detail).toHaveCount(0);
  await history.locator('.recent-kick-toggle').click();await expectMap('keeper',2);
  await history.locator('.recent-kick-prev').click();await expectMap('keeper',1);
  // Changing the report difficulty must not retain a card/selection from another scope.
  await page.locator('.stats-difficulty-scope [data-scope=legend]').click();
  await expect(history).toHaveCount(0);
  await page.locator('.stats-difficulty-scope [data-scope=pro]').click();
  await expect(history.locator('.recent [role=listitem]')).toHaveCount(3);
  await expect(detail).toHaveCount(0);await history.locator('.recent-kick-toggle').click();await expectMap('keeper',2);
  expect(await page.evaluate(()=>(window.__pk as unknown as Pk).store.getState().records)).toEqual(before);
});
