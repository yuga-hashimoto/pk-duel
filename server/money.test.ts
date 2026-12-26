import { generateKeyPairSync, sign } from 'node:crypto';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { cardOf, MAX_LEVEL } from '../src/core/cards';
import { PRICE, REWARD, ROAD, START, trainPrice } from '../src/core/economy';
import { PASS } from '../src/core/shop';
import { Accounts } from './accounts';
import { adCallback, verifySsv } from './admob';
import { purchasesOf, syncPurchases, webhook } from './revenuecat';

function storage(): SqlStorage {
  const db = new DatabaseSync(':memory:');
  return { exec(q: string, ...v: SQLInputValue[]) { if (/^\s*CREATE/.test(q)) { db.exec(q); return { toArray: () => [], one: () => null }; } const rows = db.prepare(q).all(...v); return { toArray: () => rows, one: () => rows[0] }; } } as unknown as SqlStorage;
}
const DAY = 86_400_000, NOON = Date.parse('2026-12-24T03:00:00Z'), RICH = START.coins + REWARD.visit;
let t: number, a: Accounts, db: SqlStorage;
beforeEach(() => { t = NOON; db = storage(); a = new Accounts(db, () => t); });
/** a new account, its visit paid and no goals of the day in the way */
const join = async () => { const id = (await a.join('x')).profile.id; a.profile(id); db.exec("UPDATE players SET goals = '[]'"); return id; };
const me = (id: string) => a.profile(id)!;
const gems = (tx: string, product = 'pkduel.gems3000') => ({ tx, product });

describe('purchases', () => {
  it('are granted once, however often they are read', async () => {
    const id = await join(); a.grant(id, [gems('t1'), gems('t2', 'pkduel.gems120')]); a.grant(id, [gems('t1')]);
    expect(me(id).gems).toBe(3120); expect(me(id).spent).toBe(3360); expect(me(id).coins).toBe(RICH);
  });
  it('ignore unknown products and accounts', async () => {
    const id = await join(); a.grant(id, [gems('t1', 'pkduel.other')]); expect(me(id).gems).toBe(0); expect(a.grant('0'.repeat(16), [gems('t2')])).toBeNull();
    a.grant(id, [gems('t2')]); expect(me(id).gems).toBe(3000);
  });
  it('are taken back when refunded, also before they arrived', async () => {
    const id = await join(); a.grant(id, [gems('t1', 'pkduel.gems120')]); a.refundPurchase('t1'); a.refundPurchase('t1'); expect(me(id).gems).toBe(0);
    a.refundPurchase('t2'); a.grant(id, [gems('t2')]); expect(me(id).gems).toBe(0);
    a.grant(id, [{ tx: 'p1', product: 'pkduel.pass' }]); expect(me(id).pass).toBe(true); a.refundPurchase('p1'); expect(me(id).pass).toBe(false);
  });
});

describe('gems', () => {
  it('draw without touching the coins, and coins draw without touching the gems', async () => {
    const id = await join(); a.grant(id, [gems('t1')]);
    const r = a.draw(id, 1, 'key-00000001', 'gems'); if (typeof r === 'string') throw new Error(r);
    expect(r.profile.gems).toBe(3000 - PRICE.one); expect(r.profile.coins).toBe(RICH);
    const c = a.draw(id, 1, 'key-00000002'); if (typeof c === 'string') throw new Error(c); expect(c.profile.gems).toBe(3000 - PRICE.one); expect(c.profile.coins).toBe(RICH - PRICE.one);
    expect(a.draw(id, 1, 'key-00000003', 'yen')).toBe('bad');
  });
  it('pay a maxed double back in gems, never in coins', async () => {
    const id = await join(); a.grant(id, [gems('t1')]);
    db.exec("UPDATE players SET owned = '" + JSON.stringify(Object.fromEntries((await import('../src/core/cards')).CARDS.map((c) => [c.id, MAX_LEVEL]))) + "', goals = '[]'");
    const before = me(id); const r = a.draw(id, 1, 'key-00000001', 'gems'); if (typeof r === 'string') throw new Error(r);
    expect(r.cards[0]!.coins).toBeGreaterThan(0); expect(r.cards[0]!.inGems).toBe(true); expect(r.profile.coins).toBe(before.coins); expect(r.profile.gems).toBe(before.gems - PRICE.one + r.cards[0]!.coins);
  });
  it('train and buy, but never stake', async () => {
    const id = await join(); a.grant(id, [gems('t1')]); const card = Object.keys(me(id).owned)[0]!, price = trainPrice(cardOf(card)!, me(id).owned[card]!)!;
    const p = a.train(id, card, me(id).owned[card], 'gems'); if (typeof p === 'string') throw new Error(p); expect(p.gems).toBe(3000 - price); expect(p.coins).toBe(RICH);
    db.exec('UPDATE players SET coins = 0, duels = 10'); expect(a.stake('m', [id], 50)).toEqual([id]); expect(me(id).gems).toBe(3000 - price);
  });
});

