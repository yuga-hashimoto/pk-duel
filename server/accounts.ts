import { cleanName, type CardReply, type DrawReply, type Profile, type Ranking, type RoadReply } from '../src/core/account';
import { cardOf, membersOf, STARTER_CARDS, STARTERS, validSquad, type Owned, type Squad } from '../src/core/cards';
import type { MatchReport } from '../src/core/duel/room';
import { other, type PlayerInfo, type Reward, type Seat } from '../src/core/duel/protocol';
import { advanceGoals, cardDue, dayOf, draw, gain, goalsOf, PIGGY, POINTS, PRICE, REFILL, REWARD, ROAD, rookieCoins, rookieLeft, seasonEnd, shelfOf, seasonOf, START, stepsAt, STREAK, streakBonus, trainPrice, weekOf, type DailyGoal, type Drawn, type GoalKind } from '../src/core/economy';
import { change, newSeason, START_RATING, tierOf } from '../src/core/rating';
import { avatarCard, jpegSize, PHOTO, type Provider } from '../src/core/social';
import { Social } from './social';

interface Row extends Record<string, SqlStorageValue> {
  id: string; secret: string; name: string; coins: number; tickets: number; pity: number; owned: string; squad: string; rating: number; peak: number; season: string; season_duels: number;
  wins: number; losses: number; streak: number; duels: number; day: number; goals: string; cpu: number; key: string; reply: string; refill: number; points: number; taken: number; piggy: number; bought: string; avatar: string; /** 1 = reported so often that name and photo are fixed */ flagged: number;
}
/** ms after which a stake whose match never came to an end goes back */
const LOST = 30 * 60_000;
/** Columns that came later, for tables that already exist. */
const LATER = { refill: 'INTEGER NOT NULL DEFAULT 0', points: 'INTEGER NOT NULL DEFAULT 0', taken: 'INTEGER NOT NULL DEFAULT 0', piggy: 'INTEGER NOT NULL DEFAULT 0', bought: "TEXT NOT NULL DEFAULT ''", avatar: "TEXT NOT NULL DEFAULT ''", flagged: 'INTEGER NOT NULL DEFAULT 0' } as const;
const fallbackName = (): string => `PLAYER ${1000 + Math.floor(random() * 9000)}`;
/** What others see: name and picture are hidden while a player is flagged, and come back as they were. */
const shown = (r: Row): { name: string; avatar: string } => (r.flagged ? { name: `PLAYER ${1000 + (parseInt(r.id.slice(0, 8), 16) % 9000)}`, avatar: '' } : { name: r.name, avatar: r.avatar });
export const random = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
export const hex = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const hash = async (s: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Accounts in SQLite. Every method that changes something is synchronous, so two requests can never interleave inside it. */
export class Accounts {
  readonly social: Social;
  constructor(private readonly sql: SqlStorage, private readonly now: () => number = Date.now) {
    sql.exec(`CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, secret TEXT NOT NULL, name TEXT NOT NULL, coins INTEGER NOT NULL, tickets INTEGER NOT NULL, pity INTEGER NOT NULL, owned TEXT NOT NULL, squad TEXT NOT NULL,
      rating INTEGER NOT NULL, peak INTEGER NOT NULL, season TEXT NOT NULL, season_duels INTEGER NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL, streak INTEGER NOT NULL, duels INTEGER NOT NULL, day INTEGER NOT NULL, goals TEXT NOT NULL, cpu INTEGER NOT NULL, key TEXT NOT NULL, reply TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS by_season ON players (season, rating); CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, at INTEGER NOT NULL, result TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS stakes (game TEXT NOT NULL, player TEXT NOT NULL, coins INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, player));`);
    const has = new Set(sql.exec<{ name: string }>('SELECT name FROM pragma_table_info(?)', 'players').toArray().map((c) => c.name)); for (const [k, type] of Object.entries(LATER)) if (!has.has(k)) sql.exec(`ALTER TABLE players ADD COLUMN ${k} ${type}`);
    this.social = new Social(sql, now);
  }

  async join(name: unknown): Promise<{ token: string; profile: Profile }> {
    const id = hex(8), secret = hex(24), h = await hash(secret), t = this.now(), called = cleanName(name) ?? fallbackName();
    // `day` is yesterday, so that the first look at the profile counts as today's visit.
    const row: Partial<Row> = { id, secret: h, name: called, coins: START.coins, tickets: START.tickets, pity: 0, owned: JSON.stringify(STARTER_CARDS), squad: JSON.stringify(STARTERS), rating: START_RATING, peak: START_RATING, season: seasonOf(t), season_duels: 0, wins: 0, losses: 0, streak: 0, duels: 0, day: dayOf(t) - 1, goals: '[]', cpu: 0, key: '', reply: '', refill: 0, points: 0, taken: 0, piggy: 0, bought: '', avatar: '', flagged: 0 }, k = Object.keys(row);
    this.sql.exec(`INSERT INTO players (${k.join(', ')}) VALUES (${k.map(() => '?').join(', ')})`, ...k.map((x) => row[x]!));
    return { token: `${id}.${secret}`, profile: this.profile(id)! };
  }
  async auth(token: unknown): Promise<string | null> {
    const m = typeof token === 'string' ? /^([0-9a-f]{16})\.([0-9a-f]{48})$/.exec(token) : null; if (!m) return null;
    const row = this.row(m[1]!); if (!row) return null;
    const h = await hash(m[2]!); return row.secret === h || this.social.hasSession(row.id, h) ? row.id : null;
  }
  exists(id: string): boolean { return this.row(id) !== null; }
  /** Whether this key opens nothing for good: its account was deleted, or the key was signed out. */
  async gone(token: string): Promise<boolean> {
    const m = /^([0-9a-f]{16})\.([0-9a-f]{48})$/.exec(token); if (!m) return false;
    return !this.exists(m[1]!) || this.social.wasSignedOut(m[1]!, await hash(m[2]!));
  }

  // ---- signing in with Google or Apple
  /**
   * `me`: the account of the device that asks. Without one, or when the sign-in belongs to another account, a key for this device comes back.
   * `switching`: the player agreed to leave the progress of this device behind.
   */
  async signIn(provider: Provider, sub: string, me: string | null, switching: boolean): Promise<{ id: string; token?: string } | 'linked' | 'switch'> {
    const owner = this.social.identity(provider, sub);
    if (owner && owner === me) return { id: owner };
    if (owner) return me && !switching && this.atStake(me) ? 'switch' : { id: owner, token: await this.newSession(owner) };
    if (me) { if (this.social.providers(me).includes(provider)) return 'linked'; this.social.link(provider, sub, me); return { id: me }; }
    const fresh = await this.join(null), id = fresh.token.split('.')[0]!; this.social.link(provider, sub, id); return { id, token: fresh.token };
  }
  /** Something was played or won that only this device can reach. */
  private atStake(id: string): boolean {
    const r = this.row(id); if (!r || this.social.providers(id).length) return false;
    return r.duels > 0 || r.owned !== JSON.stringify(STARTER_CARDS);
  }
  private async newSession(id: string): Promise<string> { const secret = hex(24); this.social.addSession(id, await hash(secret)); return `${id}.${secret}`; }
  /** The key of one device stops working. */
  async signOut(token: string): Promise<void> { const [id, secret] = token.split('.'); if (id && secret) this.social.dropSession(id, await hash(secret)); }
  /** Everything about a player, for good. */
  erase(id: string): void { this.social.erase(id); this.sql.exec('DELETE FROM stakes WHERE player = ?', id); this.sql.exec('DELETE FROM players WHERE id = ?', id); }

  // ---- pictures, reports, blocks
  /** A card of one's own, or '' for none. Photos go through `setPhoto`. */
  setAvatar(id: string, v: unknown): boolean {
    const r = this.row(id); if (!r || r.flagged || typeof v !== 'string') return false;
    const card = avatarCard(v); if (v !== '' && !(card && Object.hasOwn(JSON.parse(r.owned) as Owned, card))) return false;
    this.social.dropPhoto(id); this.set(id, { avatar: v }); return true;
  }
  /** Counts a try before the photo is looked at, so that looking costs a bounded amount. */
  tryPhoto(id: string): boolean { const r = this.row(id); return !!r && !r.flagged && this.social.countTry(id, dayOf(this.now())); }
  /** A photo that was already judged. */
  setPhoto(id: string, data: Uint8Array): boolean {
    const r = this.row(id), size = data.length <= PHOTO.maxBytes ? jpegSize(data) : null;
    if (!r || r.flagged || !size || size.width !== size.height || size.width < 1 || size.width > PHOTO.maxSide || !this.social.fits(data.length)) return false;
    const version = hex(16); this.social.putPhoto(id, version, data); this.set(id, { avatar: `photo:${version}` }); return true;
  }
  /** A photo that may be shown. */
  photo(version: string): Uint8Array | null { const p = this.social.photo(version); return p && !this.row(p.player)?.flagged ? p.data : null; }
  /** Hides `target` from `id` at once; enough rivals who did play them hide name and photo from everybody. */
  report(id: string, target: unknown): boolean {
    if (typeof target !== 'string' || target === id || !this.exists(target)) return false;
    if (this.social.report(id, target, this.social.met(id, target) && (this.row(id)?.duels ?? 0) > 0) >= PHOTO.strikes) this.takedown(target);
    return true;
  }
  block(id: string, target: unknown): boolean { if (typeof target !== 'string' || target === id || !this.exists(target)) return false; this.social.block(id, target); return true; }
  unblock(id: string): void { this.social.unblock(id); }
  /** `remove`: the developer may also erase the photo itself. */
  takedown(id: string, remove = false): void { if (!this.exists(id)) return; if (remove) { this.social.dropPhoto(id); this.set(id, { avatar: '' }); } this.set(id, { flagged: 1 }); }
  restore(id: string): void { if (!this.exists(id)) return; this.social.forgive(id); this.set(id, { flagged: 0 }); }
  /** What the developer has to look at. */
  reports(): { id: string; name: string; avatar: string; flagged: boolean; reporters: number; last: number }[] {
    return this.social.reported().flatMap((x) => { const r = this.row(x.target); return r ? [{ id: r.id, name: r.name, avatar: r.avatar, flagged: !!r.flagged, reporters: x.n, last: x.last }] : []; });
  }
  private row(id: string): Row | null { return this.sql.exec<Row>('SELECT * FROM players WHERE id = ?', id).toArray()[0] ?? null; }
  private set(id: string, v: Partial<Row>): void { const k = Object.keys(v); this.sql.exec(`UPDATE players SET ${k.map((x) => `${x} = ?`).join(', ')} WHERE id = ?`, ...k.map((x) => v[x]!), id); }

  /** Today's and this month's changes happen when somebody is looked at. */
  private fresh(id: string): { row: Row; news: Profile['news'] } | null {
    const row = this.row(id); if (!row) return null;
    const t = this.now(), day = dayOf(t), season = seasonOf(t), news: Profile['news'] = {}, up: Partial<Row> = {};
    if (row.season !== season) {
      // Nobody loses a gift by not picking it up in time.
      const g = this.gifts(row); Object.assign(up, g.up ?? {});
      if (row.season_duels > 0) { const tier = tierOf(row.rating); news.season = { id: row.season, tier: tier.id, prize: tier.prize, left: { coins: g.coins, cards: g.cards.length + g.tickets * 10 } }; up.coins = (up.coins ?? row.coins) + tier.prize; }
      up.rating = newSeason(row.rating); up.peak = up.rating; up.season = season; up.season_duels = 0; up.points = 0; up.taken = 0;
    }
    if (row.day !== day) { news.visit = REWARD.visit; up.coins = (up.coins ?? row.coins) + REWARD.visit; up.day = day; up.goals = JSON.stringify(goalsOf(day)); up.cpu = 0; up.bought = ''; }
    const back = this.sql.exec<{ game: string; coins: number }>('SELECT game, coins FROM stakes WHERE player = ? AND at < ?', id, t - LOST).toArray(); for (const s of back) { this.sql.exec('DELETE FROM stakes WHERE game = ? AND player = ?', s.game, id); up.coins = (up.coins ?? row.coins) + s.coins; }
    if (Object.keys(up).length) this.set(id, up);
    return { row: { ...row, ...up } as Row, news };
  }
  profile(id: string): Profile | null {
    const f = this.fresh(id); if (!f) return null; const { row: r, news } = f;
    const { name, avatar } = shown(r);
    return { id: r.id, name, coins: r.coins, tickets: r.tickets, pity: r.pity, owned: JSON.parse(r.owned) as Owned, squad: JSON.parse(r.squad) as Squad, rating: r.rating, peak: r.peak, wins: r.wins, losses: r.losses, streak: r.streak, seasonDuels: r.season_duels, rookie: rookieLeft(r.duels), piggy: r.piggy, bought: r.bought.split(' ').filter(Boolean), goals: JSON.parse(r.goals) as DailyGoal[], avatar, linked: this.social.providers(r.id), blocked: this.social.blockedCount(r.id), cpuLeft: Math.max(0, REWARD.cpuMatches - r.cpu), now: this.now(), refillAt: r.refill, road: { points: r.points, taken: r.taken }, news };
  }

  /** `key` names the wish: asking again with the same key repeats the answer and costs nothing. */
  draw(id: string, n: unknown, key: unknown): DrawReply | 'coins' | 'bad' {
    if ((n !== 1 && n !== 10) || typeof key !== 'string' || key.length < 8 || key.length > 64) return 'bad';
    const { row } = this.fresh(id)!;
    if (row.key === key) return { cards: JSON.parse(row.reply) as DrawReply['cards'], profile: this.profile(id)! };
    const free = n === 10 && row.tickets > 0, price = free ? 0 : n === 10 ? PRICE.ten : PRICE.one; if (row.coins < price) return 'coins';
    const r = draw({ pity: row.pity, owned: JSON.parse(row.owned) as Owned }, n, weekOf(this.now()), random), g = advanceGoals(JSON.parse(row.goals) as DailyGoal[], { draws: 1 });
    this.set(id, { coins: row.coins - price + r.coins + g.coins, tickets: row.tickets - (free ? 1 : 0), pity: r.pity, owned: JSON.stringify(r.owned), goals: JSON.stringify(g.goals), points: row.points + (g.coins / REWARD.goal) * POINTS.goal, key, reply: JSON.stringify(r.cards) });
    return { cards: r.cards, profile: this.profile(id)! };
  }
  /** One level more for a card. `level` is the one it had when the wish was made: asking again after a lost answer costs nothing. */
  train(id: string, card: unknown, level: unknown): Profile | 'coins' | 'bad' {
    const { row } = this.fresh(id)!, owned = JSON.parse(row.owned) as Owned, c = typeof card === 'string' && Object.hasOwn(owned, card) ? cardOf(card) : undefined; if (!c) return 'bad';
    const has = owned[c.id]!; if (has !== level) return has - 1 === level ? this.profile(id)! : 'bad';
    const price = trainPrice(c, has); if (price === null) return 'bad'; if (row.coins < price) return 'coins';
    this.set(id, { coins: row.coins - price, owned: JSON.stringify({ ...owned, [c.id]: has + 1 }) }); return this.profile(id)!;
  }
  /** One of today's cards. It can be bought once, so a second wish for it is the first one again. */
  buy(id: string, card: unknown): CardReply | 'coins' | 'bad' {
    const { row } = this.fresh(id)!, item = shelfOf(dayOf(this.now())).find((x) => x.card.id === card), had = row.bought.split(' ').filter(Boolean), owned = JSON.parse(row.owned) as Owned; if (!item) return 'bad'; const { id: c } = item.card;
    if (had.includes(c)) return { card: { id: c, isNew: false, level: owned[c] ?? 1, coins: 0 }, coins: 0, profile: this.profile(id)! };
    if (row.coins < item.price) return 'coins'; const g = gain(owned, c);
    this.set(id, { coins: row.coins - item.price + g.drawn.coins, owned: JSON.stringify(g.owned), bought: [...had, c].join(' ') }); return { card: g.drawn, coins: 0, profile: this.profile(id)! };
  }
  /** Opens the piggy bank once it is full. */
  piggy(id: string): CardReply | 'bad' {
    const { row } = this.fresh(id)!; if (row.piggy < PIGGY.matches) return 'bad';
    const r = draw({ pity: row.pity, owned: JSON.parse(row.owned) as Owned }, 1, weekOf(this.now()), random, PIGGY.stars), coins = PIGGY.coins * PIGGY.matches;
    this.set(id, { coins: row.coins + coins + r.coins, pity: r.pity, owned: JSON.stringify(r.owned), piggy: 0 }); return { card: r.cards[0]!, coins, profile: this.profile(id)! };
  }
  /** Free coins, every few hours. False = not yet. */
  refill(id: string): boolean { const { row } = this.fresh(id)!, t = this.now(); if (row.refill > t) return false; this.set(id, { coins: row.coins + REFILL.coins, refill: t + REFILL.every }); return true; }
  /** Everything on the season's road that was reached and not taken yet. */
  road(id: string): RoadReply { const { up, coins, tickets, cards } = this.gifts(this.fresh(id)!.row); if (up) this.set(id, up); return { coins, tickets, cards, profile: this.profile(id)! }; }
  private gifts(row: Row): { up: Partial<Row> | null; coins: number; tickets: number; cards: Drawn[] } {
    const to = stepsAt(row.points), cards: Drawn[] = []; let coins = 0, tickets = 0, state = { pity: row.pity, owned: JSON.parse(row.owned) as Owned };
    for (const step of ROAD.slice(row.taken, to)) { coins += step.coins ?? 0; tickets += step.tickets ?? 0; if (step.card) { const r = draw(state, 1, weekOf(this.now()), random, step.card); state = { pity: r.pity, owned: r.owned }; cards.push(...r.cards); coins += r.coins; } }
    return { up: to > row.taken ? { coins: row.coins + coins, tickets: row.tickets + tickets, pity: state.pity, owned: JSON.stringify(state.owned), taken: to } : null, coins, tickets, cards };
  }

  /** Puts the stakes of a match aside: all of them, or none. Returns whoever cannot pay. Rookies put nothing in; the house pays whoever beats them. */
  stake(match: string, all: readonly string[], coins: number): string[] {
    if (coins <= 0) return []; const ids = all.filter((id) => !this.rookie(id)), poor = ids.filter((id) => (this.fresh(id)?.row.coins ?? 0) < coins); if (poor.length) return poor;
    for (const id of ids) { this.set(id, { coins: this.row(id)!.coins - coins }); this.sql.exec('INSERT INTO stakes VALUES (?,?,?,?)', match, id, coins, this.now()); }
    return [];
  }
  rookie(id: string): boolean { return rookieLeft(this.row(id)?.duels ?? 0) > 0; }
  /** The match does not take place. */
  refund(match: string): void { for (const s of this.sql.exec<{ player: string; coins: number }>('SELECT player, coins FROM stakes WHERE game = ?', match).toArray()) { const r = this.row(s.player); if (r) this.set(r.id, { coins: r.coins + s.coins }); } this.sql.exec('DELETE FROM stakes WHERE game = ?', match); }

  squad(id: string, v: unknown): boolean { const r = this.row(id)!; if (!validSquad(v, JSON.parse(r.owned) as Owned)) return false; this.set(id, { squad: JSON.stringify({ keeper: v.keeper, takers: v.takers }) }); return true; }
  rename(id: string, v: unknown): boolean { const n = cleanName(v); if (!n || this.row(id)!.flagged) return false; this.set(id, { name: n }); return true; }
  /** A finished match against the CPU on the device. It cannot be checked, so it pays little and only a few times a day. */
  cpuMatch(id: string): void { const { row } = this.fresh(id)!; if (row.cpu < REWARD.cpuMatches) this.set(id, { cpu: row.cpu + 1, coins: row.coins + REWARD.cpuMatch }); }

  info(id: string): PlayerInfo | null {
    const p = this.profile(id); if (!p) return null;
    return { id, name: p.name, avatar: p.avatar, rating: p.rating, squad: p.squad, levels: Object.fromEntries(membersOf(p.squad).map((c) => [c, p.owned[c] ?? 1])) };
  }
  /** Somebody else's team near this rating, for the CPU to play with. */
  neighbour(id: string, rating: number): PlayerInfo | null {
    const near = this.sql.exec<{ id: string }>('SELECT id FROM players WHERE id != ? AND duels > 0 ORDER BY ABS(rating - ?) LIMIT 8', id, rating).toArray().filter((x) => !this.social.blocks(id, x.id));
    return near.length >= 4 ? this.info(near[Math.floor(random() * near.length)]!.id) : null;
  }

  /** Books a finished match once, however often it is reported. The stakes are already aside: the winner takes both. */
  settle(match: string, players: readonly [PlayerInfo, PlayerInfo], report: MatchReport, o: { cpu: Seat | null; friendly: boolean; stake: number }): [Reward | null, Reward | null] {
    const known = this.sql.exec<{ result: string }>('SELECT result FROM matches WHERE id = ?', match).toArray()[0]; if (known) return JSON.parse(known.result) as [Reward | null, Reward | null];
    const out: [Reward | null, Reward | null] = [null, null]; if (report.reason === 'absent') this.refund(match);
    if (!o.friendly && report.reason !== 'absent') for (const s of [0, 1] as const) {
      if (s === o.cpu) continue;
      // A stake that already went back, because the match took too long, is taken now.
      const f = this.fresh(players[s].id), paid = this.sql.exec<{ coins: number }>('SELECT coins FROM stakes WHERE game = ? AND player = ?', match, players[s].id).toArray()[0]?.coins ?? 0; if (!f) continue;
      const { row } = f, won = report.winner === s, mine = report.tally[s], played = report.kicks > 0 || won, /** walking out ends a match, but earns nothing */ stayed = played && (won || report.reason === 'score'), streak = won ? Math.max(0, row.streak) + 1 : 0, bonus = won ? streakBonus(o.stake, streak) : 0;
      const g = advanceGoals(JSON.parse(row.goals) as DailyGoal[], { duels: played ? 1 : 0, wins: won ? 1 : 0, goals: mine.goals, saves: mine.saves, signature: mine.signature } satisfies Partial<Record<GoalKind, number>>);
      const deal = won && cardDue(streak) ? draw({ pity: row.pity, owned: JSON.parse(row.owned) as Owned }, 1, weekOf(this.now()), random, STREAK.stars) : null, left = rookieLeft(row.duels), rookie = left > 0 ? { coins: stayed ? rookieCoins(mine.goals) : 0, left: left - 1 } : null;
      const net = won ? o.stake : rookie ? 0 : -o.stake, extra = bonus + g.coins + (deal?.coins ?? 0) + (rookie?.coins ?? 0);
      const delta = change(row.rating, players[other(s)].rating, won, row.duels, o.cpu !== null), rating = row.rating + delta, piggy = Math.min(PIGGY.matches, row.piggy + (stayed ? 1 : 0)), points = (played ? POINTS.match : 0) + (won ? POINTS.win : 0) + (g.coins / REWARD.goal) * POINTS.goal;
      this.set(row.id, { coins: Math.max(0, row.coins + paid + net + extra), rating, peak: Math.max(row.peak, rating), wins: row.wins + (won ? 1 : 0), losses: row.losses + (won ? 0 : 1), streak, duels: row.duels + 1, season_duels: row.season_duels + 1, goals: JSON.stringify(g.goals), points: row.points + points, piggy, ...(deal ? { pity: deal.pity, owned: JSON.stringify(deal.owned) } : {}) });
      out[s] = { coins: net + extra, rating, delta, streak, bonus, card: deal?.cards[0] ?? null, rookie, piggy };
    }
    if (report.reason !== 'absent') for (const s of [0, 1] as const) if (s !== o.cpu && this.exists(players[s].id) && this.exists(players[s === 0 ? 1 : 0].id)) this.social.meet(players[s].id, players[s === 0 ? 1 : 0].id);
    const t = this.now(); this.sql.exec('DELETE FROM stakes WHERE game = ?', match); this.sql.exec('INSERT INTO matches VALUES (?,?,?)', match, t, JSON.stringify(out)); this.sql.exec('DELETE FROM matches WHERE at < ?', t - 7 * 86_400_000);
    return out;
  }

  ranking(id: string): Ranking {
    const t = this.now(), season = seasonOf(t), me = this.fresh(id)!.row;
    const rows = this.sql.exec<Row>('SELECT * FROM players WHERE season = ? AND season_duels > 0 ORDER BY rating DESC, wins DESC, id LIMIT 100', season).toArray();
    const players = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players WHERE season = ? AND season_duels > 0', season).one().n;
    const above = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players WHERE season = ? AND season_duels > 0 AND (rating > ? OR (rating = ? AND (wins > ? OR (wins = ? AND id < ?))))', season, me.rating, me.rating, me.wins, me.wins, id).one().n;
    const hidden = this.social.blockedBy(id);
    return { season, ends: seasonEnd(t), players, mine: me.season_duels > 0 ? above + 1 : null, rows: rows.map((r, i) => { const s = JSON.parse(r.squad) as Squad, gone = hidden.has(r.id), v = shown(r); return { rank: i + 1, id: r.id, name: gone ? '—' : v.name, avatar: gone ? '' : v.avatar, rating: r.rating, keeper: s.keeper, ace: s.takers[0]!, wins: r.wins, me: r.id === id }; }) };
  }
}
