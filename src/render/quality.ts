import type { GameplayFrameReport } from './frameMeter';
import {HalfFloatType,LinearFilter,WebGLRenderTarget,type WebGLRenderer} from 'three';
export type Tier = 'low' | 'medium' | 'high';
export interface QualitySpec { dpr: number; shadow: 0 | 1024 | 2048; crowd: number; netCell: number; detail: 'high' | 'low';
  /** layers of real-height grass */ shells: number;
  /** backdrop size relative to the screen, and samples of its blur */ backdrop: number; taps: number; reflections: boolean;
  /** steps of the light that spills from bright spots, 0 = straight to the screen without lens and film */ glow: number }
export const QUALITY: Readonly<Record<Tier, QualitySpec>> = {
  low: { dpr: 1.25, shadow: 0, crowd: 3500, netCell: 0.3, detail: 'low', shells: 0, backdrop: 0.34, taps: 12, reflections: false, glow: 0 },
  medium: { dpr: 1.5, shadow: 1024, crowd: 9000, netCell: 0.22, detail: 'high', shells: 5, backdrop: 0.4, taps: 20, reflections: true, glow: 4 },
  high: { dpr: 2, shadow: 2048, crowd: 16500, netCell: 0.16, detail: 'high', shells: 10, backdrop: 0.45, taps: 26, reflections: true, glow: 5 },
};

export function detectTier(o: { cores: number; memory: number; mobile: boolean; gpu: string }): Tier {
  if (/swiftshader|llvmpipe|software/i.test(o.gpu)) return 'low';
  if (o.mobile) {
    if (/apple gpu|adreno \(tm\) [78]\d\d|mali-g7[1-9]|mali-g[67]1\d|immortalis|xclipse/i.test(o.gpu)) return o.memory >= 6 || /apple/i.test(o.gpu) ? 'medium' : 'low';
    return 'low';
  }
  return o.cores >= 8 && o.memory >= 8 ? 'high' : 'medium';
}

/** Some WebGL2 devices cannot render HDR textures. Verify an actual small
 * framebuffer, not just driver branding. Always restore the prior target. */
export function supportsHalfFloatTarget(r:WebGLRenderer):boolean {
  if(!r.extensions.has('EXT_color_buffer_float')&&!r.extensions.has('EXT_color_buffer_half_float'))return false;
  const previous=r.getRenderTarget(),probe=new WebGLRenderTarget(4,4,{type:HalfFloatType,minFilter:LinearFilter,magFilter:LinearFilter});
  try{
    const gl=r.getContext();r.setRenderTarget(probe);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  }catch{return false;}
  finally{try{r.setRenderTarget(previous);}finally{probe.dispose();}}
}
/** Low tier uses no HDR reflections, bloom or blurred team pass. */
export const effectiveRenderTier=(requested:Tier,hdr:boolean):Tier=>hdr?requested:'low';

/** Lowers the pixel ratio when frames run long and raises it again carefully, so 60 fps wins over sharpness. */
export class AdaptiveResolution {
  scale = 1;
  private avg = 1 / 60; private hold = 0;
  constructor(private readonly budget = 1 / 60, private readonly min = 0.5) {}
  /** Returns true when the scale changed. */
  sample(dt: number): boolean {
    if (dt > 0.2) return false; // tab switch, not load
    this.avg += (dt - this.avg) * 0.06; this.hold += dt;
    if (this.hold < 1) return false;
    if (this.avg > this.budget * 1.22 && this.scale > this.min) { this.scale = Math.max(this.min, this.scale - 0.12); this.hold = 0; return true; }
    if (this.hold > 6 && this.avg < this.budget * 1.04 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.06); this.hold = 0; return true; }
    return false;
  }
}

/**
 * Safari and iOS web views: depth-comparison sampling of the shadow map returned "in shadow" everywhere when tested
 * on the iOS 27.2 simulator (WebKit), while plain depth reads were correct.
 */
export const isWebKit = (ua: string): boolean => /AppleWebKit/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);


/** A conservative suggestion from actual live frames, not a promise of faster hardware. */
export function recommendQuality(current:Tier,report:GameplayFrameReport|null):Tier|null {
  if(!report||!Number.isFinite(report.samples)||report.samples<120||!Number.isFinite(report.fps)||report.fps<=0||report.fps>=45||!Number.isFinite(report.p95Ms)||report.p95Ms<=28)return null;
  return current==='high'?'medium':current==='medium'?'low':null;
}