describe('the pass', () => {
  it('opens its track for this month, and a second one for the next', async () => {
    const id = await join(); db.exec(`UPDATE players SET points = ${ROAD[2]!.at}`);
    const without = a.road(id); expect(without.profile.passTaken).toBe(0);
    a.grant(id, [{ tx: 'p1', product: 'pkduel.pass' }]); const r = a.road(id); expect(r.cards).toHaveLength(3); expect(r.cards.every((c, i) => cardOf(c.id)!.rarity >= PASS[i]!)).toBe(true); expect(r.profile.passTaken).toBe(3);
    expect(a.road(id).cards).toHaveLength(0);
    a.grant(id, [{ tx: 'p2', product: 'pkduel.pass' }]); t += 14 * DAY; expect(me(id).pass).toBe(true); expect(me(id).passTaken).toBe(0); t += 31 * DAY; expect(me(id).pass).toBe(false);
  });
  it('hands over what nobody picked up when the month changes', async () => {
    const id = await join(); me(id); a.grant(id, [{ tx: 'p1', product: 'pkduel.pass' }]); db.exec(`UPDATE players SET points = ${ROAD[1]!.at}, season_duels = 1`); const before = Object.values(me(id).owned).reduce((s, n) => s + n, 0);
    t += 14 * DAY; const p = me(id); expect(Object.values(p.owned).reduce((s, n) => s + n, 0)).toBe(before + 3); /* one free card, two of the pass */ expect(p.pass).toBe(false);
  });
});

describe('videos', () => {
  it('pay five times coins and three times a draw a day, each once', async () => {
    const id = await join(); me(id);
    for (let i = 0; i < 7; i++) a.adReward(id, 'coins', `c${i}`); for (let i = 0; i < 5; i++) a.adReward(id, 'draw', `d${i}`); a.adReward(id, 'coins', 'c0');
    expect(me(id).coins).toBe(RICH + 500); expect(me(id).singles).toBe(3); expect(me(id).adsLeft).toEqual({ coins: 0, draw: 0 });
    t += DAY; expect(me(id).adsLeft).toEqual({ coins: 5, draw: 3 }); expect(a.adReward(id, 'coins', 'c0')).toBe(false); expect(me(id).singles).toBe(3);
  });
  it('give a free single draw that is used before anything is paid', async () => {
    const id = await join(); me(id); a.adReward(id, 'draw', 'd1'); const r = a.draw(id, 1, 'key-00000001', 'gems'); if (typeof r === 'string') throw new Error(r);
    expect(r.profile.singles).toBe(0); expect(r.profile.gems).toBe(0); expect(r.profile.coins).toBeGreaterThanOrEqual(RICH);
  });
});

describe('the account', () => {
  it('takes what money paid for along when a guest signs in to an older one', async () => {
    const old = await join(); await a.signIn('google', 'sub-1', old, false); const guest = await join(); a.grant(guest, [gems('t1'), { tx: 'p1', product: 'pkduel.pass' }]);
    const r = await a.signIn('google', 'sub-1', guest, false); expect(r).toMatchObject({ id: old }); expect(me(old).gems).toBe(3000); expect(me(old).pass).toBe(true); expect(me(guest).gems).toBe(0); expect(me(guest).pass).toBe(false);
    a.refundPurchase('t1'); expect(me(old).gems).toBe(0);
  });
  it('leaves nothing behind that names it', async () => {
    const a1 = await join(), b = await join();
    for (const q of [`INSERT INTO encounters VALUES ('${a1}','${b}')`, `INSERT INTO friends VALUES ('${b}','${a1}','friend')`, `INSERT INTO presence VALUES ('${a1}',1,0)`, `INSERT INTO weekly_best VALUES (1,'${a1}',5)`]) db.exec(q);
    a.erase(a1);
    for (const q of [`SELECT * FROM encounters`, `SELECT * FROM friends`, `SELECT * FROM presence`, `SELECT * FROM weekly_best`]) expect(db.exec(q).toArray()).toEqual([]);
  });
  it('can be removed, and takes its age once', async () => {
    const { token, profile } = await a.join('x'); expect(profile.age).toBe(''); expect(a.setAge(profile.id, 'u16')).toBe(true); expect(a.setAge(profile.id, 'adult')).toBe(false); expect(a.setAge(profile.id, 'baby')).toBe(false); expect(me(profile.id).age).toBe('u16');
    a.erase(profile.id); expect(await a.auth(token)).toBeNull(); expect(a.profile(profile.id)).toBeNull();
  });
});

