import {expect,test} from '@playwright/test';
import type {GameController} from '../src/app/controller';
import type {useGame} from '../src/app/store';
import type {useClub} from '../src/app/club';
import type {FriendList} from '../src/core/account';
interface Pk {controller:GameController&{finishOldFriends?:()=>void;friendReads?:number};store:typeof useGame;club:typeof useClub}

test('an earlier slow refresh cannot undo accepting a friend',async({page})=>{
  await page.clock.install({time:new Date('2026-12-28T00:00:00Z')});
  await page.goto('/?offline&quality=low&seed=17');await page.waitForSelector('.title');
  await page.evaluate(()=>{
    const {controller:c,store,club}=window.__pk as unknown as Pk;
    const incoming:FriendList={visible:true,rows:[{id:'alice',name:'Alice',state:'incoming',available:false}]};
    const accepted:FriendList={visible:true,rows:[{id:'alice',name:'Alice',state:'friend',available:true}]};
    c.saveSettings({language:'en',tutorialDone:true});c.friendReads=0;
    c.club.friends=()=>{
      c.friendReads=(c.friendReads??0)+1;
      if(c.friendReads===1)return Promise.resolve(incoming);
      if(c.friendReads===2)return new Promise(resolve=>{c.finishOldFriends=()=>resolve(incoming);});
      return Promise.resolve(accepted);
    };
    c.club.friendAction=async()=>accepted;
    club.getState().set({net:'online'});store.getState().set({screen:'lobby',duel:null});
  });
  const list=page.locator('.history'),accept=list.getByRole('button',{name:'Accept',exact:true});
  await expect(accept).toBeVisible();await page.clock.fastForward(5000);
  await expect.poll(()=>page.evaluate(()=>(window.__pk as unknown as Pk).controller.friendReads)).toBe(2);
  await accept.click();await expect(accept).toHaveCount(0);
  await page.evaluate(()=>(window.__pk as unknown as Pk).controller.finishOldFriends?.());
  await expect(list.getByRole('button',{name:'Invite',exact:true})).toBeVisible();
  await expect(accept).toHaveCount(0);
});
