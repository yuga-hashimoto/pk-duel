import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { INVITE } from '../src/core/arrival';
import { dayOf } from '../src/core/economy';
import { Accounts } from './accounts';

function storage(): SqlStorage {
  const db = new DatabaseSync(':memory:');
  return { exec(q: string, ...v: SQLInputValue[]) { if (/^\s*CREATE/.test(q)) { db.exec(q); return { toArray: () => [], one: () => null }; } const rows = db.prepare(q).all(...v); return { toArray: () => rows, one: () => rows[0] }; } } as unknown as SqlStorage;
}
const DAY = 86_400_000, NOON = Date.parse('2026-12-24T03:00:00Z');
let t: number, a: Accounts, db: SqlStorage;
beforeEach(() => { t = NOON; db = storage(); a = new Accounts(db, () => t); });
const join = async (via?: unknown) => (await a.join('x', via)).profile.id;
const on = (day: string, days = 60) => a.metrics.rows(dayOf(t), days).find((r) => r.day === day);

describe('sums per day', () => {
  it('count who joined and by which kind of link, and nothing made up', async () => {
    await join('invite'); await join('invite'); await join(); await join('join:evil');
    expect(on('2026-12-24')).toEqual({ day: '2026-12-24', join: 4, 'join:invite': 2, active: 4 });
  });
  it('book a return on the day of joining, once a day and only on the days that are looked at', async () => {
    const id = await join(), other = await join(); expect(other).not.toBe(id);
    t += DAY; a.profile(id); a.profile(id); t += DAY; a.profile(id); t += 5 * DAY; a.profile(id); a.profile(other);
    expect(on('2026-12-24')).toMatchObject({ join: 2, d1: 1, d7: 2 }); expect(on('2026-12-24')).not.toHaveProperty('d2');
    expect(on('2026-12-25')).toEqual({ day: '2026-12-25', active: 1 }); expect(on('2026-12-31')).toMatchObject({ active: 2 });
  });
  it('do not guess when an account from before the count was made', async () => {
    const id = await join(); db.exec('UPDATE players SET born = 0'); t += DAY; a.profile(id); expect(on('2026-12-24')).not.toHaveProperty('d1');
  });
  it('count money and videos as often as they are paid out', async () => {
    const id = await join(); a.grant(id, [{ tx: 't1', product: 'pkduel.gems120' }, { tx: 't2', product: 'pkduel.pass' }]); a.grant(id, [{ tx: 't1', product: 'pkduel.gems120' }]);
    a.refundPurchase('t1'); a.refundPurchase('t1'); a.adReward(id, 'coins', 'v1'); a.adReward(id, 'coins', 'v1');
    expect(on('2026-12-24')).toMatchObject({ payers: 1, yen: 960, 'buy:pkduel.gems120': 1, 'buy:pkduel.pass': 1, refund_yen: 160, 'ad:coins': 1 });
  });
  it('stay when an account is deleted, and hold nobody’s number', async () => {
    const id = await join(); a.erase(id); expect(on('2026-12-24')).toMatchObject({ join: 1 }); expect(JSON.stringify(a.metrics.rows(dayOf(t), 30))).not.toContain(id);
  });
  it('look back as far as asked, within reason', async () => {
    await join(); t += 40 * DAY; await join();
    expect(a.metrics.rows(dayOf(t), null).map((r) => r.day)).toEqual(['2027-02-02']); expect(a.metrics.rows(dayOf(t), '60')).toHaveLength(2); expect(a.metrics.rows(dayOf(t), 'x')).toHaveLength(1);
  });
});

describe('invitations', () => {
  const codes = (...l: string[]) => () => l.shift()!;
  it('keep their code for the host who comes back, until they run out', () => {
    expect(a.invites.open('h', codes('0042'))).toEqual({ code: '0042', left: INVITE }); t += 60_000;
    expect(a.invites.open('h', codes('9999'))).toEqual({ code: '0042', left: INVITE - 60_000 }); expect(a.invites.host('0042')).toBe('h');
    t += INVITE; expect(a.invites.host('0042')).toBeNull(); expect(a.invites.open('h', codes('9999')).code).toBe('9999');
  });
  it('never share a code, and end when used or when the host is gone', async () => {
    a.invites.open('h', codes('0042')); expect(a.invites.open('i', codes('0042', '0043')).code).toBe('0043');
    a.invites.close('0042'); expect(a.invites.host('0042')).toBeNull();
    const id = await join(); a.invites.open(id, codes('0044')); a.erase(id); expect(a.invites.host('0044')).toBeNull();
  });
});