const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const keys = { '7': pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64') };
const signed = (fields: Record<string, string>, keyId = '7') => { const q = new URLSearchParams(fields).toString(); return `${q}&signature=${sign('sha256', Buffer.from(decodeURIComponent(q)), pair.privateKey).toString('base64url')}&key_id=${keyId}`; };

describe('AdMob callbacks', () => {
  const fields = (id: string, extra: Record<string, string> = {}) => ({ ad_network: '1', ad_unit: '111', custom_data: 'coins', reward_amount: '1', reward_item: 'x', timestamp: String(NOON), transaction_id: 'abc', user_id: id, ...extra });
  it('are believed only with Google’s signature', async () => {
    const q = signed(fields('u')); expect((await verifySsv(q, keys))?.get('user_id')).toBe('u');
    expect(await verifySsv(q.replace('user_id=u', 'user_id=v'), keys)).toBeNull(); expect(await verifySsv(signed(fields('u'), '8'), keys)).toBeNull(); expect(await verifySsv('a=1', keys)).toBeNull(); expect(await verifySsv('a=1&signature=zz&key_id=7', keys)).toBeNull();
  });
  it('pay only for our own ad units, once, and only while fresh', async () => {
    const id = await join(); me(id); const run = (q: string) => adCallback(a, q, keys, '111,222', NOON);
    expect(await run(signed(fields(id, { ad_unit: '999' })))).toBe(true); expect(me(id).coins).toBe(RICH);
    expect(await run(signed(fields(id, { timestamp: String(NOON - 2 * DAY) })))).toBe(true); expect(me(id).coins).toBe(RICH);
    const q = signed(fields(id)); expect(await run(q)).toBe(true); await run(q); expect(me(id).coins).toBe(RICH + 100);
    expect(await run('nonsense')).toBe(false);
  });
});

describe('RevenueCat', () => {
  const body = { subscriber: { non_subscriptions: { 'pkduel.gems120': [{ id: 'r1', store: 'app_store', store_transaction_id: 's1' }, { id: 'r2', store: 'test_store' }], 'pkduel.pass': [{ id: 'r3', store: 'play_store' }] } } };
  it('lists the purchases of the real stores', () => {
    expect(purchasesOf(body, false)).toEqual([{ tx: 's1', product: 'pkduel.gems120' }, { tx: 'r3', product: 'pkduel.pass' }]);
    expect(purchasesOf(body, true)).toHaveLength(3); expect(purchasesOf(null, true)).toEqual([]); expect(purchasesOf({ subscriber: { non_subscriptions: { x: 'y' } } }, true)).toEqual([]);
  });
  it('syncs an account with the key, and does nothing without one', async () => {
    const id = await join(), asked: string[] = []; const fetcher = (async (url: string, init?: RequestInit) => { asked.push(`${url} ${(init!.headers as Record<string, string>).authorization}`); return Response.json(body); }) as typeof fetch;
    expect((await syncPurchases(a, id, undefined, false, fetcher))!.gems).toBe(0); expect(asked).toHaveLength(0);
    const p = await syncPurchases(a, id, 'key', false, fetcher); expect(p!.gems).toBe(120); expect(p!.pass).toBe(true); expect(asked).toEqual([`https://api.revenuecat.com/v1/subscribers/${id} Bearer key`]);
    await expect(syncPurchases(a, id, 'key', false, (async () => new Response('no', { status: 500 })) as typeof fetch)).rejects.toThrow();
  });
  it('takes back what was refunded', async () => {
    const id = await join(); a.grant(id, [gems('s1', 'pkduel.gems120')]);
    webhook(a, { event: { type: 'INITIAL_PURCHASE', transaction_id: 's1' } }); expect(me(id).gems).toBe(120);
    webhook(a, { event: { type: 'CANCELLATION', transaction_id: 's1' } }); expect(me(id).gems).toBe(0); webhook(a, null);
  });
});
