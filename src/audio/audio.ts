/** All sound is synthesised here: no files, works offline, nothing to license. */
export interface Volumes { master: number; crowd: number; sfx: number }
type Name = 'kick' | 'glove' | 'body' | 'post' | 'net' | 'ground' | 'step' | 'land' | 'whistle' | 'cheer' | 'groan' | 'ooh' | 'tick' | 'confirm' | 'heart' | 'dive';

const SR = 32000;
/** Deterministic noise so buffers are identical on every start. */
export function noise(n: number, seed = 1): Float32Array { const o = new Float32Array(n); let s = seed * 7919 + 1; for (let i = 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; o[i] = (s / 0x3fffffff) - 1; } return o; }
/** State-variable band-pass, returns a new array. */
export function band(x: Float32Array, freq: (i: number) => number, q: number, sr = SR): Float32Array {
  const o = new Float32Array(x.length); let lo = 0, bp = 0;
  for (let i = 0; i < x.length; i++) { const f = 2 * Math.sin(Math.PI * Math.min(0.24, freq(i) / sr)); lo += f * bp; bp += f * (x[i]! - lo - bp / q); o[i] = bp; }
  return o;
}
export function finish(x: Float32Array, peak = 0.9, fade = 0.02, sr = SR): Float32Array {
  let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v));
  const n = Math.min(x.length, Math.floor(fade * sr));
  return x.map((v, i) => (v / m) * peak * Math.min(1, (x.length - 1 - i) / n));
}
const make = (sec: number, f: (t: number, i: number) => number) => { const o = new Float32Array(Math.floor(sec * SR)); for (let i = 0; i < o.length; i++) o[i] = f(i / SR, i); return o; };
const TAU = Math.PI * 2;

/** Many voices singing one vowel: detuned saws through moving formants, plus breath. */
function voices(sec: number, pitch: (t: number) => number, env: (t: number) => number, formants: readonly [number, number][], breath: number, seed: number): Float32Array {
  const n = Math.floor(sec * SR), mix = new Float32Array(n), r = noise(200, seed);
  for (let v = 0; v < 26; v++) {
    const det = 2 ** ((r[v]! * 7) / 12) * (v % 4 === 0 ? 1.9 : 1), late = Math.abs(r[v + 40]!) * 0.16, vib = 4.5 + r[v + 80]! * 1.5; let ph = Math.abs(r[v + 120]!);
    for (let i = 0; i < n; i++) { const t = i / SR; if (t < late) continue; ph += (pitch(t - late) * det * (1 + 0.012 * Math.sin(TAU * vib * t + v))) / SR; ph -= Math.floor(ph); mix[i]! += (ph * 2 - 1) * 0.05; }
  }
  const ns = noise(n, seed + 3), out = new Float32Array(n);
  for (const [f, g] of formants) { const b = band(mix, () => f, 3.2), w = band(ns, () => f, 1.4); for (let i = 0; i < n; i++) out[i]! += (b[i]! + w[i]! * breath) * g; }
  return out.map((v, i) => v * env(i / SR));
}

