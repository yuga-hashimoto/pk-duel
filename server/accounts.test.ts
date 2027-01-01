import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { cardOf, MAX_LEVEL, STARTER_CARDS, STARTERS } from '../src/core/cards';
import type { MatchReport } from '../src/core/duel/room';
import { dayOf, weekOf, PIGGY, POINTS, PRICE, REFILL, REWARD, ROAD, ROOKIE, rookieCoins, shelfOf, START, streakBonus } from '../src/core/economy';
import { table } from '../src/i18n';
import { validSquad } from '../src/core/cards';
import { Accounts } from './accounts';
import { settleCatalogRoom,currentRoomProtocol,renewCatalogRoom } from './catalog';
import { PROTOCOL } from '../src/core/duel/protocol';
import { houseTeam } from './house';
import {BOTS,rankedBotPool} from './bots';
import {change} from '../src/core/rating';

/** The little of the Cloudflare SQL interface that is used, on Node's own SQLite. */
function storage(): SqlStorage {
  const db = new DatabaseSync(':memory:');
  return { exec(q: string, ...v: SQLInputValue[]) { if (/^\s*CREATE/.test(q)) { db.exec(q); return { toArray: () => [], one: () => null }; } const rows = db.prepare(q).all(...v); return { toArray: () => rows, one: () => rows[0] }; } } as unknown as SqlStorage;
}
const DAY = 86_400_000, NOON = Date.parse('2026-12-24T03:00:00Z');
let t: number, a: Accounts, db: SqlStorage; const id = (token: string) => token.split('.')[0]!;
beforeEach(() => { t = NOON; db = storage(); a = new Accounts(db, () => t); });
const report = (p: Partial<MatchReport> = {}): MatchReport => ({ winner: 0, reason: 'score', score: [4, 2], kicks: 9, tally: [{ goals: 4, saves: 2, signature: 1 }, { goals: 2, saves: 1, signature: 0 }], ...p });

