/**
 * Contacts, clicks and songs are synthesised here. The whistle and the voices of the stadium are recordings in
 * public/audio: made-up noise sounded like rain. Where they come from is written in docs/SOUNDS.md.
 */
export interface Volumes { master: number; crowd: number; sfx: number }
type Synth = 'kick' | 'glove' | 'body' | 'post' | 'net' | 'ground' | 'step' | 'land' | 'tick' | 'confirm' | 'heart' | 'dive' | 'jeer';
const RECORDED = ['whistle', 'fulltime', 'cheer', 'claps', 'ooh', 'groan'] as const;
export type Name = Synth | (typeof RECORDED)[number];
/** The murmur of the stands, one stretch for each side. */
const MURMUR = ['crowd-left', 'crowd-right'] as const;
export const RECORDINGS: readonly string[] = [...RECORDED, ...MURMUR];
/** Seconds cut from a recording's end to run into its start. */
const SEAM = 1.2;

/** made by people in the stands */
const PEOPLE: ReadonlySet<Name> = new Set<Name>(['cheer', 'groan', 'ooh', 'claps', 'jeer']);
/** heard inside the head or from the interface, not in the stadium */
const DRY: ReadonlySet<Name> = new Set<Name>(['tick', 'confirm', 'heart', 'dive', 'step']);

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

