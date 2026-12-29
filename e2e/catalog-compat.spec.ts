import {expect,test} from '@playwright/test';
import {CATALOG_HEADER,CATALOG_REVISION} from '../src/core/catalog';
import {PROTOCOL} from '../src/core/duel/protocol';
import type {Profile,QueueMsg,Ranking} from '../src/core/account';
import {WOMEN_TAKERS,WOMEN_KEEPERS} from '../src/core/cards/women';

test('older catalog cannot read new cards or mutate coins and squad',async({request,baseURL,isMobile})=>{
  test.skip(isMobile,'shared HTTP and queue protocol do not depend on viewport');
  const denied=await request.post('/api/join',{data:{name:'legacy'}});
  expect(denied.status()).toBe(409);expect(await denied.json()).toEqual({error:'old'});
  const fresh=await request.post('/api/join',{headers:{[CATALOG_HEADER]:CATALOG_REVISION},data:{name:'catalog-test'}});
  expect(fresh.ok()).toBe(true);
  const {token}=await fresh.json() as {token:string};
  const legacy={authorization:`Bearer ${token}`},current={...legacy,[CATALOG_HEADER]:CATALOG_REVISION};
  const before=await (await request.get('/api/me',{headers:current})).json() as Profile;
  for(const headers of [legacy,{...legacy,[CATALOG_HEADER]:'1'},{...legacy,[CATALOG_HEADER]:'2'}]){
    for(const path of ['me','ranking']){
      const r=await request.get('/api/'+path,{headers});expect(r.status()).toBe(409);expect(await r.json()).toEqual({error:'old'});
    }
    for(const [path,data] of [['refill',{}],['train',{card:'sato',level:1}],['squad',{squad:before.squad}]] as const){
      const r=await request.post('/api/'+path,{headers,data});expect(r.status()).toBe(409);expect(await r.json()).toEqual({error:'old'});
    }
  }
  const oldQueue=await new Promise<QueueMsg>((resolve,reject)=>{
    const sock=new WebSocket(new URL('/api/queue',baseURL!).href.replace(/^http/,'ws'));
    const timer=setTimeout(()=>{sock.close();reject(Error('old queue did not respond'));},5000);
    sock.onopen=()=>sock.send(JSON.stringify({token,mode:'ranked',venue:'street',protocol:PROTOCOL-1,maxStake:50}));
    sock.onmessage=e=>{clearTimeout(timer);sock.close();resolve(JSON.parse(String(e.data)) as QueueMsg);};
    sock.onerror=()=>{clearTimeout(timer);reject(Error('old queue unexpectedly failed'));};
  });
  expect(oldQueue).toEqual({k:'fail',why:'old'});
  const after=await (await request.get('/api/me',{headers:current})).json() as Profile;
  for(const key of ['coins','owned','squad','rookie','tickets','pity'] as const)expect(after[key]).toEqual(before[key]);
  expect(await (await request.get('/api/receipts',{headers:current})).json()).toEqual([]);
  const ranking=await (await request.get('/api/ranking',{headers:current})).json() as Ranking;
  const ids=new Set([...WOMEN_TAKERS,...WOMEN_KEEPERS].map(c=>c.id));
  expect([...ranking.rows,...(ranking.unrankedAi??[])].some(r=>ids.has(r.ace)||ids.has(r.keeper))).toBe(true);
  const preflight=await request.fetch('/api/me',{method:'OPTIONS',headers:{origin:'https://app.example','access-control-request-method':'GET','access-control-request-headers':CATALOG_HEADER}});
  expect(preflight.headers()['access-control-allow-headers']).toContain(CATALOG_HEADER);
  expect((await request.get('/api/config')).ok()).toBe(true);
  expect((await request.get('/api/nonce')).ok()).toBe(true);
  expect((await request.get('/api/photo/no-such-photo')).status()).toBe(404);
  const remove=await request.post('/api/delete',{headers:legacy,data:{sure:true}});
  expect(remove.ok()).toBe(true);expect(await remove.json()).toEqual({ok:true});
  expect(await (await request.get('/api/me',{headers:current})).json()).toEqual({error:'gone'});
});