describe('accounts', () => {
  it('never show a name that others should not have to read', async () => {
    const { token, profile: p } = await a.join('fuck'); expect(p.name).toMatch(/^PLAYER \d{4}$/);
    const me = id(token); expect(a.rename(me, 'ちんこ')).toBe(false); expect(a.profile(me)!.name).toBe(p.name); expect(a.rename(me, 'ねこ')).toBe(true);
  });
  it('masks previously stored disallowed names on all player-facing reads without erasing identity, photo or account progress', async () => {
    const bad=id((await a.join('old')).token), viewer=id((await a.join('viewer')).token), benign=id((await a.join('Matsushita')).token);
    const original=a.profile(bad)!;
    // A player created before the filter existed must be protected on
    // reads, not just the next time they choose to rename.
    db.exec('UPDATE players SET name=?,avatar=?,season_duels=1 WHERE id=?','F.u.c.k','legacy-photo',bad);
    db.exec('UPDATE players SET season_duels=1 WHERE id=?',benign);
    db.exec('INSERT INTO friends VALUES (?,?,?)',viewer,bad,'friend');
    db.exec('INSERT INTO weekly_best VALUES (?,?,?)',weekOf(t),bad,5);
    const placeholder=a.profile(bad)!.name;
    expect(placeholder).toMatch(/^PLAYER \d{4}$/);
    expect(a.info(bad)).toMatchObject({id:bad,name:placeholder,avatar:'legacy-photo'});
    expect(a.ranking(viewer).rows.find(r=>r.id===bad)).toMatchObject({id:bad,name:placeholder,avatar:'legacy-photo'});
    expect(a.friends(viewer).rows.find(r=>r.id===bad)).toMatchObject({name:placeholder,state:'friend'});
    expect(a.weekly(viewer).rows).toContainEqual({name:placeholder,score:5});
    expect(a.profile(benign)!.name).toBe('Matsushita');
    expect(a.profile(bad)).toMatchObject({id:bad,coins:original.coins,owned:original.owned,squad:original.squad,avatar:'legacy-photo'});
    expect(db.exec<{name:string;flagged:number}>('SELECT name,flagged FROM players WHERE id=?',bad).one()).toEqual({name:'F.u.c.k',flagged:0});
    a.takedown(bad);expect(a.info(bad)).toMatchObject({name:placeholder,avatar:''});expect(a.rename(bad,'safe')).toBe(false);
    a.restore(bad);expect(a.info(bad)).toMatchObject({name:placeholder,avatar:'legacy-photo'});
    expect(a.rename(bad,'safe')).toBe(true);
    expect(a.info(bad)).toMatchObject({id:bad,name:'safe',avatar:'legacy-photo'});
    expect(a.friends(viewer).rows.find(r=>r.id===bad)?.name).toBe('safe');
  });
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
  /** `fresh`: still in their first matches */
  const two = async (fresh = false) => { const [x, y] = [id((await a.join('x')).token), id((await a.join('y')).token)]; if (!fresh) db.exec('UPDATE players SET duels = 10'); return [x, y, [a.info(x)!, a.info(y)!] as const] as const; };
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
    // A refunded match cannot be charged by a delayed result.
    expect(a.settle('n', p, dull({ winner: 1 }), { ...ranked, stake: 200 })).toEqual([null,null]);
    expect(coins(x)).toBe(c); expect(a.receipts(x).find(r=>r.game==='n')).toMatchObject({state:'returned',reason:'timeout',net:0});
  });
  it('pay more for every win in a row, and a good card for every third', async () => {
    const [x, , p] = await two(); const count = () => Object.values(a.profile(x)!.owned).reduce((s, n) => s + n, 0), owned = count(), got: (number | null)[] = [];
    for (let i = 1; i <= 7; i++) { a.stake(`w${i}`, [x], 200); const r = a.settle(`w${i}`, p, dull(), { cpu: 1, friendly: false, stake: 200 })[0]!; expect(r).toMatchObject({ streak: i, bonus: streakBonus(200, i) }); got.push(r.card && cardOf(r.card.id)!.rarity); }
    expect([1, 2, 3, 6, 7, 20].map((n) => streakBonus(200, n))).toEqual([0, 40, 80, 200, 200, 200]); expect(got.map((g) => g !== null)).toEqual([false, false, true, false, false, true, false]); expect(got.every((g) => g === null || g >= 3)).toBe(true); expect(count()).toBe(owned + 2);
    a.stake('end', [x], 200); expect(a.settle('end', p, dull({ winner: 1 }), { cpu: 1, friendly: false, stake: 200 })[0]).toMatchObject({ streak: 0, bonus: 0, card: null }); expect(a.profile(x)!.streak).toBe(0);
  });
  it('cannot cost a rookie anything, and every goal pays: whoever plays has more afterwards', async () => {
    const [x, y, p] = await two(true), purse = [coins(x)]; for (let i = 0; i < ROOKIE.matches; i++) {
      expect(a.profile(x)!.rookie).toBe(ROOKIE.matches - i); expect(a.stake(`r${i}`, [x], 50)).toEqual([]); expect(coins(x)).toBe(purse.at(-1));
      const r = a.settle(`r${i}`, p, dull({ winner: 1, tally: [{ ...quiet, goals: i % 4 }, quiet] }), { cpu: 1, friendly: false, stake: 50 })[0]!; expect(r.rookie).toEqual({ coins: rookieCoins(i % 4), left: ROOKIE.matches - 1 - i }); purse.push(coins(x)); expect(purse.at(-1)! - purse.at(-2)!).toBe(r.coins); expect(r.coins).toBeGreaterThanOrEqual(ROOKIE.goal);
    }
    // From here on it is about something.
    a.stake('real', [x], 50); expect(coins(x)).toBe(purse.at(-1)! - 50); const real = a.settle('real', p, dull({ winner: 1 }), { cpu: 1, friendly: false, stake: 50 })[0]!; expect(real).toMatchObject({ coins: -50, rookie: null });
    // Whoever beats a rookie still wins the whole stake, and a rookie needs no coins to play and none for leaving at once.
    db.exec('UPDATE players SET coins = 0 WHERE id = ?', y); expect(a.stake('poor', [y], 50)).toEqual([]); expect(a.settle('poor', [p[1], p[0]], dull(), { cpu: 1, friendly: false, stake: 50 })[0]!.coins % REWARD.goal).toBe(50 + ROOKIE.goal); expect(a.settle('off', [p[1], p[0]], dull({ reason: 'left', kicks: 0, winner: 1 }), { cpu: 1, friendly: false, stake: 50 })[0]!.coins).toBe(0);
    // Walking out pays nothing, whatever was scored before; whoever is walked out on gets everything.
    const left = dull({ reason: 'left', kicks: 5, winner: 1, tally: [{ ...quiet, goals: 3 }, { ...quiet, goals: 2 }] }), c = coins(y), gone = a.settle('left', [p[1], p[0]], left, { cpu: 1, friendly: false, stake: 50 })[0]!; expect(gone.rookie).toEqual({ coins: 0, left: 7 }); expect(gone.coins % REWARD.goal).toBe(0); expect(coins(y)).toBe(c + gone.coins); // a goal of the day may be reached
    expect(a.settle('stayed', [p[1], p[0]], { ...left, winner: 0 }, { cpu: 1, friendly: false, stake: 50 })[0]!.rookie).toEqual({ coins: 3 * ROOKIE.goal, left: 6 });
  });
  it('fill the piggy bank, won or lost, but not by walking out; full, it is opened once', async () => {
    const [x, , p] = await two(), cpu = { cpu: 1, friendly: false, stake: 0 } as const; expect(a.piggy(x)).toBe('bad'); a.settle('out', p, dull({ reason: 'left', winner: 1 }), cpu); expect(a.profile(x)!.piggy).toBe(0);
    for (let i = 0; i < PIGGY.matches + 2; i++) expect(a.settle(`p${i}`, p, dull({ winner: 1 }), cpu)[0]!.piggy).toBe(Math.min(PIGGY.matches, i + 1)); const c = coins(x), r = a.piggy(x); if (r === 'bad') throw new Error(r);
    expect(r.coins).toBe(300); expect(cardOf(r.card.id)!.rarity).toBeGreaterThanOrEqual(PIGGY.stars); expect(r.profile).toMatchObject({ coins: c + 300 + r.card.coins, piggy: 0 }); expect(r.profile.owned[r.card.id]).toBe(r.card.level); expect(a.piggy(x)).toBe('bad');
  });
  it('do not count when the other one never came: the stake goes back', async () => {
    const [x, y, p] = await two(), c = coins(x); a.stake('gone', [x, y], 200); expect(a.settle('gone', p, dull({ reason: 'absent', kicks: 0 }), { ...ranked, stake: 200 })).toEqual([null, null]); expect([coins(x), coins(y)]).toEqual([c, coins(y)]); expect(a.profile(y)).toMatchObject({ coins: c, losses: 0, rating: 1000 }); expect(a.profile(x)!.wins).toBe(0);
  });
  it('give both stakes back when both lines were lost in the middle of a match', async () => {
    const [x, y, p] = await two(), c = coins(x); a.stake('cut', [x, y], 200); expect(a.settle('cut', p, dull({ reason: 'absent', kicks: 5, winner: 1 }), { ...ranked, stake: 200 })).toEqual([null, null]); expect([coins(x), coins(y)]).toEqual([c, coins(y)]); expect([coins(y), a.profile(x)!.losses, a.profile(y)!.wins]).toEqual([c, 0, 0]);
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
    for (let i = 0; i < 2; i++) { const old = new Accounts(db, () => t); expect(old.profile('0123456789abcdef')).toMatchObject({ name: 'old', rating: 1300, streak: 2, refillAt: 0, road: { points: 0, taken: 0 }, piggy: 0, bought: [], rookie: 6 }); }
  });
  it('against the CPU on the device pay five times a day', async () => { const me = id((await a.join('x')).token), c = a.profile(me)!.coins; for (let i = 0; i < 9; i++) a.cpuMatch(me); expect(a.profile(me)).toMatchObject({ coins: c + REWARD.cpuMatches * REWARD.cpuMatch, cpuLeft: 0 }); });
});

