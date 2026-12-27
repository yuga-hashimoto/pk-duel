import { SPOT_Z } from '../constants';
import { smooth } from '../mathx';
import type { Rng } from '../rng';
import type { KeeperCues, ShooterCues } from '../types';

/**
 * The only window through which one player sees the other: numbers copied from the visible body, delayed.
 * Nothing about plans, inputs or targets passes through here.
 */
export class CueBuffer<C extends ShooterCues | KeeperCues> {
  private readonly frames: { t: number; cues: C }[] = [];
  private next=0;
  /** time of the newest frame ever handed out */
  newest = -Infinity;
  constructor(private readonly delay: number) {}
  push(t: number, cues: C): void {
    const frame={t,cues:{...cues}};
    // A fixed circular history avoids moving 120 entries on every physics tick.
    if(this.frames.length<120)this.frames.push(frame);
    else{this.frames[this.next]=frame;this.next=(this.next+1)%120;}
  }
  at(now: number): { t: number; cues: C } | null {
    const limit = now - this.delay + 1e-9;
    const length=this.frames.length;
    let index=this.next===0?length-1:this.next-1;
    for (let i=0;i<length;i++) {
      const f = this.frames[index]!;
      if (f.t <= limit) { this.newest = Math.max(this.newest, f.t); return f; }
      index=index===0?length-1:index-1;
    }
    return null;
  }
}

export interface AimGuess { x: number; high: number; trust: number }

/** What a trained eye makes of a shooter's body at time t: early signs are weak, plant foot and hips are strong. */
export function readShooter(c: ShooterCues, t: number, noise: number, rng: Rng, trustEyes = 0.35): AimGuess {
  const hipSeen = smooth(-0.62, -0.2, t), plantSeen = smooth(-0.33, -0.21, t), eye = smooth(-1.3, -0.9, t) * trustEyes * (1 - hipSeen * 0.8);
  const sh = smooth(-0.75, -0.35, t) * trustEyes * (1 - hipSeen * 0.6);
  const parts: [number, number][] = [
    [c.gazeYaw / 1.5, eye], [c.shoulderYaw / 1.15, sh], [c.hipYaw / 1.6, hipSeen * 1.5], [c.plantFootYaw / 1.7, plantSeen * 1.8],
  ];
  const w = parts.reduce((s, p) => s + p[1], 0);
  if (w < 0.02) return { x: 0, high: 0.4, trust: 0 };
  const yaw = parts.reduce((s, p) => s + p[0] * p[1], 0) / w + rng.gauss() * noise;
  const ramp = Math.max(0.35, smooth(-0.6, -0.18, t));
  return { x: Math.tan(yaw / Math.max(ramp, 0.6)) * SPOT_Z, high: c.trunkLean < 0 ? 0.5 - Math.max(-0.5, c.trunkLean * 4) : 0.5 - Math.min(0.5, c.trunkLean * 4), trust: Math.min(1, w / 2) };
}

/** Which side a keeper is really loading for: hips and push leg only. 0 = nothing certain. */
export const readKeeper = (c: KeeperCues): -1 | 0 | 1 => (c.pushLegLoad > 0.22 && c.footTurn > 0.12 ? (c.weightShift > 0 ? 1 : -1) : 0);

/** A clear sideways fake: weight and shoulders go, but the leg is not loaded. 0 = nothing worth reacting to. */
export const looksFaked = (c: KeeperCues): -1 | 0 | 1 => (Math.abs(c.weightShift) > 0.32 && c.pushLegLoad < 0.05 ? (c.weightShift > 0 ? 1 : -1) : 0);