export const SOUNDS: Readonly<Record<Name, () => Float32Array>> = {
  kick: () => { const n = noise(9000, 2), hi = band(n, () => 2600, 1.2); return finish(make(0.26, (t, i) => Math.sin(TAU * (62 * t + 95 * (1 - Math.exp(-t * 38)) / 38)) * Math.exp(-t * 17) + hi[i]! * 0.9 * Math.exp(-t * 95) + n[i]! * 0.25 * Math.exp(-t * 260))); },
  glove: () => { const b = band(noise(9000, 5), () => 900, 0.9); return finish(make(0.2, (t, i) => b[i]! * Math.exp(-t * 42) + Math.sin(TAU * 130 * t) * Math.exp(-t * 34) * 0.7)); },
  body: () => { const b = band(noise(9000, 6), () => 320, 0.8); return finish(make(0.24, (t, i) => b[i]! * Math.exp(-t * 26) + Math.sin(TAU * 82 * t) * Math.exp(-t * 24))); },
  post: () => finish(make(1.5, (t) => [[431, 1, 3], [1163, 0.7, 4.2], [2242, 0.42, 6.5], [3610, 0.22, 10]].reduce((s, [f = 0, a = 0, d = 0]) => s + Math.sin(TAU * f * t) * a * Math.exp(-t * d), 0) + Math.sin(TAU * 95 * t) * Math.exp(-t * 30))),
  net: () => { const b = band(noise(20000, 8), (i) => 3800 - i * 0.12, 0.8); return finish(make(0.55, (t, i) => b[i]! * Math.min(1, t * 60) * Math.exp(-t * 9) * (0.7 + 0.3 * Math.sin(TAU * 31 * t)))); },
  ground: () => { const b = band(noise(5000, 9), () => 420, 0.7); return finish(make(0.13, (t, i) => b[i]! * Math.exp(-t * 48))); },
  step: () => { const b = band(noise(5000, 11), () => 760, 0.7); return finish(make(0.11, (t, i) => b[i]! * Math.min(1, t * 200) * Math.exp(-t * 52))); },
  land: () => { const b = band(noise(16000, 12), () => 260, 0.7), s = band(noise(16000, 13), () => 1500, 0.7); return finish(make(0.46, (t, i) => b[i]! * Math.exp(-t * 16) + s[i]! * 0.22 * Math.exp(-t * 7))); },
  whistle: () => { let p = 0; const n = noise(24000, 14); return finish(make(0.62, (t, i) => { p += (2750 + 95 * Math.sin(TAU * 34 * t)) / SR; const e = Math.min(1, t * 70) * Math.min(1, (0.62 - t) * 14); return (Math.sin(TAU * p) + 0.35 * Math.sin(TAU * p * 1.052) + n[i]! * 0.14) * e * (0.8 + 0.2 * Math.sin(TAU * 34 * t)); }), 0.6); },
  cheer: () => finish(voices(4.6, (t) => 205 + 40 * Math.min(1, t * 3) - 9 * t, (t) => Math.min(1, t * 7) * Math.exp(-Math.max(0, t - 1.3) * 0.75), [[720, 1], [1180, 0.75], [2500, 0.4]], 1.5, 21), 0.95, 0.6),
  groan: () => finish(voices(2.5, (t) => 172 - 34 * Math.min(1, t * 0.8), (t) => Math.min(1, t * 6) * Math.exp(-Math.max(0, t - 0.5) * 1.5), [[430, 1], [820, 0.6]], 0.7, 31), 0.8, 0.4),
  ooh: () => finish(voices(1.9, (t) => 215 + 55 * Math.sin(Math.min(1, t / 0.7) * Math.PI) - 20 * t, (t) => Math.min(1, t * 8) * Math.exp(-Math.max(0, t - 0.5) * 2), [[380, 1], [760, 0.7]], 0.6, 41), 0.85, 0.3),
  tick: () => finish(make(0.045, (t) => Math.sin(TAU * 1250 * t) * Math.exp(-t * 110)), 0.4, 0.004),
  confirm: () => finish(make(0.16, (t) => (Math.sin(TAU * 620 * t) * Math.exp(-t * 34) + (t > 0.05 ? Math.sin(TAU * 1240 * (t - 0.05)) * Math.exp(-(t - 0.05) * 32) : 0))), 0.45, 0.01),
  dive: () => { const n = noise(14000, 17), w = band(n, (i) => 500 + 900 * Math.sin(Math.min(1, i / 9000) * Math.PI), 0.9), s = band(n, () => 700, 0.7); return finish(make(0.4, (t, i) => w[i]! * Math.min(1, t * 22) * Math.exp(-t * 8) * 0.8 + s[i]! * Math.exp(-t * 60))); },
  heart: () => finish(make(0.5, (t) => Math.sin(TAU * 52 * t) * Math.exp(-t * 20) + (t > 0.2 ? Math.sin(TAU * 46 * (t - 0.2)) * Math.exp(-(t - 0.2) * 22) * 0.75 : 0)), 0.9),
};
/** Seamless loop: chatter-shaped noise whose end is cross-faded into its start. */
export function crowdLoop(sec = 7): Float32Array {
  const n = Math.floor(sec * SR), x = Math.floor(0.8 * SR), src = noise(n + x, 77), a = band(src, () => 480, 0.8), b = band(src, () => 1150, 1.1), c = band(noise(n + x, 78), () => 260, 0.9);
  const y = a.map((v, i) => { const t = i / SR; return v * (0.75 + 0.25 * Math.sin(t * 1.9)) + b[i]! * 0.55 * (0.7 + 0.3 * Math.sin(t * 3.1 + 1)) + c[i]! * 0.5; });
  const o = y.slice(0, n); for (let i = 0; i < x; i++) { const k = i / x; o[i] = y[i]! * Math.sqrt(k) + y[n + i]! * Math.sqrt(1 - k); }
  let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); return o.map((v) => (v / m) * 0.7);
}

