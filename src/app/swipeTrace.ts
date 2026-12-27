import type {PathPoint} from '../input/flick';

type TraceContext=Pick<CanvasRenderingContext2D,'moveTo'|'lineTo'>;
const MIN_SEGMENT_SQ=.75*.75;

/** Visual only: subpixel hardware samples would make the 3px HUD stroke
 * expensive to draw without changing what the player can see. Keep the exact
 * ends and all significant motion; the original timed path still judges kicks. */
export function traceSwipePath(ctx:TraceContext,points:readonly PathPoint[]):boolean{
  if(points.length<2)return false;
  const first=points[0]!,last=points[points.length-1]!;
  let x=first.x,y=first.y;
  ctx.moveTo(x,y);
  for(let i=1;i<points.length-1;i++){
    const p=points[i]!,dx=p.x-x,dy=p.y-y;
    if(dx*dx+dy*dy<MIN_SEGMENT_SQ)continue;
    ctx.lineTo(p.x,p.y);x=p.x;y=p.y;
  }
  ctx.lineTo(last.x,last.y);
  return true;
}
