import {expect,test} from '@playwright/test';

test('WebGL startup failure at the lowest graphics level still gives an actionable retry',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:568});
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{configurable:true,value:function(this:HTMLCanvasElement,type:string,...args:unknown[]){
      if(type==='webgl'||type==='webgl2'||type==='experimental-webgl')return null;
      return Reflect.apply(original,this,[type,...args]);
    }});
  });
  await page.goto('/?offline&quality=low');
  await expect(page.getByRole('alert')).toContainText('3D graphics could not start');
  const retry=page.getByRole('button',{name:'Retry',exact:true});
  await expect(retry).toBeVisible();
  await expect(page.getByRole('button',{name:'Try low graphics',exact:true})).toHaveCount(0);
  const box=await retry.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(isMobile?320:await page.evaluate(()=>innerWidth));
});
