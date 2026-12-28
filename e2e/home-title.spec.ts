import { expect, test } from '@playwright/test';
import type { GameController } from '../src/app/controller';
import type { Lang } from '../src/i18n';

interface Pk { controller: Pick<GameController,'saveSettings'> }
test('the game title fits beside localized settings without wrapping or clipping', async ({page,isMobile}) => {
  // Up to forty layouts, each redrawn over the 3D stadium: CI has no graphics card and draws about two frames a second.
  test.setTimeout(360_000);
  await page.goto('/?offline&quality=low&seed=17');
  await page.waitForSelector('.title');
  const title=page.locator('.title > header h1'), settings=page.locator('.title > header .back');
  const sizes=isMobile?[{width:320,height:640},{width:390,height:844}]:[{width:601,height:900},{width:1024,height:1366},{width:1366,height:1024},{width:800,height:450}];
  const languages:[Lang,string,string][]=[['ja','ピケスタ','設定'],['en','PK Stars','Settings'],['de','PK Stars','Einstellungen'],['pt','PK Stars','Configurações'],['ar','PK Stars','الإعدادات']];
  for(const size of sizes){
    await page.setViewportSize(size);
    for(const done of [false,true]){
      for(const [language,name,label] of languages){
        await page.evaluate(({language,done})=>(window.__pk as unknown as Pk).controller.saveSettings({language,tutorialDone:done}),{language,done});
        await expect(title).toHaveText(name);
        await expect(settings).toHaveText(label);
        const fits=await title.evaluate(h=>{
          const row=h.closest('header')!, panel=row.closest('.title')!, button=row.querySelector('button')!;
          const range=document.createRange();range.selectNodeContents(h);
          const text=Array.from(range.getClientRects()).filter(r=>r.width>0);
          const b=button.getBoundingClientRect(),r=row.getBoundingClientRect();
          return {oneLine:text.length===1,noOverlap:text.every(t=>t.right<=b.left+1),buttonFits:b.right<=r.right+1,horizontal:panel.scrollWidth<=panel.clientWidth+1};
        });
        expect(fits,`${size.width}x${size.height} ${language} tutorialDone=${done}`).toEqual({oneLine:true,noOverlap:true,buttonFits:true,horizontal:true});
      }
    }
  }
});
