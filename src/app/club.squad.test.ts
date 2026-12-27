import {beforeEach,expect,it,vi} from 'vitest';
import {Club,NEWCOMER,useClub,type Vault} from './club';
import {STARTERS,type Squad} from '../core/cards';
import type {Profile} from '../core/account';

const original:Profile={...NEWCOMER,id:'mine',news:{}};
const first:Squad={...STARTERS,takers:[STARTERS.takers[1]!,STARTERS.takers[0]!,...STARTERS.takers.slice(2)]};
const second:Squad={...STARTERS,takers:[...STARTERS.takers.slice(1),STARTERS.takers[0]!]};
let saved:Map<string,unknown>;
const vault:Vault={load:async k=>saved.get(k),save:async(k,v)=>{saved.set(k,structuredClone(v));}};
const reset=()=>useClub.getState().set({profile:NEWCOMER,net:'idle'});
const response=(p:Profile)=>Response.json(p);
const path=(url:RequestInfo|URL)=>String(url).split('/api/')[1];
const squadOf=(o?:RequestInit)=>JSON.parse(String(o?.body)).squad as Squad;
beforeEach(()=>{saved=new Map<string,unknown>([['token','old'],['club',original]]);reset();});

it('keeps an offline lineup after a reload and submits it on reconnect only until acknowledged',async()=>{
  const offline=new Club(vault,async(url)=>{if(path(url)==='me')return response(original);throw Error('offline');});
  await offline.open();await offline.connect();await offline.squad(first);
  expect(useClub.getState().profile.squad).toEqual(first);
  reset();
  let server=original;const sent:Squad[]=[];
  const online=new Club(vault,async(url,o)=>{
    if(path(url)==='squad'){sent.push(squadOf(o));server={...server,squad:squadOf(o)};}
    return response(server);
  });
  await online.open();expect(useClub.getState().profile.squad).toEqual(first);
  expect(await online.connect()).toBe(true);
  expect(sent).toEqual([first]);expect(useClub.getState().profile.squad).toEqual(first);
  expect((saved.get('club') as Profile).squad).toEqual(first);
  // A later server-side change should not be overwritten once our edit was acknowledged.
  server={...original,squad:second};reset();
  const reopened=new Club(vault,async(url,o)=>{
    if(path(url)==='squad'){sent.push(squadOf(o));server={...server,squad:squadOf(o)};}
    return response(server);
  });
  await reopened.open();await reopened.connect();
  expect(sent).toEqual([first]);expect(useClub.getState().profile.squad).toEqual(second);
});

it('keeps the first offline starter lineup when a new account is created',async()=>{
  saved.clear();
  const before=new Club(vault,async()=>{throw Error('unexpected offline network');});
  await before.open();await before.squad(second);
  reset();const requests:string[]=[];
  const online=new Club(vault,async(url,o)=>{
    requests.push(path(url)!);
    return path(url)==='join'?Response.json({token:'new',profile:original}):response({...original,squad:squadOf(o)});
  });
  await online.open();await online.connect();
  expect(requests).toEqual(['join','squad']);expect(useClub.getState().profile.squad).toEqual(second);
});

it('serializes rapid edits and never flashes the older lineup when its server response arrives',async()=>{
  const sent:Squad[]=[];let release!:()=>void;
  const wait=new Promise<void>(r=>{release=r;});
  const c=new Club(vault,async(url,o)=>{
    if(path(url)==='squad'){
      const squad=squadOf(o);sent.push(squad);
      if(sent.length===1)await wait;
      return response({...original,squad});
    }
    return response(original);
  });
  await c.open();await c.connect();
  const one=c.squad(first);await vi.waitFor(()=>expect(sent).toEqual([first]),{timeout:250});
  const observed:Squad[]=[];const off=useClub.subscribe(s=>observed.push(s.profile.squad));
  try{
    const two=c.squad(second);
    expect(useClub.getState().profile.squad).toEqual(second);
    await Promise.resolve();await Promise.resolve();
    expect(sent).toEqual([first]);
    release();await Promise.all([one,two]);
    expect(sent).toEqual([first,second]);
    expect(useClub.getState().profile.squad).toEqual(second);
    expect((saved.get('club') as Profile).squad).toEqual(second);
    expect(observed.every(s=>JSON.stringify(s)===JSON.stringify(second))).toBe(true);
  }finally{release();off();}
});