describe('training and the shelf', () => {
  it('turns coins into a level, once for each wish, up to the last level', async () => {
    const me = id((await a.join('x')).token), c = a.profile(me)!.coins, one = a.train(me, 'sato', 1); expect(one).toMatchObject({ coins: c - 50, owned: { sato: 2 } }); expect(a.train(me, 'sato', 1)).toEqual(one); // the answer was lost on the way
    expect(a.train(me, 'sato', 2)).toMatchObject({ coins: c - 150, owned: { sato: 3 } }); for (const [card, level] of [['sato', 1], ['sato', '3'], ['zero', 0], ['zero', undefined], ['constructor', 1], [null, 1], [7, 1]]) expect(a.train(me, card, level), String(card)).toBe('bad');
    db.exec('UPDATE players SET coins = 149'); expect(a.train(me, 'sato', 3)).toBe('coins'); expect(a.profile(me)!.coins).toBe(149);
    db.exec('UPDATE players SET coins = 5000'); for (let l = 3; l < MAX_LEVEL; l++) expect(typeof a.train(me, 'sato', l)).toBe('object'); expect(a.profile(me)!.owned.sato).toBe(MAX_LEVEL); const left = a.profile(me)!.coins; expect(a.train(me, 'sato', MAX_LEVEL)).toBe('bad'); expect(a.profile(me)!.coins).toBe(left);
  });
  it('sells one copy of each of the three cards of the day', async () => {
    const me = id((await a.join('x')).token), [three, four] = shelfOf(dayOf(t)); expect(a.buy(me, four!.card.id)).toBe('coins'); const r = a.buy(me, three!.card.id); if (typeof r === 'string') throw new Error(r); expect(r).toMatchObject({ card: { id: three!.card.id, isNew: true, level: 1 }, profile: { coins: 600 - three!.price, bought: [three!.card.id] } });
    const again = a.buy(me, three!.card.id); if (typeof again === 'string') throw new Error(again); expect(again.profile).toEqual(r.profile); for (const bad of ['sato', '', null, 5]) expect(a.buy(me, bad)).toBe('bad');
    db.exec('UPDATE players SET coins = 9000'); expect(a.buy(me, four!.card.id)).toMatchObject({ profile: { coins: 9000 - four!.price, bought: [three!.card.id, four!.card.id] } }); t += DAY; expect(a.profile(me)!.bought).toEqual([]); expect(a.buy(me, three!.card.id)).toBe('bad');
  });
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
    const r = a.ranking(ids[2]!);
    expect(r.rows.filter(x=>!x.cpu).map(x=>x.name)).toEqual(['p4','p3','p2','p1','p0']);
    expect(r.rows.filter(x=>x.cpu)).toEqual([]);
    expect(r.unrankedAi?.map(x=>x.id).sort()).toEqual(BOTS.map(x=>x.id).sort());
    expect(r.mine).toBe(r.rows.find(x=>x.me)?.rank);
    expect(r.rows.map(x=>x.rank)).toEqual([1,2,3,4,5]);
    expect(r.rows.every((x,i)=>i===0||r.rows[i-1]!.rating>=x.rating)).toBe(true);
    expect(r.players).toBe(5);expect(r.cpuTeams).toBe(0);
    expect(a.ranking(ids[5]!).mine).toBeNull();
    const top = a.profile(ids[4]!)!; t = Date.parse('2027-01-02T00:00:00Z'); const next = a.profile(ids[4]!)!;
    expect(next.news.season).toMatchObject({ id: '2026-12' }); expect(next.rating).toBe(Math.round(1000 + (top.rating - 1000) / 2)); expect(next.coins).toBe(top.coins + next.news.season!.prize + next.news.season!.left.coins + REWARD.visit); expect(a.profile(ids[4]!)!.news.season).toBeUndefined();
    expect(a.ranking(ids[4]!).rows).toEqual([]);
    expect(a.ranking(ids[4]!).unrankedAi).toHaveLength(BOTS.length);
  });
});


