import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PHOTO, jpegSize } from '../src/core/social';
import { Accounts } from './accounts';
import { Nonces, verifyIdToken, type Jwk } from './identity';
import { judgePhoto } from './moderation';
import { network } from './network';

function storage(): SqlStorage {
  const db = new DatabaseSync(':memory:');
  return { exec(q: string, ...v: SQLInputValue[]) { if (/^\s*CREATE/.test(q)) { db.exec(q); return { toArray: () => [], one: () => null }; } const rows = db.prepare(q).all(...(v.map((x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : x)))); return { toArray: () => rows, one: () => rows[0] }; } } as unknown as SqlStorage;
}
const NOON = Date.parse('2026-12-26T03:00:00Z');
let t: number, a: Accounts, db: SqlStorage;
beforeEach(() => { t = NOON; db = storage(); a = new Accounts(db, () => t); });
const id = (token: string) => token.split('.')[0]!;
const join = async (name = 'x') => id((await a.join(name)).token);

/** The smallest thing that reads as a JPEG of this size. */
export const jpeg = (w: number, h: number, pad = 0) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x01, 0x01, 0x11, 0x00, ...new Array<number>(pad).fill(0), 0xff, 0xd9]);

describe('identity tokens', () => {
  let pair: CryptoKeyPair, other: CryptoKeyPair, jwk: Jwk;
  const b64 = (v: ArrayBuffer | Uint8Array | string) => Buffer.from(typeof v === 'string' ? v : new Uint8Array(v)).toString('base64url');
  beforeAll(async () => {
    const make = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    pair = await make(); other = await make();
    jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' } as Jwk;
  });
  const sign = async (claims: object, key = pair.privateKey, header: object = { alg: 'RS256', kid: 'k1' }) => { const body = `${b64(JSON.stringify(header))}.${b64(JSON.stringify(claims))}`; return `${body}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body)))}`; };
  const good = { iss: 'https://accounts.google.com', aud: 'web-id', sub: '1234', exp: NOON / 1000 + 600, nonce: 'n-1' };
  const check = (token: string, o: Partial<Parameters<typeof verifyIdToken>[1]> = {}) => verifyIdToken(token, { provider: 'google', audiences: ['web-id'], nonce: 'n-1', keys: async () => [jwk], now: NOON, ...o });

  it('gives the user of a genuine token', async () => {
    expect(await check(await sign(good))).toBe('1234');
    expect(await check(await sign({ ...good, iss: 'https://appleid.apple.com', aud: 'app.pkduel.game' }), { provider: 'apple', audiences: ['app.pkduel.game'] })).toBe('1234');
  });
  it('takes a nonce that the provider hashed', async () => {
    const hashed = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('n-1'))).toString('hex');
    expect(await check(await sign({ ...good, nonce: hashed }))).toBe('1234');
  });
  it('refuses everything else', async () => {
    for (const bad of [{ aud: 'someone-else' }, { iss: 'https://evil.example' }, { iss: 'https://appleid.apple.com' }, { exp: NOON / 1000 - 90 }, { nonce: 'n-2' }, { nonce: undefined }, { sub: '' }]) expect(await check(await sign({ ...good, ...bad })), JSON.stringify(bad)).toBeNull();
    expect(await check(await sign(good, other.privateKey))).toBeNull();
    expect(await check(await sign(good, pair.privateKey, { alg: 'none', kid: 'k1' }))).toBeNull();
    expect(await check(await sign(good, pair.privateKey, { alg: 'RS256', kid: 'unknown' }))).toBeNull();
    for (const junk of ['', 'a.b', 'a.b.c', 'x'.repeat(10_000)]) expect(await check(junk)).toBeNull();
    expect(await check(await sign(good), { audiences: [] })).toBeNull();
  });
  it('gives each nonce out once', () => {
    const n = new Nonces(() => t), v = n.issue(); expect(n.has(v)).toBe(true); n.spend(v); expect(n.has(v)).toBe(false); expect(n.has('made-up')).toBe(false);
    const old = n.issue(); t += 11 * 60_000; expect(n.has(old)).toBe(false);
  });
});

