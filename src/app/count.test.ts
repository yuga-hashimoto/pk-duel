// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {countEvent,countMatch,countOpen} from './count';

const sent=vi.fn<(url:string,init:RequestInit)=>Promise<Response>>(),DAY=86_400_000,START=Date.parse('2026-12-29T03:00:00Z');
const events=()=>sent.mock.calls.map(([,init])=>(JSON.parse(String(init.body)) as {event:string}).event);
beforeEach(()=>{vi.useFakeTimers({now:START});localStorage.clear();history.replaceState(null,'','/');sent.mockReset().mockResolvedValue(new Response());vi.stubGlobal('fetch',sent);});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});

it('sends the daily words once a day, and the return after one and seven days',()=>{
  countOpen(false);countOpen(false);countMatch();countMatch();
  expect(events()).toEqual(['new','open','match']);
  expect(sent).toHaveBeenCalledWith('/api/count',expect.objectContaining({method:'POST',keepalive:true,body:'{"place":"web","event":"new"}'}));
  for(const [days,words] of [[1,['open','d1']],[2,['open']],[7,['open','d7']]] as const){
    sent.mockClear();vi.setSystemTime(START+days*DAY);countOpen(true);countOpen(true);expect(events()).toEqual(words);
  }
});
it('does not call a device that had already played new, or count its return',()=>{
  countOpen(true);vi.setSystemTime(START+DAY);countOpen(true);
  expect(events()).toEqual(['open','open']);
});
it('sends nothing offline, and no daily words without storage',()=>{
  history.replaceState(null,'','/?offline');countOpen(false);countMatch();countEvent('share');expect(sent).not.toHaveBeenCalled();
  history.replaceState(null,'','/');
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('blocked');});
  countOpen(false);countMatch();expect(sent).not.toHaveBeenCalled();
  countEvent('share');expect(events()).toEqual(['share']);
});
it('never lets a failure reach the game',async()=>{
  sent.mockRejectedValue(Error('down'));expect(()=>countEvent('share')).not.toThrow();await Promise.resolve();
  vi.stubGlobal('fetch',()=>{throw Error('no network API');});expect(()=>countEvent('share')).not.toThrow();
});