describe('dedicated CPU ladder',()=>{
  it('uses configured opponents, not fabricated wins, and records actual ranked results once',async()=>{
    const human=(await a.join('human')).profile.id;
    const initial=BOTS.find(x=>x.rating>1200)!;
    const start=a.ranking(human),before=start.unrankedAi?.find(x=>x.id===initial.id);
    expect(start.rows).toEqual([]);expect(start.players).toBe(0);
    expect(before).toMatchObject({rating:initial.rating,name:initial.name,keeper:initial.squad.keeper,ace:initial.squad.takers[0]});
    expect(before).not.toHaveProperty('wins');expect(before).not.toHaveProperty('rank');
    expect(a.exists(initial.id)).toBe(false);
    const me=a.info(human)!;
    const players=[me,initial] as const;
    a.settle('real-bot-win',players,report({winner:1}),{cpu:1,friendly:false,stake:0});
    const nextRating=initial.rating+change(initial.rating,me.rating,true,0,true);
    const after=a.ranking(human).rows.find(x=>x.id===initial.id)!;
    expect(after).toMatchObject({cpu:true,wins:1,losses:0,rating:nextRating});
    expect(a.ranking(human).unrankedAi?.some(x=>x.id===initial.id)).toBe(false);
    expect(a.ranking(human).cpuTeams).toBe(1);
    // Zero wins is legitimate after a real loss, not when a team has never played.
    const defeated=BOTS.find(b=>b.id!==initial.id&&b.rating>1200)!;
    a.settle('real-bot-loss',[a.info(human)!,defeated],report({winner:0}),{cpu:1,friendly:false,stake:0});
    expect(a.ranking(human).rows.find(x=>x.id===defeated.id)).toMatchObject({cpu:true,wins:0,losses:1});
    expect(a.ranking(human).cpuTeams).toBe(2);
    expect(a.ranking(human).mine).toBe(a.ranking(human).rows.find(x=>x.me)?.rank);
    expect(a.rankedBots().find(x=>x.id===initial.id)).toMatchObject({rating:nextRating,wins:1,losses:0});
    a.settle('real-bot-win',players,report({winner:1}),{cpu:1,friendly:false,stake:0});
    a.settle('friendly-bot',[a.info(human)!,initial],report({winner:1}),{cpu:1,friendly:true,stake:0});
    a.settle('absent-cpu',[a.info(human)!,initial],report({winner:1,reason:'absent'}),{cpu:1,friendly:false,stake:0});
    expect(a.rankedBots().find(x=>x.id===initial.id)).toMatchObject({rating:nextRating,wins:1,losses:0});
    const reopened=new Accounts(db,()=>t);
    expect(reopened.rankedBots().find(x=>x.id===initial.id)).toMatchObject({rating:nextRating,wins:1,losses:0});
    t=Date.parse('2027-01-02T00:00:00Z');
    expect(reopened.rankedBots().find(x=>x.id===initial.id)).toMatchObject({rating:initial.rating,wins:0,losses:0});
    expect(reopened.ranking(human).rows.filter(x=>x.cpu)).toEqual([]);
    expect(reopened.ranking(human).unrankedAi?.some(x=>x.id===initial.id)).toBe(true);
  });
  it('picks only actual current ladder entries, honors venue minimum and blocks even on fallback',()=>{
    const low={...BOTS[0]!,rating:900},best={...BOTS[1]!,rating:1510},other={...BOTS[2]!,rating:1620};
    const pool=[low,best,other];
    const choice=rankedBotPool(1500,1400,()=>0,pool,b=>b.id!==best.id,()=>false);
    expect(choice).toMatchObject({id:other.id,rating:other.rating,squad:other.squad});
    expect(rankedBotPool(1500,1400,()=>0,pool,()=>false,()=>true)).toBeNull();
    expect(rankedBotPool(900,1400,()=>0,[low],()=>true,()=>true)).toBeNull();
    // The dearest venue still has teams of its own to offer, and only strong ones.
    expect(rankedBotPool(1600,1600,()=>0,BOTS,()=>true,()=>true)!.rating).toBeGreaterThanOrEqual(1600); expect(BOTS.filter(b=>b.rating>=1600).length).toBeGreaterThan(20);
  });
  it('includes the exact own rank after the bounded public list for a large table',async()=>{
    const human=(await a.join('human')).profile.id;
    db.exec('UPDATE players SET rating=100,season_duels=1 WHERE id=?',human);
    for(let i=0;i<70;i++){
      const rival=(await a.join('rival'+i)).profile.id;
      db.exec('UPDATE players SET rating=2000,season_duels=1 WHERE id=?',rival);
    }
    // Fixture: all but one dedicated team has a real settled result in the current season.
    for(const b of BOTS.slice(1))db.exec('INSERT INTO cpu_ladder VALUES (?,?,?,?,?)','2026-12',b.id,b.rating,1,0);
    const r=a.ranking(human);
    expect(r.unrankedAi?.map(x=>x.id)).toEqual([BOTS[0]!.id]);
    expect(r.players).toBe(71+BOTS.length-1);
    expect(r.mine).toBe(r.players);
    expect(r.rows).toHaveLength(201);
    expect(r.rows.at(-1)).toMatchObject({id:human,me:true,rank:r.players,cpu:false});
  });
});

