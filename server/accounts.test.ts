import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { cardOf, STARTER_CARDS, STARTERS } from '../src/core/cards';
import type { MatchReport } from '../src/core/duel/room';
import { POINTS, PRICE, REFILL, REWARD, ROAD, START, streakBonus } from '../src/core/economy';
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
  const two = async () => { const [x, y] = [id((await a.join('x')).token), id((await a.join('y')).token)]; return [x, y, [a.info(x)!, a.info(y)!] as const] as const; };
  /** no goals of the day in the way */
  const quiet = { goals: 0, saves: 0, signature: 0 }, dull = (p: Partial<MatchReport> = {}) => report({ tally: [quiet, quiet], ...p }), coins = (who: string) => a.profile(who)!.coins, ranked = { cpu: null, friendly: false, stake: 50 } as const;
  it('take the stake of both beforehand and give it to the winner, once', async () => {
    const [x, y, p] = await two(), c = coins(x), d = coins(y); expect(a.stake('m1', [x, y], 50)).toEqual([]); expect([coins(x), coins(y)]).toEqual([c - 50, d - 50]);
    const r = a.settle('m1', p, report(), ranked), day = r[0]!.coins - 50; expect(a.settle('m1', p, report(), ranked)).toEqual(r); expect(day % REWARD.goal).toBe(0);
    expect(r[0]!.delta).toBeGreaterThan(0); expect(r[1]!.delta).toBeLessThan(0); expect(a.profile(x)).toMatchObject({ wins: 1, losses: 0, streak: 1, rating: 1000 + r[0]!.delta, coins: c + 50 + day }); expect(a.profile(y)).toMatchObject({ losses: 1, coins: d + r[1]!.coins }); expect(r[1]!.coins % REWARD.goal).toBe(-50 % REWARD.goal);
  });
  it('need the stake from everybody, or nobody pays', async () => {
    const [x, y] = await two(), c = coins(x); a.draw(y, 1, 'key-00000001'); while (coins(y) >= PRICE.one) a.draw(y, 1, `key-0000${coins(y)}-${Math.random()}`); expect(a.stake('m', [x, y], 200)).toEqual([y]); expect(coins(x)).toBe(c); expect(a.stake('m', [x], 0)).toEqual([]); expect(coins(x)).toBe(c);
  });
  it('give the stake back when they never began or never came to an end', async () => {
    const [x, y, p] = await two(), c = coins(x); a.stake('m', [x, y], 200); a.refund('m'); expect(coins(x)).toBe(c); a.refund('m'); expect(coins(x)).toBe(c);
    a.stake('n', [x, y], 200); t += 29 * 60_000; expect(coins(x)).toBe(c - 200); t += 2 * 60_000; expect(coins(x)).toBe(c); expect(coins(x)).toBe(c);
    // It ends after all: now the stake is taken, and only once.
    const late = a.settle('n', p, dull({ winner: 1 }), { ...ranked, stake: 200 }), day = [late[0]!.coins + 200, late[1]!.coins - 200] as const; for (const d of day) expect([0, 100, 200, 300]).toContain(d); expect([coins(x), coins(y)]).toEqual([c - 200 + day[0], c + 200 + day[1]]);
  });
  it('pay more for every win in a row, and a good card for every third', async () => {
    const [x, , p] = await two(); const count = () => Object.values(a.profile(x)!.owned).reduce((s, n) => s + n, 0), owned = count(), got: (number | null)[] = [];
    for (let i = 1; i <= 7; i++) { a.stake(`w${i}`, [x], 200); const r = a.settle(`w${i}`, p, dull(), { cpu: 1, friendly: false, stake: 200 })[0]!; expect(r).toMatchObject({ streak: i, bonus: streakBonus(200, i) }); got.push(r.card && cardOf(r.card.id)!.rarity); }
    expect([1, 2, 3, 6, 7, 20].map((n) => streakBonus(200, n))).toEqual([0, 40, 80, 200, 200, 200]); expect(got.map((g) => g !== null)).toEqual([false, false, true, false, false, true, false]); expect(got.every((g) => g === null || g >= 3)).toBe(true); expect(count()).toBe(owned + 2);
    a.stake('end', [x], 200); expect(a.settle('end', p, dull({ winner: 1 }), { cpu: 1, friendly: false, stake: 200 })[0]).toMatchObject({ streak: 0, bonus: 0, card: null }); expect(a.profile(x)!.streak).toBe(0);
  });
  it('do not count when the other one never came: the stake goes back', async () => {
    const [x, y, p] = await two(), c = coins(x); a.stake('gone', [x, y], 200); expect(a.settle('gone', p, dull({ reason: 'absent', kicks: 0 }), { ...ranked, stake: 200 })).toEqual([null, null]); expect([coins(x), coins(y)]).toEqual([c, coins(y)]); expect(a.profile(y)).toMatchObject({ coins: c, losses: 0, rating: 1000 }); expect(a.profile(x)!.wins).toBe(0);
  });
  it('cost the stake when walking out, and nothing at all between friends', async () => {
    const [x, y, p] = await two(), c = coins(x); expect(a.settle('f', p, report(), { cpu: null, friendly: true, stake: 0 })).toEqual([null, null]); expect(a.profile(x)).toMatchObject({ rating: 1000, coins: c });
    a.stake('l', [x, y], 50); expect(a.settle('l', p, dull({ reason: 'left', kicks: 0, winner: 1 }), ranked)[0]!.coins).toBe(-50); expect(coins(x)).toBe(c - 50);
    a.stake('c', [x], 50); const r = a.settle('c', p, dull({ winner: 1 }), { ...ranked, cpu: 1 }); expect(r[1]).toBeNull(); expect(r[0]!.coins).toBe(-50); expect(a.profile(y)!.wins).toBe(1);
  });
  it('free coins come every few hours and are not saved up', async () => {
    const x = id((await a.join('x')).token), c = coins(x); expect(a.refill(x)).toBe(true); expect(a.refill(x)).toBe(false); expect(a.profile(x)).toMatchObject({ coins: c + REFILL.coins, refillAt: t + REFILL.every }); t += REFILL.every * 2.5; expect(a.refill(x)).toBe(true); expect(a.refill(x)).toBe(false); expect(coins(x)).toBe(c + 2 * REFILL.coins);
  });
  it('move you along the road of the season; its gifts are taken once and it starts again every month', async () => {
    const [x, , p] = await two(); expect(a.road(x)).toMatchObject({ coins: 0, tickets: 0, cards: [] });
    for (let i = 0; i < 8; i++) a.settle(`s${i}`, p, dull(), { cpu: 1, friendly: false, stake: 50 }); const before = a.profile(x)!; expect(before.road.points).toBeGreaterThanOrEqual(8 * (POINTS.match + POINTS.win)); expect(before.road.points).toBeLessThan(ROAD[2]!.at + 60);
    const r = a.road(x), steps = ROAD.filter((s) => s.at <= before.road.points); expect(r.cards.length).toBe(steps.filter((s) => s.card).length); expect(cardOf(r.cards[0]!.id)!.rarity).toBeGreaterThanOrEqual(3); expect(r.profile.coins).toBe(before.coins + r.coins); expect(r.profile.road.taken).toBe(steps.length); expect(a.road(x)).toMatchObject({ coins: 0, cards: [] });
    for (let i = 0; i < 6; i++) a.settle(`u${i}`, p, dull(), { cpu: 1, friendly: false, stake: 50 }); const old = a.profile(x)!, due = ROAD.filter((s) => s.at <= old.road.points).slice(old.road.taken); expect(due.length).toBeGreaterThan(0);
    // What was not picked up by the end of the month is handed over by itself.
    t = Date.parse('2027-01-02T00:00:00Z'); const next = a.profile(x)!; expect(next.road).toEqual({ points: 0, taken: 0 }); expect(next.news.season!.left.coins).toBeGreaterThanOrEqual(due.reduce((n, s) => n + (s.coins ?? 0), 0)); expect(next.coins).toBe(old.coins + next.news.season!.prize + next.news.season!.left.coins + REWARD.visit);
  });
  it('open the tables of an older version without losing anybody', async () => {
    const db = storage(); db.exec(`CREATE TABLE players (id TEXT PRIMARY KEY, secret TEXT NOT NULL, name TEXT NOT NULL, coins INTEGER NOT NULL, tickets INTEGER NOT NULL, pity INTEGER NOT NULL, owned TEXT NOT NULL, squad TEXT NOT NULL,
      rating INTEGER NOT NULL, peak INTEGER NOT NULL, season TEXT NOT NULL, season_duels INTEGER NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL, streak INTEGER NOT NULL, duels INTEGER NOT NULL, day INTEGER NOT NULL, goals TEXT NOT NULL, cpu INTEGER NOT NULL, key TEXT NOT NULL, reply TEXT NOT NULL)`);
    db.exec(`INSERT INTO players VALUES ('0123456789abcdef','s','old',777,0,3,?,?,1300,1300,'2026-12',4,3,1,2,4,99999,'[]',0,'','')`, JSON.stringify(STARTER_CARDS), JSON.stringify(STARTERS));
    for (let i = 0; i < 2; i++) { const old = new Accounts(db, () => t); expect(old.profile('0123456789abcdef')).toMatchObject({ name: 'old', rating: 1300, streak: 2, refillAt: 0, road: { points: 0, taken: 0 } }); }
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
    for (let i = 0; i < 5; i++) for (let j = 0; j < i; j++) a.settle(`${i}${j}`, [a.info(ids[i]!)!, a.info(ids[j]!)!], report(), { cpu: null, friendly: false, stake: 50 });
    const r = a.ranking(ids[2]!); expect(r.rows.map((x) => x.name)).toEqual(['p4', 'p3', 'p2', 'p1', 'p0']); expect(r.mine).toBe(3); expect(r.rows[2]!.me).toBe(true); expect(r.players).toBe(5); expect(a.ranking(ids[5]!).mine).toBeNull();
    const top = a.profile(ids[4]!)!; t = Date.parse('2027-01-02T00:00:00Z'); const next = a.profile(ids[4]!)!;
    expect(next.news.season).toMatchObject({ id: '2026-12' }); expect(next.rating).toBe(Math.round(1000 + (top.rating - 1000) / 2)); expect(next.coins).toBe(top.coins + next.news.season!.prize + next.news.season!.left.coins + REWARD.visit); expect(a.profile(ids[4]!)!.news.season).toBeUndefined();
    expect(a.ranking(ids[4]!).rows).toHaveLength(0);
  });
});