export class GameAudio {
  private ctx: AudioContext | null = null; private master!: GainNode; private crowd!: GainNode; private sfx!: GainNode; private bed!: GainNode; private slow!: BiquadFilterNode;
  private readonly buffers = new Map<Name, AudioBuffer>();
  private vol: Volumes = { master: 0.8, crowd: 0.7, sfx: 0.9 }; private tension = 0.3; private rate = 1;

  /** Must be called from a user gesture. Safe to call repeatedly; silently does nothing without WebAudio. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined); return; }
    const Ctx = globalThis.AudioContext as typeof AudioContext | undefined;
    if (!Ctx) return;
    try {
      const c = (this.ctx = new Ctx({ latencyHint: 'interactive' }));
      this.master = c.createGain(); this.crowd = c.createGain(); this.sfx = c.createGain(); this.bed = c.createGain(); this.slow = c.createBiquadFilter(); this.slow.type = 'lowpass'; this.slow.frequency.value = 16000;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.bed.connect(this.crowd); this.crowd.connect(this.slow); this.sfx.connect(this.slow); this.slow.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
      this.volumes(this.vol);
      void this.prepare(c);
    } catch { this.ctx = null; }
  }

  /** Renders buffers in small slices so the first menu tap never stalls a slow phone. */
  private async prepare(c: AudioContext): Promise<void> {
    const wait = () => new Promise((r) => setTimeout(r, 0)), add = (d: Float32Array) => { const b = c.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); return b; };
    for (const n of Object.keys(SOUNDS) as Name[]) { this.buffers.set(n, add(SOUNDS[n]())); await wait(); }
    const s = c.createBufferSource(); s.buffer = add(crowdLoop()); s.loop = true; s.connect(this.bed); this.setTension(this.tension); s.start();
  }

  play(n: Name, gain = 1, pitch = 1): void {
    const b = this.buffers.get(n), c = this.ctx; if (!b || !c || c.state !== 'running') return;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = pitch * this.rate; g.gain.value = gain;
    s.connect(g); g.connect(n === 'cheer' || n === 'groan' || n === 'ooh' ? this.crowd : this.sfx); s.start(); s.onended = () => g.disconnect();
  }
  setTension(v: number): void { this.tension = v; if (this.ctx && this.bed) this.bed.gain.setTargetAtTime(0.16 + v * 0.5, this.ctx.currentTime, 0.35); }
  /** Replay speed: lower and duller. */
  setSlow(on: boolean): void { this.rate = on ? 0.5 : 1; if (this.ctx) this.slow.frequency.setTargetAtTime(on ? 900 : 16000, this.ctx.currentTime, 0.08); }
  volumes(v: Volumes): void {
    this.vol = v; if (!this.ctx) return; const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(v.master, t, 0.03); this.crowd.gain.setTargetAtTime(v.crowd, t, 0.03); this.sfx.gain.setTargetAtTime(v.sfx, t, 0.03);
  }
  suspend(): void { void this.ctx?.suspend().catch(() => undefined); }
  resume(): void { if (this.ctx) void this.ctx.resume().catch(() => undefined); }
}
