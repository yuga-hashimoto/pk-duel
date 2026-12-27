const MAX_EDGE=2160;
/** Copy immediately after a WebGL draw, before its default framebuffer is discarded.
 * A separate 2D canvas owns the pixels while PNG compression runs asynchronously. */
export async function copyReplayStill(source:HTMLCanvasElement):Promise<File>{
  if(source.width<1||source.height<1)throw Error('Replay frame unavailable');
  const ratio=Math.min(1,MAX_EDGE/Math.max(source.width,source.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(source.width*ratio));canvas.height=Math.max(1,Math.round(source.height*ratio));
  const c=canvas.getContext('2d');
  if(!c)throw Error('Canvas unavailable');
  c.drawImage(source,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob||!blob.size)throw Error('Replay image unavailable');
  return new File([blob],'pk-replay.png',{type:'image/png'});
}
