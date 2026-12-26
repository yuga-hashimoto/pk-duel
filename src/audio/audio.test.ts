import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bowl, GameAudio, rainLoop, RECORDINGS, seamless, songLoop, SOUNDS } from './audio';

describe('synthesised sounds', () => {
  it.each(Object.keys(SOUNDS) as (keyof typeof SOUNDS)[])('%s is audible, clean and ends silent', (n) => {
    const b = SOUNDS[n](); let peak = 0;
    for (const v of b) { expect(Number.isFinite(v)).toBe(true); peak = Math.max(peak, Math.abs(v)); }
    expect(peak).toBeGreaterThan(0.2); expect(peak).toBeLessThanOrEqual(1); expect(Math.abs(b[b.length - 1]!)).toBeLessThan(0.001);
  });
  it.each([['song', songLoop], ['rain', () => rainLoop(2)]] as const)('the %s loop has no click at its seam', (_, loop) => {
    const b = loop(), typical = Math.max(...Array.from({ length: 500 }, (_, i) => Math.abs(b[i + 5001]! - b[i + 5000]!)));
    expect(Math.abs(b[0]! - b[b.length - 1]!)).toBeLessThan(typical * 2.5);
  });
  it('the echo of the bowl comes late, fades away and differs from ear to ear', () => {
    const sr = 8000, a = bowl(1.9, sr, 81), b = bowl(1.9, sr, 86), power = (x: Float32Array, from: number, to: number) => x.slice(from * sr, to * sr).reduce((n, v) => n + v * v, 0) / (to - from);
    expect(power(a, 0, 0.03)).toBe(0); expect(power(a, 0.1, 0.3)).toBeGreaterThan(power(a, 0.7, 0.9) * 8); expect(power(a, 0.7, 0.9)).toBeGreaterThan(power(a, 1.6, 1.8) * 4); expect(a[a.length - 1]).toBeCloseTo(0, 3); expect(a).not.toEqual(b);
  });
  it('never throws without WebAudio', () => { const a = new GameAudio(); expect(() => { a.unlock(); a.play('kick'); a.setTension(1); a.setSlow(true); a.sing(1); a.hush(true); a.setRain(true); a.rest(true); a.calm(); a.suspend(); }).not.toThrow(); });
});

describe('a loop cut out of a recording', () => {
  it('runs from its end into its start without a step', () => {
    const x = Float32Array.from({ length: 4000 }, (_, i) => Math.sin(i / 7) * (i < 2000 ? 0.2 : 0.9)), o = seamless(x, 500);
    expect(o.length).toBe(3500); expect(o[0]).toBeCloseTo(x[3500]!, 5); expect(o[1000]).toBe(x[1000]);
  });
});

describe('the recordings', () => {
  it.each(RECORDINGS)('%s is shipped with the game', (name) => {
    const bytes = readFileSync(new URL(`../../public/audio/${name}.mp3`, import.meta.url));
    expect(bytes.length).toBeGreaterThan(4000); expect(bytes.length).toBeLessThan(400_000);
  });
});

/** Just enough of WebAudio to see what is played, where to and when. */
function fakeAudio() {
  const sources: Source[] = [];
  class Node { to: Node[] = []; connect(n: Node) { this.to.push(n); return n; } disconnect() { this.to = []; } }
  class Param { value = 0; setTargetAtTime(v: number) { this.value = v; } }
  class Gain extends Node { gain = Object.assign(new Param(), { value: 1 }); }
  class Source extends Node { buffer: { name: string } | null = null; loop = false; playbackRate = new Param(); onended: (() => void) | null = null; startedAt: number | null = null; stoppedAt: number | null = null; start(at = 0) { this.startedAt = at; sources.push(this); } stop(at = 0) { this.stoppedAt = at; } }
  class Context {
    state = 'running'; currentTime = 10; sampleRate = 8000; destination = new Node();
    createGain() { return new Gain(); } createBufferSource() { return new Source(); }
    createBiquadFilter() { return Object.assign(new Node(), { type: '', frequency: new Param() }); }
    createDynamicsCompressor() { return Object.assign(new Node(), { threshold: new Param(), ratio: new Param() }); }
    createStereoPanner() { return Object.assign(new Node(), { pan: new Param() }); }
    createConvolver() { return Object.assign(new Node(), { buffer: null }); }
    createBuffer(channels: number, length: number) { const d = Array.from({ length: channels }, () => new Float32Array(length)); return { name: 'synth', length, numberOfChannels: channels, getChannelData: (k: number) => d[k]! }; }
    decodeAudioData(bytes: ArrayBuffer) { const d = new Float32Array(16000); return Promise.resolve({ name: new TextDecoder().decode(bytes), length: d.length, numberOfChannels: 1, getChannelData: () => d }); }
    resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
  }
  return { Context, sources, Gain };
}
const answer = (url: string) => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(url.replace(/^.*\/|\.mp3$/g, '')).buffer) } as Response);

