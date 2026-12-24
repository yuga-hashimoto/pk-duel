import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { STARTER_CARDS, STARTERS } from '../src/core/cards';
import type { MatchReport } from '../src/core/duel/room';
import { PRICE, REWARD, START } from '../src/core/economy';
import { table } from '../src/i18n';
import { validSquad } from '../src/core/cards';
import { Accounts } from './accounts';
import { houseTeam } from './house';

/** The little of the Cloudflare SQL interface that is used, on Node's own SQLite. */
function storage(): SqlStorage {
  const db = new DatabaseSync(':memory:');
  return { exec(q: string, ...v: SQLInputValue[]) { if (/^\s*CREATE/.test(q)) { db.exec(q); return { toArray: () => [], one: () => null }; } const rows = db.prepare(q).all(...v); return { toArray: () => rows, one: () => rows[0] }; } } as unknown as SqlStorage;
}
const DAY = 86_400_000, NOON = Date.parse('2026-12-24T03:00:00Z');
let t: number, a: Accounts; const id = (token: string) => token.split('.')[0]!;
beforeEach(() => { t = NOON; a = new Accounts(storage(), () => t); });
const report = (p: Partial<MatchReport> = {}): MatchReport => ({ winner: 0, reason: 'score', score: [4, 2], kicks: 9, tally: [{ goals: 4, saves: 2, signature: 1 }, { goals: 2, saves: 1, signature: 0 }], ...p });

describe('accounts', () => {
  it('start with a team, coins, a free ten and pay for the visit once a day', async () => {
    const { token, profile: p } = await a.join('  ねこ\u0000  太郎 '); expect(p.name).toBe('ねこ 太郎'); expect(p.squad).toEqual(STARTERS); expect(p.owned).toEqual(STARTER_CARDS); expect(p.tickets).toBe(START.tickets);
    expect(p.coins).toBe(START.coins + REWARD.visit); expect(p.news.visit).toBe(REWARD.visit); expect(p.goals).toHaveLength(3);
    expect(a.profile(id(token))!.coins).toBe(p.coins); t += DAY; expect(a.profile(id(token))!.coins).toBe(p.coins + REWARD.visit);
  });
  it('open only with the right secret', async () => {
    const { token } = await a.join(null); expect(await a.auth(token)).toBe(id(token));
    for (const bad of [null, '', id(token), token.slice(0, -1) + (token.endsWith('0') ? '1' : '0'), `${'0'.repeat(16)}.${token.split('.')[1]}`, "' OR 1=1 --"]) expect(await a.auth(bad)).toBeNull();
  });
  it('take only teams of owned cards, and clean names', async () => {
    const me = id((await a.join('x')).token); expect(a.squad(me, { ...STARTERS, keeper: 'ashura' })).toBe(false); expect(a.squad(me, { keeper: 'mizuno', takers: [...STARTERS.takers].reverse(), extra: 1 })).toBe(true); expect(a.profile(me)!.squad).toEqual({ keeper: 'mizuno', takers: [...STARTERS.takers].reverse() });
    expect(a.rename(me, ' \n ')).toBe(false); expect(a.rename(me, 'あ'.repeat(40))).toBe(true); expect(a.profile(me)!.name).toHaveLength(12);
  });
});

describe('draws', () => {
  it('cost coins once, even when the request is repeated', async () => {
    const me = id((await a.join('x')).token), before = a.profile(me)!.coins, r = a.draw(me, 1, 'key-00000001'); if (typeof r === 'string') throw new Error(r);
    expect(r.cards).toHaveLength(1); expect(r.profile.coins).toBeGreaterThanOrEqual(before - PRICE.one); const again = a.draw(me, 1, 'key-00000001'); if (typeof again === 'string') throw new Error(again);
    expect(again.cards).toEqual(r.cards); expect(again.profile.coins).toBe(r.profile.coins); expect(a.profile(me)!.pity).toBe(r.profile.pity);
  });
  it('use the ticket first and stop when the coins are gone', async () => {
    const me = id((await a.join('x')).token), r = a.draw(me, 10, 'ten-00000001'); if (typeof r === 'string') throw new Error(r);
    expect(r.cards).toHaveLength(10); expect(r.profile.tickets).toBe(0); expect(r.profile.coins).toBeGreaterThanOrEqual(START.coins); expect(a.draw(me, 10, 'ten-00000002')).toBe('coins');
    let n = 0; while (typeof a.draw(me, 1, `single-${n}-xx`) !== 'string' && n < 60) n++; expect(a.profile(me)!.coins).toBeLessThan(PRICE.one);
    for (const [x, k] of [[2, 'key-00000009'], [1, 'short'], ['10', 'key-00000009'], [1, 9]]) expect(a.draw(me, x, k)).toBe('bad');
  });
});