export const SOUNDS: Readonly<Record<Synth, () => Float32Array>> = {
  kick: () => { const n = noise(9000, 2), hi = band(n, () => 2600, 1.2); return finish(make(0.26, (t, i) => Math.sin(TAU * (62 * t + 95 * (1 - Math.exp(-t * 38)) / 38)) * Math.exp(-t * 17) + hi[i]! * 0.9 * Math.exp(-t * 95) + n[i]! * 0.25 * Math.exp(-t * 260))); },
  glove: () => { const b = band(noise(9000, 5), () => 900, 0.9); return finish(make(0.2, (t, i) => b[i]! * Math.exp(-t * 42) + Math.sin(TAU * 130 * t) * Math.exp(-t * 34) * 0.7)); },
  body: () => { const b = band(noise(9000, 6), () => 320, 0.8); return finish(make(0.24, (t, i) => b[i]! * Math.exp(-t * 26) + Math.sin(TAU * 82 * t) * Math.exp(-t * 24))); },
  post: () => finish(make(1.5, (t) => [[431, 1, 3], [1163, 0.7, 4.2], [2242, 0.42, 6.5], [3610, 0.22, 10]].reduce((s, [f = 0, a = 0, d = 0]) => s + Math.sin(TAU * f * t) * a * Math.exp(-t * d), 0) + Math.sin(TAU * 95 * t) * Math.exp(-t * 30))),
  net: () => { const b = band(noise(20000, 8), (i) => 3800 - i * 0.12, 0.8); return finish(make(0.55, (t, i) => b[i]! * Math.min(1, t * 60) * Math.exp(-t * 9) * (0.7 + 0.3 * Math.sin(TAU * 31 * t)))); },
  ground: () => { const b = band(noise(5000, 9), () => 420, 0.7); return finish(make(0.13, (t, i) => b[i]! * Math.exp(-t * 48))); },
  step: () => { const b = band(noise(5000, 11), () => 760, 0.7); return finish(make(0.11, (t, i) => b[i]! * Math.min(1, t * 200) * Math.exp(-t * 52))); },
  land: () => { const b = band(noise(16000, 12), () => 260, 0.7), s = band(noise(16000, 13), () => 1500, 0.7); return finish(make(0.46, (t, i) => b[i]! * Math.exp(-t * 16) + s[i]! * 0.22 * Math.exp(-t * 7))); },
  tick: () => finish(make(0.045, (t) => Math.sin(TAU * 1250 * t) * Math.exp(-t * 110)), 0.4, 0.004),
  confirm: () => finish(make(0.16, (t) => (Math.sin(TAU * 620 * t) * Math.exp(-t * 34) + (t > 0.05 ? Math.sin(TAU * 1240 * (t - 0.05)) * Math.exp(-(t - 0.05) * 32) : 0))), 0.45, 0.01),
  dive: () => { const n = noise(14000, 17), w = band(n, (i) => 500 + 900 * Math.sin(Math.min(1, i / 9000) * Math.PI), 0.9), s = band(n, () => 700, 0.7); return finish(make(0.4, (t, i) => w[i]! * Math.min(1, t * 22) * Math.exp(-t * 8) * 0.8 + s[i]! * Math.exp(-t * 60))); },
  /** whistling at the taker of the other side */
  jeer: () => {
    const r = noise(90, 61), o = make(2.8, () => 0);
    for (let k = 0; k < 11; k++) { const from = Math.abs(r[k]!) * 1.7, len = 0.35 + Math.abs(r[k + 20]!) * 0.7, f0 = 1750 + r[k + 40]! * 420, a = 0.3 + Math.abs(r[k + 60]!) * 0.7; let ph = 0; for (let i = Math.floor(from * SR); i < o.length && i < (from + len) * SR; i++) { const u = (i / SR - from) / len; ph += (f0 * (1 + 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.25)) + 0.006 * Math.sin(u * 60 + k))) / SR; o[i]! += Math.sin(TAU * ph) * a * Math.max(0, Math.sin(Math.PI * u)) ** 0.6; } }
    const low = voices(2.8, (t) => 128 - 6 * t, (t) => Math.min(1, t * 3) * Math.exp(-Math.max(0, t - 1.4) * 1.6), [[330, 1], [700, 0.5]], 0.6, 63); return finish(o.map((v, i) => v * 0.05 * Math.min(1, i / 4000) + low[i]! * 0.5), 0.7, 0.4);
  },
  heart: () => finish(make(0.5, (t) => Math.sin(TAU * 52 * t) * Math.exp(-t * 20) + (t > 0.2 ? Math.sin(TAU * 46 * (t - 0.2)) * Math.exp(-(t - 0.2) * 22) * 0.75 : 0)), 0.9),
};
const BEAT = 60 / 112;
/** The song of the home end, sixteen beats that loop: a simple tune on "oh" sung by everybody a little early or late, and hands on the off-beats. [beat, length, semitones] */
const TUNE: readonly (readonly [number, number, number])[] = [[0, 1.4, 0], [1.5, 0.5, 0], [2, 1, 4], [3, 1, 2], [4, 1.8, 0], [6, 1, -3], [7, 1, -5], [8, 1.4, 0], [9.5, 0.5, 0], [10, 1, 4], [11, 1, 7], [12, 2.6, 5]];
export function songLoop(): Float32Array {
  const n = Math.floor(16 * BEAT * SR), o = new Float32Array(n), oh = voices(1.7, () => 165, (t) => Math.min(1, t * 9), [[430, 1], [840, 0.7], [2300, 0.12]], 0.5, 91), bang = band(noise(9000, 92), () => 1300, 0.8), r = noise(60, 93);
  for (const [at, len, semi] of TUNE) {
    const speed = 2 ** (semi / 12), dur = len * BEAT;
    for (const late of [0, 0.021, 0.047]) { const from = Math.floor((at * BEAT + late) * SR); for (let i = 0; i < (dur + 0.12) * SR; i++) { const p = i * speed, j = Math.floor(p); if (j + 1 >= oh.length) break; const t = i / SR; o[(from + i) % n]! += (oh[j]! + (oh[j + 1]! - oh[j]!) * (p - j)) * Math.min(1, t * 14) * Math.min(1, Math.max(0, (dur + 0.12 - t) * 7)); } }
  }
  let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) o[i]! /= m;
  for (let b = 1; b < 16; b += 2) for (let k = 0; k < 9; k++) { const from = Math.floor((b * BEAT + Math.abs(r[(b * 3 + k) % 60]!) * 0.045) * SR), cut = 90 * k; for (let i = 0; i < 2600; i++) o[(from + i) % n]! += bang[(i + cut) % 9000]! * Math.exp(-i / 420) * 0.16; }
  m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); return o.map((v) => (v / m) * 0.75);
}
/** Rain on roofs, grass and jackets. */
export function rainLoop(sec = 3.4): Float32Array {
  const n = Math.floor(sec * SR), x = Math.floor(0.4 * SR), src = noise(n + x, 71), p = noise(n + x, 72), a = band(src, () => 3400, 0.7), d = band(src.map((v, i) => (Math.abs(p[i]!) < 0.0016 ? v * 14 : 0)), () => 1900, 2.2), y = a.map((v, i) => v * 0.6 + d[i]!);
  const o = y.slice(0, n); for (let i = 0; i < x; i++) { const k = i / x; o[i] = y[i]! * Math.sqrt(k) + y[n + i]! * Math.sqrt(1 - k); }
  let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); return o.map((v) => (v / m) * 0.7);
}
/** A stretch of a recording that runs from its end into its start: the last `fade` samples are laid over the first ones. */
export function seamless(x: Float32Array, fade: number): Float32Array {
  const n = x.length - fade, o = x.slice(0, n);
  for (let i = 0; i < fade; i++) { const k = i / fade; o[i] = x[i]! * Math.sqrt(k) + x[n + i]! * Math.sqrt(1 - k); }
  return o;
}
/** What a bowl of concrete does to a bang: silence, a few hard echoes from the stands, then a tail that gets duller. */
export function bowl(sec: number, sr: number, seed: number): Float32Array {
  const n = Math.floor(sec * sr), src = noise(n, seed), r = noise(24, seed + 1), o = new Float32Array(n), start = 0.038 * sr; let low = 0;
  for (let i = Math.floor(start); i < n; i++) { const t = i / sr, k = 0.62 * Math.exp(-t * 2.1) + 0.05; low += (src[i]! - low) * k; o[i] = low * Math.exp(-t * 3.1) * Math.min(1, (t - 0.038) * 22) * Math.min(1, (sec - t) * 6); }
  for (let e = 0; e < 7; e++) { const at = Math.floor((0.044 + 0.034 * e + Math.abs(r[e]!) * 0.02) * sr); for (let i = 0; i < 0.004 * sr; i++) o[at + i]! += src[i + e * 50]! * 0.55 * Math.exp(-e * 0.42) * (1 - i / (0.004 * sr)); }
  return o;
}

