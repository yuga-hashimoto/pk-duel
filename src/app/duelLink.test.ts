import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueueMsg } from '../core/account';
import type { PkWorld } from '../core/world';
import { DuelLink, type LinkState } from './duelLink';

/** A line whose other end is the test. */
class Line {
  static readonly OPEN = 1; static all: Line[] = [];
  readyState = 0; sent: Record<string, unknown>[] = []; onopen: (() => void) | null = null; onclose: (() => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null;
  constructor(readonly url: string) { Line.all.push(this); }
  send(s: string): void { this.sent.push(JSON.parse(s) as Record<string, unknown>); }
  open(): void { this.readyState = 1; this.onopen?.(); }
  say(m: QueueMsg): void { this.onmessage?.({ data: JSON.stringify(m) }); }
  close(): void { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.(); }
}

describe('looking for an opponent', () => {
  let told: LinkState[], link: DuelLink; const last = () => told[told.length - 1], line = () => Line.all[Line.all.length - 1]!;
  beforeEach(() => { vi.useFakeTimers(); Line.all = []; told = []; vi.stubGlobal('WebSocket', Line); vi.stubGlobal('location', { href: 'https://play.test/' }); link = new DuelLink({} as PkWorld, 'me', (s) => told.push(s)); });
  afterEach(() => { link.close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('asks again with the same code when the line breaks before the server has answered', () => {
    link.seek({ mode: 'friend', code: '1234' }); line().close(); expect(last()).toEqual({ at: 'seeking', code: null });
    vi.advanceTimersByTime(2000); expect(Line.all.length).toBe(2); line().open(); expect(line().sent[0]).toMatchObject({ token: 'me', mode: 'friend', code: '1234' });
    line().say({ k: 'room', id: 'r1', ticket: 't' }); expect(line().url).toContain('/api/room/r1'); expect(told.some((s) => s.at === 'failed')).toBe(false);
  });
  it('says so when there is no line at all, after a few tries', () => {
    link.seek({ mode: 'ranked', venue: 'street' }); for (let i = 0; i < 10 && last()?.at !== 'failed'; i++) { line().close(); vi.advanceTimersByTime(2000); }
    expect(last()).toEqual({ at: 'failed', why: 'offline' }); expect(Line.all.length).toBe(4); vi.advanceTimersByTime(20_000); expect(Line.all.length).toBe(4);
  });
  it('never swaps a code that may already be with a friend', () => {
    link.seek({ mode: 'friend' }); line().open(); line().say({ k: 'waiting', code: '7777' }); expect(last()).toEqual({ at: 'seeking', code: '7777' });
    line().close(); expect(last()).toEqual({ at: 'failed', why: 'offline' }); vi.advanceTimersByTime(5000); expect(Line.all.length).toBe(1);
  });
  it('takes a refusal as an answer, and stops when the player gives up', () => {
    link.seek({ mode: 'friend', code: '0000' }); line().open(); line().say({ k: 'fail', why: 'code' }); vi.advanceTimersByTime(5000); expect(last()).toEqual({ at: 'failed', why: 'code' }); expect(Line.all.length).toBe(1);
    const other = new DuelLink({} as PkWorld, 'me', () => undefined); other.seek({ mode: 'ranked', venue: 'street' }); line().close(); other.close(); vi.advanceTimersByTime(5000); expect(Line.all.length).toBe(2);
  });
});
