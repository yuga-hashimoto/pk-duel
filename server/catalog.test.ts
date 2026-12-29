import { describe, expect, it } from 'vitest';
import { CATALOG_HEADER, CATALOG_REVISION } from '../src/core/catalog';
import { catalogRejection } from './catalog';

const request = (method:string,path:string,revision?:string) => new Request('https://example.test/api/'+path,{method,headers:revision===undefined?{}:{[CATALOG_HEADER]:revision}});
describe('catalog compatibility before account operations',()=>{
  it.each(['GET me','GET ranking','POST join','POST login','POST squad','POST refill','POST buy','POST train','POST draw','POST piggy','POST road','POST sync','POST age','POST photo','POST avatar','POST cpu','GET receipts','GET friends'])('requires the exact catalog for %s',async what=>{
    const [method,path]=what.split(' ') as [string,string];
    for(const revision of [undefined,'1','2','4','3, 2']){
      const rejected=catalogRejection(request(method,path,revision),path);
      expect(rejected?.status).toBe(409);expect(await rejected?.json()).toEqual({error:'old'});
    }
    expect(catalogRejection(request(method,path,CATALOG_REVISION),path)).toBeNull();
  });
  it.each(['GET config','GET nonce','GET photo/0123456789abcdef0123456789abcdef','GET admob','POST revenuecat','GET admin/reports','POST admin/takedown','POST logout','POST delete'])('does not gate %s (its own authorization remains in Hub)',what=>{
    const [method,path]=what.split(' ') as [string,string];
    expect(catalogRejection(request(method,path),path)).toBeNull();
  });
  it('does not exempt methods that can expose or mutate game data',()=>{
    for(const [method,path] of [['POST','config'],['GET','delete'],['GET','logout'],['GET','revenuecat'],['POST','admob'],['POST','photo/abc']] as const){
      expect(catalogRejection(request(method,path),path)?.status).toBe(409);
    }
  });
});
