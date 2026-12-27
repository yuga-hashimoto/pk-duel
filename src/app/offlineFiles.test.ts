import {describe,expect,it,vi} from 'vitest';
import {offlineFilesReady} from './offlineFiles';

const scope='https://game.example/pk/',entry=scope+'assets/index-abc.js';
const assets=[entry,scope+'assets/main-def.js',scope+'assets/physics-engine-ghi.js',scope+'assets/renderer-engine-jkl.js',scope+'assets/style-mno.css'];
const cached=(missing?:string,index='<!doctype html><script type="module" src="./assets/index-abc.js"></script>')=>{
  const match=vi.fn(async (url:string)=>{
    if(url===missing)return undefined;
    if(url===scope+'index.html')return new Response(index);
    return assets.includes(url)?new Response('cached'):undefined;
  });
  return {match};
};
const probe=(overrides:Partial<Parameters<typeof offlineFilesReady>[0]>={})=>({controlled:true,scope,entry,resources:[...assets,'https://external.example/x.js',scope+'api/stats'],cache:cached(),...overrides});

describe('offline startup files',()=>{
  it('requires a controlling worker and the actual startup entry, renderer, physics and stylesheet in the cache',async()=>{
    const cache=cached();
    expect(await offlineFilesReady(probe({cache}))).toBe(true);
    expect(cache.match.mock.calls.map(c=>c[0])).toEqual(expect.arrayContaining([scope+'index.html',...assets]));
    expect(cache.match.mock.calls.some(c=>c[0].includes('/api/')||c[0].includes('external.example'))).toBe(false);
  });
  it('never treats a still-installing worker, stale entry page, or missing engine as ready',async()=>{
    expect(await offlineFilesReady(probe({controlled:false}))).toBe(false);
    expect(await offlineFilesReady(probe({cache:cached(assets[2])}))).toBe(false);
    expect(await offlineFilesReady(probe({cache:cached(undefined,'<script type="module" src="./assets/index-old.js"></script>')}))).toBe(false);
    expect(await offlineFilesReady(probe({resources:[entry]}))).toBe(false);
  });
  it('handles inaccessible, cleared or unavailable cache conservatively',async()=>{
    expect(await offlineFilesReady(probe({cache:{match:async()=>{throw Error('storage blocked')}}}))).toBe(false);
    expect(await offlineFilesReady(probe({cache:cached(scope+'index.html')}))).toBe(false);
    expect(await offlineFilesReady(probe({entry:'https://other.example/assets/index-abc.js'}))).toBe(false);
  });
});