describe('the stadium', () => {
  afterEach(() => vi.unstubAllGlobals());
  const open = async (get: (url: string) => Promise<Response> = answer) => {
    const fake = fakeAudio(); vi.stubGlobal('AudioContext', fake.Context);
    const a = new GameAudio(get); a.unlock(); await a.ready; return { a, ...fake };
  };
  const played = (sources: { buffer: { name: string } | null; loop: boolean }[]) => sources.filter((s) => !s.loop).map((s) => s.buffer?.name);

  it('plays the recorded whistle, roar and groans', async () => {
    const { a, sources } = await open();
    for (const n of ['whistle', 'fulltime', 'cheer', 'claps', 'ooh', 'groan'] as const) a.play(n);
    expect(played(sources)).toEqual(['whistle', 'fulltime', 'cheer', 'claps', 'ooh', 'groan']);
  });
  it('lies on a murmur of recorded people', async () => {
    const { sources } = await open();
    expect(sources.filter((s) => s.loop)).toHaveLength(4); // two sides of the murmur, the song and the rain
  });
  it('can play something a moment later', async () => {
    const { a, sources } = await open(); a.play('whistle', 1, 1, 0, 0.4);
    expect(sources.at(-1)?.startedAt).toBeCloseTo(10.4);
  });
  it('lets the roar die down before the next kick, but not the whistle', async () => {
    const { a, sources } = await open(); a.play('cheer'); a.play('whistle'); a.calm();
    const [roar, whistle] = sources.slice(-2);
    expect(roar?.stoppedAt).toBeGreaterThan(10); expect(whistle?.stoppedAt).toBeNull();
  });
  it('keeps the other sounds when a recording cannot be fetched', async () => {
    const { a, sources } = await open((url) => (url.includes('cheer') ? Promise.reject(new Error('offline')) : answer(url)));
    a.play('cheer'); a.play('whistle'); a.play('kick');
    expect(played(sources)).toEqual(['whistle', 'synth']);
  });
  it('takes the recordings of the iPhone app, which answers for them with status 0', async () => {
    const { a, sources } = await open(async (url) => ({ ok: false, status: 0, arrayBuffer: (await answer(url)).arrayBuffer }) as Response);
    a.play('cheer'); expect(played(sources)).toEqual(['cheer']);
  });
  it('does not wait for a recording before it can be heard, and the murmur does not burst in', async () => {
    const fake = fakeAudio(); vi.stubGlobal('AudioContext', fake.Context);
    const a = new GameAudio((url) => (url.includes('cheer') ? new Promise<Response>(() => undefined) : answer(url))); a.unlock();
    await vi.waitFor(() => { a.play('kick'); expect(played(fake.sources)).toContain('synth'); }, { timeout: 20_000 });
    const murmur = await vi.waitFor(() => { const s = fake.sources.find((x) => x.loop); expect(s).toBeDefined(); return s!; });
    const bed = murmur.to[0]!.to[0] as InstanceType<typeof fake.Gain>;
    expect(bed.gain.value).toBeLessThan(0.5);
  }, 30_000);
});