describe('signing in', () => {
  it('ties the account of this device to the provider, and finds it again on another', async () => {
    const me = await join(), first = await a.signIn('google', 'g-1', me, false); expect(first).toEqual({ id: me });
    expect(a.profile(me)!.linked).toEqual(['google']);
    const second = await a.signIn('google', 'g-1', null, false); if (typeof second === 'string') throw new Error(second);
    expect(second.id).toBe(me); expect(await a.auth(second.token!)).toBe(me);
  });
  it('makes an account for somebody who has none yet', async () => {
    const r = await a.signIn('apple', 'a-1', null, false); if (typeof r === 'string') throw new Error(r);
    expect(await a.auth(r.token!)).toBe(r.id); expect(a.profile(r.id)!.linked).toEqual(['apple']);
  });
  it('asks before leaving progress behind that nothing else reaches', async () => {
    const owner = await join(); await a.signIn('google', 'g-1', owner, false);
    const fresh = await join(); const straight = await a.signIn('google', 'g-1', fresh, false); expect(straight).toMatchObject({ id: owner });
    const played = await join(); db.exec('UPDATE players SET duels = 3'); expect(await a.signIn('google', 'g-1', played, false)).toBe('switch');
    expect(await a.signIn('google', 'g-1', played, true)).toMatchObject({ id: owner });
  });
  it('keeps one account of each provider per player', async () => {
    const me = await join(); await a.signIn('google', 'g-1', me, false); expect(await a.signIn('google', 'g-2', me, false)).toBe('linked');
    expect(await a.signIn('apple', 'a-1', me, false)).toEqual({ id: me }); expect(a.profile(me)!.linked).toEqual(['apple', 'google']);
  });
  it('forgets the key of a device that signs out', async () => {
    const me = await join(); await a.signIn('google', 'g-1', me, false); const r = await a.signIn('google', 'g-1', null, false); if (typeof r === 'string') throw new Error(r);
    await a.signOut(r.token!); expect(await a.auth(r.token!)).toBeNull();
    // That device may start anew; a key that never was one may not.
    expect(await a.gone(r.token!)).toBe(true); expect(await a.gone(`${me}.${'0'.repeat(48)}`)).toBe(false); expect(await a.gone(`${'0'.repeat(16)}.${'0'.repeat(48)}`)).toBe(true); expect(await a.gone('junk')).toBe(false);
  });
  it('erases everything of a player who asks', async () => {
    const { token } = await a.join('x'), me = id(token); await a.signIn('google', 'g-1', me, false); a.setPhoto(me, jpeg(256, 256)); const version = a.profile(me)!.avatar.slice(6);
    a.erase(me); expect(await a.auth(token)).toBeNull(); expect(a.profile(me)).toBeNull(); expect(a.social.photo(version)).toBeNull(); expect(a.exists(me)).toBe(false);
    const again = await a.signIn('google', 'g-1', null, false); if (typeof again === 'string') throw new Error(again); expect(again.id).not.toBe(me);
  });
});

describe('pictures', () => {
  it('are a card that is owned, or a photo', async () => {
    const me = await join(), card = Object.keys(a.profile(me)!.owned)[0]!;
    expect(a.setAvatar(me, `card:${card}`)).toBe(true); expect(a.info(me)!.avatar).toBe(`card:${card}`);
    for (const bad of ['card:ashura', 'card:nobody', 'photo:' + '0'.repeat(32), 'https://evil.example/x.png', 7]) expect(a.setAvatar(me, bad), String(bad)).toBe(false);
    expect(a.setAvatar(me, '')).toBe(true); expect(a.profile(me)!.avatar).toBe('');
  });
  it('keep one photo per player, and only small square JPEGs', async () => {
    const me = await join(); expect(a.setPhoto(me, jpeg(256, 256))).toBe(true); const one = a.profile(me)!.avatar;
    expect(one).toMatch(/^photo:[0-9a-f]{32}$/); expect([...a.photo(one.slice(6))!]).toEqual([...jpeg(256, 256)]);
    expect(a.setPhoto(me, jpeg(128, 128))).toBe(true); expect(a.social.photo(one.slice(6))).toBeNull();
    for (const bad of [jpeg(256, 200), jpeg(2000, 2000), jpeg(256, 256, PHOTO.maxBytes), new Uint8Array([0x89, 0x50, 0x4e, 0x47]), new Uint8Array(0)]) expect(a.setPhoto(me, bad)).toBe(false);
  });
  it('let through only so many tries a day', async () => {
    const me = await join(); for (let i = 0; i < PHOTO.perDay; i++) expect(a.tryPhoto(me)).toBe(true); expect(a.tryPhoto(me)).toBe(false); t += 86_400_000; expect(a.tryPhoto(me)).toBe(true);
  });
  it('stop when the whole game has asked too often, or holds too much', async () => {
    const me = await join(), other = await join(); db.exec(`INSERT INTO tries VALUES ('${other}', ${Math.floor((t + 9 * 3_600_000) / 86_400_000)}, ${PHOTO.perDayAll})`); expect(a.tryPhoto(me)).toBe(false);
    t += 86_400_000; expect(a.tryPhoto(me)).toBe(true); db.exec(`INSERT INTO photos VALUES ('big', '${other}', zeroblob(1), ${PHOTO.totalBytes})`); expect(a.setPhoto(me, jpeg(256, 256))).toBe(false);
  });
  it('read the size of a JPEG', () => { expect(jpegSize(jpeg(300, 200))).toEqual({ width: 300, height: 200 }); expect(jpegSize(new Uint8Array([0xff, 0xd8]))).toBeNull(); });
  it('are judged, and nothing gets through without a judge', async () => {
    const says = (noul: unknown) => ({ run: async () => ({ answers: { unsafe: { type: 'noul', noul } } }) });
    expect(await judgePhoto(says(0.02), 'x')).toBe('ok'); expect(await judgePhoto(says(0.9), 'x')).toBe('no');
    expect(await judgePhoto(says(undefined), 'x')).toBe('unavailable'); expect(await judgePhoto(undefined, 'x')).toBe('unavailable');
    expect(await judgePhoto({ run: async () => { throw new Error('down'); } }, 'x')).toBe('unavailable');
  });
});