describe('receipts and social challenges',()=>{
  it('keeps a private auditable receipt and refunds all players on expiry',async()=>{
    const x=(await a.join('x')).profile.id,y=(await a.join('y')).profile.id;
    db.exec('UPDATE players SET duels=10');
    const c=a.profile(x)!.coins,d=a.profile(y)!.coins;
    a.stake('receipt',[x,y],50);
    expect(a.receipts(x)[0]).toMatchObject({held:50,state:'pending'});
    const p=[a.info(x)!,a.info(y)!] as const;
    const r=a.settle('receipt',p,report(),{cpu:null,friendly:false,stake:50});
    expect(a.receipts(x)[0]).toMatchObject({state:'settled',net:r[0]!.coins});
    expect(a.profile(x)!.coins).toBe(c+r[0]!.coins);
    expect(a.profile(y)!.coins).toBe(d+r[1]!.coins);
    a.stake('timeout',[x,y],50);
    t+=31*60_000;
    expect(a.receipts(x)[0]).toMatchObject({state:'returned',reason:'timeout'});
    expect(a.receipts(y)[0]).toMatchObject({state:'returned'});
    expect(a.settle('timeout',p,report(),{cpu:null,friendly:false,stake:50})).toEqual([null,null]);
    expect(a.profile(y)!.coins).toBe(d+r[1]!.coins);
    expect(a.receipts((await a.join('z')).profile.id)).toEqual([]);
  });
  it('calls off at once a match that no room holds any more, and keeps one that may still be played',async()=>{
    const x=(await a.join('x')).profile.id,y=(await a.join('y')).profile.id;
    db.exec('UPDATE players SET duels=10');
    const c=a.profile(x)!.coins,d=a.profile(y)!.coins;
    a.stake('gone',[x,y],50);
    await a.release(x,async()=>true); expect(a.active(x)).toBe(true);
    await a.release(x,async()=>{throw new Error('no answer');}); expect(a.active(x)).toBe(true);
    await a.release(x,async()=>false);
    expect(a.active(x)).toBe(false); expect(a.active(y)).toBe(false);
    expect([a.profile(x)!.coins,a.profile(y)!.coins]).toEqual([c,d]);
    expect(a.receipts(x)[0]).toMatchObject({state:'returned',reason:'interrupted'});
    await a.release(x,async()=>false); expect(a.profile(x)!.coins).toBe(c);
  });
  it('requires a completed friend game and mutual consent; blocked users cannot request',async()=>{
    const x=(await a.join('x')).profile.id,y=(await a.join('y')).profile.id;
    expect(a.friendAction(x,y,'request')).toBe(false);
    a.settle('friendly',[a.info(x)!,a.info(y)!],report(),{cpu:null,friendly:true,stake:0});
    expect(a.friendAction(x,y,'request')).toBe(true);expect(a.approved(x,y)).toBe(false);
    expect(a.friendAction(y,x,'accept')).toBe(true);expect(a.approved(x,y)).toBe(true);
    expect(a.friends(x).rows[0]?.available).toBe(false);
    a.visibility(y,true);expect(a.friends(x).rows[0]?.available).toBe(true);
    a.friendAction(y,x,'block');expect(a.approved(x,y)).toBe(false);expect(a.friendAction(x,y,'request')).toBe(false);
  });
  it('only records completed current-week challenges, with no economy effects',async()=>{
    const x=(await a.join('weekly')).profile.id,p=[a.info(x)!,houseTeam(1000,()=>0)] as const,c=a.profile(x)!.coins;
    const week=a.weekly(x).week;
    a.settle('wrong',p,report({kicks:10}),{cpu:1,friendly:true,stake:0,weekly:week-1});
    expect(a.weekly(x).mine).toBeNull();
    a.settle('short',p,report({kicks:9}),{cpu:1,friendly:true,stake:0,weekly:week});
    expect(a.weekly(x).mine).toBeNull();
    a.settle('valid',p,report({kicks:10}),{cpu:1,friendly:true,stake:0,weekly:week});
    expect(a.weekly(x)).toMatchObject({mine:6,rank:1});expect(a.profile(x)!.coins).toBe(c);
    t=a.weekly(x).ends; expect(a.weekly(x).mine).toBeNull();
  });
});

