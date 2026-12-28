import { expect,it,vi } from 'vitest';
import { scoreImageModel, imageShareSupported, shareScoreImage } from './scoreImage';

it('shows exact totals and uneven early finishes without player or match identities',()=>{
  const m=scoreImageModel([true,false,true],[true,false],'You','CPU');
  expect(m).toEqual({from:0,home:{label:'You',total:2,kicks:[true,false,true]},away:{label:'CPU',total:1,kicks:[true,false]}});
});
it('retains full totals while bounding the common sudden-death window',()=>{
  const home=Array.from({length:25},(_,i)=>i%2===0),away=Array.from({length:24},(_,i)=>i%3===0);
  const m=scoreImageModel(home,away,'You','Opponent');
  expect(m.from).toBe(5);expect(m.home.total).toBe(13);expect(m.away.total).toBe(8);
  expect(m.home.kicks).toEqual(home.slice(5));expect(m.away.kicks).toEqual(away.slice(5));
});
it('opens the OS share sheet only with the generated anonymous PNG file',async()=>{
  const file=new File([new Uint8Array([1,2,3])],'pk-score.png',{type:'image/png'});
  const canShare=vi.fn(()=>true),share=vi.fn(async()=>undefined);
  expect(imageShareSupported({canShare,share},file)).toBe(true);
  expect(await shareScoreImage({canShare,share},file)).toBe('shared');
  expect(share).toHaveBeenCalledWith({files:[file]});
});
it('neither shares unsupported files nor triggers a fallback after dismissal',async()=>{
  const file=new File([new Uint8Array([1])],'pk-score.png',{type:'image/png'});
  const share=vi.fn(async()=>{throw new DOMException('','AbortError');});
  expect(await shareScoreImage({canShare:()=>false,share},file)).toBe('unavailable');
  expect(share).not.toHaveBeenCalled();
  expect(await shareScoreImage({canShare:()=>true,share},file)).toBe('cancelled');
  expect(share).toHaveBeenCalledOnce();
  expect(imageShareSupported({canShare:()=>{throw Error('unsupported')},share},file)).toBe(false);
});
it('sends the words with the picture, and the picture alone where words are refused',async()=>{
  const file=new File(['x'],'pk-score.png',{type:'image/png'});
  const share=vi.fn<(data:ShareData)=>Promise<void>>(async()=>undefined);
  expect(await shareScoreImage({canShare:()=>true,share},file,'words')).toBe('shared');
  expect(share).toHaveBeenLastCalledWith({files:[file],text:'words'});
  expect(await shareScoreImage({canShare:d=>!d.text,share},file,'words')).toBe('shared');
  expect(share).toHaveBeenLastCalledWith({files:[file]});
  share.mockClear().mockRejectedValueOnce(new TypeError('no text'));
  expect(await shareScoreImage({canShare:()=>true,share},file,'words')).toBe('shared');
  expect(share.mock.calls).toEqual([[{files:[file],text:'words'}],[{files:[file]}]]);
  share.mockClear().mockRejectedValueOnce(new DOMException('','AbortError'));
  expect(await shareScoreImage({canShare:()=>true,share},file,'words')).toBe('cancelled');
  expect(share).toHaveBeenCalledOnce();
});