describe('reports and blocks', () => {
  const played = async (name: string) => { const p = await join(name); db.exec('UPDATE players SET duels = 1'); return p; };
  it('hide the other one from whoever reports, at once', async () => {
    const me = await played('me'), them = await played('them'); a.setPhoto(them, jpeg(256, 256));
    a.report(me, them); expect(a.blocked(me, them)).toBe(true); expect(a.blocked(them, me)).toBe(true);
    db.exec('UPDATE players SET season_duels = 1');
    const seen = a.ranking(me).rows.find((r) => r.id === them)!; expect(seen.name).toBe('—'); expect(seen.avatar).toBe('');
    expect(a.ranking(them).rows.find((r) => r.id === them)!.name).toBe('them');
  });
  /** Somebody who has played against `them`. */
  const rival = async (name: string, them: string) => { const x = await played(name); a.social.meet(x, them); return x; };
  it('hide the name and photo after enough different rivals report, and give both back', async () => {
    const them = await played('rude'); a.setPhoto(them, jpeg(256, 256)); const version = a.profile(them)!.avatar.slice(6);
    const x = await rival('x', them); a.report(x, them); a.report(x, them); expect(a.info(them)!.name).toBe('rude');
    for (const n of ['y', 'z']) a.report(await rival(n, them), them);
    expect(a.info(them)!.name).toMatch(/^PLAYER \d{4}$/); expect(a.info(them)!.avatar).toBe(''); expect(a.photo(version)).toBeNull();
    expect(a.profile(them)!.name).toBe(a.info(them)!.name); expect(a.profile(them)!.avatar).toBe('');
    expect(a.tryPhoto(them)).toBe(false); expect(a.setPhoto(them, jpeg(256, 256))).toBe(false); expect(a.rename(them, 'x')).toBe(false); expect(a.setAvatar(them, '')).toBe(false);
    expect(a.reports()[0]).toMatchObject({ id: them, name: 'rude', avatar: `photo:${version}`, flagged: true });
    a.restore(them); expect(a.info(them)).toMatchObject({ name: 'rude', avatar: `photo:${version}` }); expect(a.photo(version)).not.toBeNull(); expect(a.tryPhoto(them)).toBe(true);
  });
  it('do not count strangers, nor accounts that never played', async () => {
    const them = await played('them'); for (let i = 0; i < 5; i++) a.report(await played(`s${i}`), them);
    for (let i = 0; i < 5; i++) { const n = await join(`n${i}`); a.social.meet(n, them); db.exec(`UPDATE players SET duels = 0 WHERE id = '${n}'`); a.report(n, them); }
    expect(a.info(them)!.name).toBe('them');
  });
  it('know who has played whom from the matches', async () => {
    const x = await played('x'), y = await played('y'), report = { winner: 0 as const, reason: 'score' as const, score: [4, 2] as const, kicks: 9, tally: [{ goals: 4, saves: 2, signature: 0 }, { goals: 2, saves: 1, signature: 0 }] as const };
    a.settle('m', [a.info(x)!, a.info(y)!], report, { cpu: null, friendly: true, stake: 0 });
    expect(a.social.met(x, y)).toBe(true); expect(a.social.met(y, x)).toBe(true);
  });
  it('ignore reports of oneself and of nobody', async () => {
    const me = await played('me'); expect(a.report(me, me)).toBe(false); expect(a.report(me, 'house:900')).toBe(false); expect(a.report(me, 7)).toBe(false);
  });
  it('never lend a blocked team to the CPU, until the block is lifted', async () => {
    const me = await played('me'), others: string[] = []; for (let i = 0; i < 4; i++) others.push(await played(`o${i}`));
    expect(a.neighbour(me, 1000)).not.toBeNull(); a.friendAction(me, others[0], 'block'); expect(a.neighbour(me, 1000)).toBeNull(); a.friendAction(me, others[0], 'unblock'); expect(a.neighbour(me, 1000)).not.toBeNull();
  });
  it('take everything a friendship left behind when an account is erased, and hide flagged names there too', async () => {
    const me = await played('me'), them = await played('them');
    for (const [x, y] of [[me, them], [them, me]]) db.exec(`INSERT INTO friends VALUES ('${x}','${y}','friend')`);
    a.takedown(me); expect(a.friends(them).rows[0]!.name).toMatch(/^PLAYER \d{4}$/);
    a.erase(me); expect(a.friends(them).rows).toEqual([]); expect(a.exists(me)).toBe(false);
  });
});

describe('flood control', () => {
  it('counts a whole IPv6 network as one address', () => {
    expect(network('203.0.113.7')).toBe('203.0.113.7');
    expect(network('2001:db8:1:2:aaaa::1')).toBe(network('2001:0db8:0001:0002:ffff:eeee:dddd:cccc'));
    expect(network('2001:db8::1')).toBe(network('2001:db8:0:0:9::')); expect(network('2001:db8:1:3::1')).not.toBe(network('2001:db8:1:2::1'));
  });
});
