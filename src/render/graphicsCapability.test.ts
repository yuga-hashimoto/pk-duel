import {expect,it,vi} from 'vitest';
import {HalfFloatType,UnsignedByteType,WebGLRenderTarget,type WebGLRenderer} from 'three';
import {Backdrop} from './backdrop';
import {effectiveRenderTier,supportsHalfFloatTarget} from './quality';

function renderer(extension:boolean,complete:boolean){
  const prior=new WebGLRenderTarget(4,4);
  const gl={FRAMEBUFFER:36160,FRAMEBUFFER_COMPLETE:36053,checkFramebufferStatus:vi.fn(()=>complete?36053:36054)};
  const setRenderTarget=vi.fn();
  const r={extensions:{has:vi.fn(()=>extension)},getRenderTarget:()=>prior,setRenderTarget,getContext:()=>gl};
  return {r:r as unknown as WebGLRenderer,prior,gl,setRenderTarget};
}
it('selects the safe low tier when HDR framebuffer support is unavailable',()=>{
  expect(effectiveRenderTier('high',false)).toBe('low');
  expect(effectiveRenderTier('medium',false)).toBe('low');
  expect(effectiveRenderTier('low',false)).toBe('low');
  expect(effectiveRenderTier('medium',true)).toBe('medium');
  expect(effectiveRenderTier('high',true)).toBe('high');
});
it('avoids allocating an unsupported half-float framebuffer, and restores the render target after testing',()=>{
  const no=renderer(false,false);
  expect(supportsHalfFloatTarget(no.r)).toBe(false);expect(no.setRenderTarget).not.toHaveBeenCalled();
  for(const complete of [true,false]){
    const {r,prior,gl,setRenderTarget}=renderer(true,complete);
    expect(supportsHalfFloatTarget(r)).toBe(complete);
    expect(setRenderTarget.mock.calls[0]?.[0]?.texture.type).toBe(HalfFloatType);
    expect(setRenderTarget.mock.calls.at(-1)?.[0]).toBe(prior);
    expect(gl.checkFramebufferStatus).toHaveBeenCalledWith(gl.FRAMEBUFFER);
  }
});
it('uses unsigned-byte targets for every backdrop pass on the non-HDR fallback',()=>{
  const hdr=new Backdrop(12,.34),ldr=new Backdrop(12,.34,false);
  try{
    expect(hdr.target.texture.type).toBe(HalfFloatType);
    const {sharp,soft,even}=ldr as unknown as {sharp:WebGLRenderTarget;soft:WebGLRenderTarget;even:WebGLRenderTarget};
    for(const t of [sharp,soft,even])expect(t.texture.type).toBe(UnsignedByteType);
  }finally{hdr.dispose();ldr.dispose();}
});