export class GameAudio {
  private ctx: AudioContext | null = null; private master!: GainNode; private crowd!: GainNode; private sfx!: GainNode; private bed!: GainNode; private slow!: BiquadFilterNode; private song!: GainNode; private rain!: GainNode; private echo: GainNode | null = null;
  private readonly buffers = new Map<Name, AudioBuffer>();
  private vol: Volumes = { master: 0.8, crowd: 0.7, sfx: 0.9 }; private tension = 0.3; private rate = 1; private singing = 0; private hushed = false; private resting = false; private wet = false;
  /** voices that are still shouting */
  private readonly loud = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>();
  /** settles when everything has been rendered and fetched */
  ready: Promise<void> = Promise.resolve();

  constructor(private readonly get: (url: string) => Promise<Response> = (url) => fetch(url)) {}

  /** Must be called from a user gesture. Safe to call repeatedly; silently does nothing without WebAudio. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined); return; }
    const Ctx = globalThis.AudioContext as typeof AudioContext | undefined;
    if (!Ctx) return;
    try {
      const c = (this.ctx = new Ctx({ latencyHint: 'interactive' }));
      this.master = c.createGain(); this.crowd = c.createGain(); this.sfx = c.createGain(); this.bed = c.createGain(); this.slow = c.createBiquadFilter(); this.slow.type = 'lowpass'; this.slow.frequency.value = 16000;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.song = c.createGain(); this.rain = c.createGain(); this.bed.gain.value = this.song.gain.value = this.rain.gain.value = 0;
      this.bed.connect(this.crowd); this.song.connect(this.crowd); this.rain.connect(this.crowd); this.crowd.connect(this.slow); this.sfx.connect(this.slow); this.slow.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
      this.volumes(this.vol);
      this.ready = this.prepare(c);
    } catch { this.ctx = null; }
  }

  private async recording(c: AudioContext, name: string): Promise<AudioBuffer | null> {
    try {
      const r = await this.get(`audio/${name}.mp3`);
      // The iPhone app answers for its own sound files with status 0, all bytes included. Bad bytes fail to decode anyway.
      return r.ok || r.status === 0 ? await c.decodeAudioData(await r.arrayBuffer()) : null;
    } catch { return null; } // that one sound stays away, the game goes on
  }
  /** Fetches the recordings and meanwhile renders the rest in small slices, so the first menu tap never stalls a slow phone. */
  private async prepare(c: AudioContext): Promise<void> {
    const wait = () => new Promise((r) => setTimeout(r, 0)), add = (d: Float32Array, sr = SR) => { const b = c.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); return b; };
    const loop = (b: AudioBuffer, to: AudioNode, pan: number) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; this.aside(s, pan).connect(to); s.start(); };
    // The recordings arrive when they arrive: on a bad connection nothing else waits for them.
    const fetched = Promise.all([
      ...RECORDED.map(async (n) => { const b = await this.recording(c, n); if (b) this.buffers.set(n, b); }),
      // Two stretches of different length left and right: the murmur is wide and never repeats audibly.
      ...MURMUR.map(async (n, side) => { const b = await this.recording(c, n); if (b) { loop(add(seamless(b.getChannelData(0), Math.floor(SEAM * b.sampleRate)), b.sampleRate), this.bed, side ? 0.75 : -0.75); this.settle(0.4); } }),
    ]);
    for (const n of Object.keys(SOUNDS) as Synth[]) { this.buffers.set(n, add(SOUNDS[n]())); await wait(); }
    const hall = c.createBuffer(2, Math.floor(1.9 * c.sampleRate), c.sampleRate); for (const k of [0, 1]) { hall.getChannelData(k).set(bowl(1.9, c.sampleRate, 81 + k * 5).subarray(0, hall.length)); await wait(); }
    const room = c.createConvolver(); room.buffer = hall; this.echo = c.createGain(); this.echo.gain.value = 1; this.echo.connect(room); room.connect(this.slow);
    loop(add(songLoop()), this.song, -0.15); await wait(); loop(add(rainLoop()), this.rain, 0); this.settle(0.4);
    await fetched;
  }
  /** Puts a source to the left (-1) or right (1). */
  private aside(from: AudioNode, pan: number): AudioNode {
    const c = this.ctx!; if (!pan || typeof c.createStereoPanner !== 'function') return from;
    const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); from.connect(p); return p;
  }

  /** `pan`: -1 left .. 1 right. `delay`: seconds from now. */
  play(n: Name, gain = 1, pitch = 1, pan = 0, delay = 0): void {
    const b = this.buffers.get(n), c = this.ctx; if (!b || !c || c.state !== 'running') return;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = pitch * this.rate; g.gain.value = gain;
    const people = PEOPLE.has(n), out = this.aside(g, pan); s.connect(g); out.connect(people ? this.crowd : this.sfx);
    // The stands answer: loud things more than quiet ones, the clicks of the menu not at all.
    let e: GainNode | null = null;
    if (this.echo && !DRY.has(n)) { e = c.createGain(); e.gain.value = (people ? 0.3 * this.vol.crowd : 0.42 * this.vol.sfx) * Math.min(1, gain); out.connect(e); e.connect(this.echo); }
    const voice = people ? { source: s, gain: g } : null; if (voice) this.loud.add(voice);
    s.onended = () => { if (voice) this.loud.delete(voice); g.disconnect(); out.disconnect(); e?.disconnect(); };
    s.start(c.currentTime + delay);
  }
  /** The stands settle down for the next kick. */
  calm(): void {
    const c = this.ctx; if (!c) return;
    for (const { source, gain } of this.loud) { gain.gain.setTargetAtTime(0, c.currentTime, 0.35); source.stop(c.currentTime + 1.5); }
    this.loud.clear();
  }
  private settle(slow: number): void {
    if (!this.ctx || !this.bed) return; const t = this.ctx.currentTime, h = this.resting ? 0.35 : this.hushed ? 0.42 : 1, singing = this.hushed || this.resting ? 0 : this.singing * 0.14;
    this.bed.gain.setTargetAtTime((0.11 + this.tension * 0.36) * h, t, slow); this.song.gain.setTargetAtTime(singing, t, singing ? slow * 2.4 : 0.22); this.rain.gain.setTargetAtTime(this.wet ? 0.13 : 0, t, 0.5);
  }
  setTension(v: number): void { this.tension = v; this.settle(0.35); }
  /** 0..1 how loud the home end sings between the kicks. */
  sing(v: number): void { this.singing = v; this.settle(0.5); }
  /** A whole stadium holds its breath while the taker runs. */
  hush(on: boolean): void { if (on === this.hushed) return; this.hushed = on; this.settle(on ? 0.3 : 0.06); }
  /** The game is paused: everything steps back until it goes on. */
  rest(on: boolean): void { if (on === this.resting) return; this.resting = on; this.settle(0.3); }
  setRain(on: boolean): void { this.wet = on; this.settle(0.5); }
  /** Slowed time: lower and duller. `dull`: the highest tone that still comes through, Hz. */
  setSlow(on: boolean, dull = 900): void { this.rate = on ? 0.5 : 1; if (this.ctx) this.slow.frequency.setTargetAtTime(on ? dull : 16000, this.ctx.currentTime, 0.08); }
  volumes(v: Volumes): void {
    this.vol = v; if (!this.ctx) return; const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(v.master, t, 0.03); this.crowd.gain.setTargetAtTime(v.crowd, t, 0.03); this.sfx.gain.setTargetAtTime(v.sfx, t, 0.03);
  }
  suspend(): void { void this.ctx?.suspend().catch(() => undefined); }
  resume(): void { if (this.ctx) void this.ctx.resume().catch(() => undefined); }
}