describe('catalog transition for a room still running older code',()=>{
  const options={cpu:null,friendly:false,stake:50} as const;
  it.each([undefined,5,6])('credits a booked legacy protocol %s result once and keeps its card preview away from the old room',async protocol=>{
    const x=id((await a.join('legacy-win')).token),y=id((await a.join('legacy-loss')).token);
    db.exec('UPDATE players SET streak=?,duels=? WHERE id=?',2,ROOKIE.matches,x);
    db.exec('UPDATE players SET duels=? WHERE id=?',ROOKIE.matches,y);
    const before=[a.profile(x)!,a.profile(y)!] as const,players=[a.info(x)!,a.info(y)!] as const;
    expect(a.stake('legacy-match',[x,y],50)).toEqual([]);
    const received=settleCatalogRoom(a,protocol,'legacy-match',players,report(),options);
    expect(received[0]).toMatchObject({card:null});expect(received[0]!.coins).toBeGreaterThan(0);
    const stored=a.settle('legacy-match',players,report(),options);
    expect(stored[0]!.card).not.toBeNull();
    const after=[a.profile(x)!,a.profile(y)!] as const;
    expect(after[0].wins).toBe(before[0].wins+1);expect(after[1].losses).toBe(before[1].losses+1);
    expect(after[0].owned[stored[0]!.card!.id]).toBeGreaterThanOrEqual(1);
    expect(settleCatalogRoom(a,5,'legacy-match',players,report(),options)).toEqual(received);
    expect(settleCatalogRoom(a,6,'legacy-match',players,report(),options)).toEqual(received);
    expect(a.profile(x)!.coins).toBe(after[0].coins);expect(a.profile(y)!.coins).toBe(after[1].coins);
    expect(a.receipts(x)[0]).toMatchObject({state:'settled'});
    // The retained receipt still blocks duplicate credit after old result
    // payloads are pruned from the short-lived idempotency table.
    db.exec('DELETE FROM matches WHERE id=?','legacy-match');
    expect(settleCatalogRoom(a,undefined,'legacy-match',players,report(),options)).toEqual([null,null]);
    expect(a.profile(x)!.coins).toBe(after[0].coins);expect(a.profile(x)!.wins).toBe(after[0].wins);
  });
  it.each([5,6])('does not settle an unbooked protocol %s report, and safely returns an absent match once',async protocol=>{
    const x=id((await a.join('legacy-absent')).token),y=id((await a.join('legacy-other')).token);
    for(const p of [x,y])db.exec('UPDATE players SET duels=? WHERE id=?',ROOKIE.matches,p);
    const players=[a.info(x)!,a.info(y)!] as const,before=a.profile(x)!.coins;
    expect(settleCatalogRoom(a,undefined,'unbooked',players,report(),options)).toEqual([null,null]);
    expect(a.profile(x)!.coins).toBe(before);expect(a.receipts(x)).toEqual([]);
    expect(a.stake('legacy-absent',[x,y],50)).toEqual([]);expect(a.profile(x)!.coins).toBe(before-50);
    expect(settleCatalogRoom(a,PROTOCOL+1,'legacy-absent',players,report(),options)).toEqual([null,null]);expect(a.receipts(x)[0]?.state).toBe('pending');
    const absent=report({reason:'absent',kicks:0,score:[0,0]});
    expect(settleCatalogRoom(a,protocol,'legacy-absent',players,absent,options)).toEqual([null,null]);
    expect(a.profile(x)!.coins).toBe(before);expect(a.receipts(x)[0]?.state).toBe('returned');
    expect(settleCatalogRoom(a,undefined,'legacy-absent',players,absent,options)).toEqual([null,null]);
    expect(a.profile(x)!.coins).toBe(before);expect(a.receipts(x)[0]).toMatchObject({state:'returned'});
    expect(a.profile(x)!.wins).toBe(0);
  });
  it('retains full modern rewards and rejects all old renew/open versions',async()=>{
    expect(currentRoomProtocol(undefined)).toBe(false);expect(currentRoomProtocol(5)).toBe(false);expect(currentRoomProtocol(6)).toBe(false);expect(currentRoomProtocol(PROTOCOL+1)).toBe(false);expect(currentRoomProtocol(PROTOCOL)).toBe(true);
    const x=id((await a.join('modern-win')).token),y=id((await a.join('modern-loss')).token);
    db.exec('UPDATE players SET streak=? WHERE id=?',2,x);
    const players=[a.info(x)!,a.info(y)!] as const;
    expect(a.stake('modern-match',[x,y],50)).toEqual([]);
    const modern=settleCatalogRoom(a,PROTOCOL,'modern-match',players,report(),options);
    expect(modern[0]!.card).not.toBeNull();expect(modern).toEqual(a.settle('modern-match',players,report(),options));
    expect(a.profile(x)!.wins).toBe(1);
    const settledCoins=a.profile(x)!.coins;db.exec('DELETE FROM matches WHERE id=?','modern-match');
    expect(settleCatalogRoom(a,PROTOCOL,'modern-match',players,report(),options)).toEqual([null,null]);
    expect(a.profile(x)!.coins).toBe(settledCoins);expect(a.profile(x)!.wins).toBe(1);
    expect(settleCatalogRoom(a,PROTOCOL,'modern-unbooked',players,report(),options)).toEqual([null,null]);
    const before=a.profile(x)!.coins,renew=()=>a.stake('new-booking',[x,y],50);
    expect(renewCatalogRoom(undefined,renew)).toBe('coins');
    expect(renewCatalogRoom(5,renew)).toBe('coins');
    expect(renewCatalogRoom(6,renew)).toBe('coins');
    expect(a.profile(x)!.coins).toBe(before);expect(a.receipts(x).some(r=>r.game==='new-booking')).toBe(false);
    expect(renewCatalogRoom(PROTOCOL,renew)).toEqual([]);expect(a.receipts(x).some(r=>r.game==='new-booking')).toBe(true);
  });
});