it('does not copy the pending lineup to a different account when adopting its key',async()=>{
  const c=new Club(vault,async()=>{throw Error('offline');});
  await c.open();await c.squad(first);reset();
  const sent:string[]=[];
  const next=new Club(vault,async(url)=>{
    sent.push(path(url)!);return response({...original,id:'other'});
  });
  await next.open();expect(await next.adopt('other-token')).toBe(true);
  expect(useClub.getState().profile.id).toBe('other');
  expect(useClub.getState().profile.squad).toEqual(STARTERS);
  await next.connect();expect(sent).toEqual(['me','me']);
});

it('waits for the authenticated profile before uploading a cached lineup to a different account',async()=>{
  const sent:string[]=[];
  const c=new Club(vault,async(url)=>{
    sent.push(path(url)!);return response({...original,id:'other'});
  });
  await c.open();await c.squad(first);
  expect(sent).toEqual([]);
  expect(await c.connect()).toBe(true);
  expect(sent).toEqual(['me']);
  expect(useClub.getState().profile.id).toBe('other');
  expect(useClub.getState().profile.squad).toEqual(STARTERS);
});

it('preserves the latest valid edit during a profile refresh and only then sends it',async()=>{
  const sent:string[]=[];let release!:()=>void;
  const wait=new Promise<void>(r=>{release=r;});
  let server=original;
  const c=new Club(vault,async(url,o)=>{
    sent.push(path(url)!);
    if(path(url)==='me')await wait;
    if(path(url)==='squad')server={...server,squad:squadOf(o)};
    return response(server);
  });
  await c.open();const connecting=c.connect();
  await vi.waitFor(()=>expect(sent).toEqual(['me']),{timeout:250});
  const changing=c.squad(first);
  try{
    expect(useClub.getState().profile.squad).toEqual(first);
    await Promise.resolve();await Promise.resolve();
    expect(sent).toEqual(['me']);
    release();await Promise.all([connecting,changing]);
    expect(sent).toEqual(['me','squad']);
    expect(useClub.getState().profile.squad).toEqual(first);
  }finally{release();}
});

it('lets the server reject a cached squad without retry loops or leaking an unowned card',async()=>{
  const aoi={...STARTERS,takers:['aoi',...STARTERS.takers.slice(1)]};
  saved.set('club',{...original,owned:{...original.owned,aoi:1},squad:aoi,pendingSquad:true});
  const asked:string[]=[];
  const c=new Club(vault,async url=>{asked.push(path(url)!);return response(original);});
  await c.open();expect(useClub.getState().profile.squad).toEqual(aoi);
  await c.connect();
  expect(asked).toEqual(['me']);expect(useClub.getState().profile.squad).toEqual(STARTERS);
  expect(saved.get('club')).not.toHaveProperty('pendingSquad');
});

it('resolves an explicit rejection during reconnect using the authoritative lineup',async()=>{
  saved.set('club',{...original,squad:first,pendingSquad:true});
  const asked:string[]=[];
  const c=new Club(vault,async url=>{
    asked.push(path(url)!);
    return path(url)==='squad'?Response.json({error:'bad'},{status:400}):response(original);
  });
  await c.open();expect(await c.connect()).toBe(true);
  expect(asked).toEqual(['me','squad','me']);
  expect(useClub.getState().profile.squad).toEqual(STARTERS);
  expect(saved.get('club')).not.toHaveProperty('pendingSquad');
});