describe('matches', () => {
  it('are booked once, with rating, coins and goals of the day', async () => {
    const [x, y] = [id((await a.join('x')).token), id((await a.join('y')).token)], p = [a.info(x)!, a.info(y)!] as const, c = a.profile(x)!.coins;
    const r = a.settle('m1', p, report(), { cpu: null, friendly: false }); expect(a.settle('m1', p, report(), { cpu: null, friendly: false })).toEqual(r);
    expect(r[0]!.delta).toBeGreaterThan(0); expect(r[1]!.delta).toBeLessThan(0); expect(a.profile(x)).toMatchObject({ wins: 1, losses: 0, streak: 1, rating: 1000 + r[0]!.delta, coins: c + r[0]!.coins }); expect(r[0]!.coins).toBeGreaterThanOrEqual(REWARD.win); expect(a.profile(y)!.losses).toBe(1);
  });
  it('pay nothing for walking out, half against the CPU, and nothing at all between friends', async () => {
    const [x, y] = [id((await a.join('x')).token), id((await a.join('y')).token)], p = [a.info(x)!, a.info(y)!] as const;
    expect(a.settle('f', p, report(), { cpu: null, friendly: true })).toEqual([null, null]); expect(a.profile(x)!.rating).toBe(1000);
    expect(a.settle('l', p, report({ reason: 'left', kicks: 0, tally: [{ goals: 0, saves: 0, signature: 0 }, { goals: 0, saves: 0, signature: 0 }] }), { cpu: null, friendly: false })[1]!.coins).toBe(0);
    const c = a.settle('c', p, report({ winner: 1 }), { cpu: 1, friendly: false }); expect(c[1]).toBeNull(); expect(c[0]!.coins).toBeGreaterThanOrEqual(REWARD.loss / 2); expect(a.profile(y)!.wins).toBe(0);
  });
  it('against the CPU on the device pay five times a day', async () => { const me = id((await a.join('x')).token), c = a.profile(me)!.coins; for (let i = 0; i < 9; i++) a.cpuMatch(me); expect(a.profile(me)).toMatchObject({ coins: c + REWARD.cpuMatches * REWARD.cpuMatch, cpuLeft: 0 }); });
});

describe('teams of the house', () => {
  it('are complete, fit the rating and have a name in both languages', () => {
    for (let r = 700; r < 2000; r += 50) for (const x of [0, 0.4, 0.99]) { const h = houseTeam(r, () => x); expect(validSquad(h.squad, h.levels), h.name).toBe(true); expect(Object.keys(table)).toContain(h.id.replace(':', '_')); }
    expect(houseTeam(1700, () => 0).rating).toBeGreaterThan(houseTeam(900, () => 0).rating);
  });
});

describe('ranking', () => {
  it('lists who played this season, in order, and starts anew every month', async () => {
    const ids: string[] = []; for (let i = 0; i < 6; i++) ids.push(id((await a.join(`p${i}`)).token));
    for (let i = 0; i < 5; i++) for (let j = 0; j < i; j++) a.settle(`${i}${j}`, [a.info(ids[i]!)!, a.info(ids[j]!)!], report(), { cpu: null, friendly: false });
    const r = a.ranking(ids[2]!); expect(r.rows.map((x) => x.name)).toEqual(['p4', 'p3', 'p2', 'p1', 'p0']); expect(r.mine).toBe(3); expect(r.rows[2]!.me).toBe(true); expect(r.players).toBe(5); expect(a.ranking(ids[5]!).mine).toBeNull();
    const top = a.profile(ids[4]!)!; t = Date.parse('2027-01-02T00:00:00Z'); const next = a.profile(ids[4]!)!;
    expect(next.news.season).toMatchObject({ id: '2026-12' }); expect(next.rating).toBe(Math.round(1000 + (top.rating - 1000) / 2)); expect(next.coins).toBe(top.coins + next.news.season!.prize + REWARD.visit); expect(a.profile(ids[4]!)!.news.season).toBeUndefined();
    expect(a.ranking(ids[4]!).rows).toHaveLength(0);
  });
});
