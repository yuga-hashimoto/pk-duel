import { cleanName, type CardReply, type DrawReply, type Profile, type Ranking, type RoadReply } from '../src/core/account';
import { cardOf, membersOf, STARTER_CARDS, STARTERS, validSquad, type Owned, type Rarity, type Squad } from '../src/core/cards';
import type { MatchReport } from '../src/core/duel/room';
import { other, type PlayerInfo, type Reward, type Seat } from '../src/core/duel/protocol';
import { advanceGoals, cardDue, dayOf, draw, gain, goalsOf, PIGGY, POINTS, PRICE, REFILL, REWARD, ROAD, rookieCoins, rookieLeft, seasonEnd, shelfOf, seasonOf, START, stepsAt, STREAK, streakBonus, trainPrice, weekOf, type DailyGoal, type Drawn, type GoalKind } from '../src/core/economy';
import { change, newSeason, START_RATING, tierOf } from '../src/core/rating';
import { AD, adKind, nextSeason, PASS, PASS_PRODUCT, prevSeason, productOf, type Age, type Pay } from '../src/core/shop';

interface Row extends Record<string, SqlStorageValue> {
  id: string; secret: string; name: string; coins: number; tickets: number; pity: number; owned: string; squad: string; rating: number; peak: number; season: string; season_duels: number;
  wins: number; losses: number; streak: number; duels: number; day: number; goals: string; cpu: number; key: string; reply: string; refill: number; points: number; taken: number; piggy: number; bought: string;
  gems: number; /** the last season a pass covers */ pass: string; pass_taken: number; singles: number; ads: number; ad_draws: number; age: string; spent: number; spent_month: string;
}
/** ms after which a stake whose match never came to an end goes back */
const LOST = 30 * 60_000;
/** Columns that came later, for tables that already exist. */
const LATER = { refill: 'INTEGER NOT NULL DEFAULT 0', points: 'INTEGER NOT NULL DEFAULT 0', taken: 'INTEGER NOT NULL DEFAULT 0', piggy: 'INTEGER NOT NULL DEFAULT 0', bought: "TEXT NOT NULL DEFAULT ''", gems: 'INTEGER NOT NULL DEFAULT 0', pass: "TEXT NOT NULL DEFAULT ''", pass_taken: 'INTEGER NOT NULL DEFAULT 0', singles: 'INTEGER NOT NULL DEFAULT 0', ads: 'INTEGER NOT NULL DEFAULT 0', ad_draws: 'INTEGER NOT NULL DEFAULT 0', age: "TEXT NOT NULL DEFAULT ''", spent: 'INTEGER NOT NULL DEFAULT 0', spent_month: "TEXT NOT NULL DEFAULT ''" } as const;
/** A level more, a card or a draw can be paid with coins or with gems. */
const payOf = (v: unknown): Pay | null => (v === undefined || v === 'coins' ? 'coins' : v === 'gems' ? 'gems' : null);
/** Whatever a full card gives back goes to the purse that paid. */
const back = (cards: readonly Drawn[], pay: Pay): Drawn[] => cards.map((c) => (pay === 'gems' && c.coins ? { ...c, inGems: true } : c));
export const random = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
export const hex = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const hash = async (s: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Accounts in SQLite. Every method that changes something is synchronous, so two requests can never interleave inside it. */
export class Accounts {
  constructor(private readonly sql: SqlStorage, private readonly now: () => number = Date.now) {
    sql.exec(`CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, secret TEXT NOT NULL, name TEXT NOT NULL, coins INTEGER NOT NULL, tickets INTEGER NOT NULL, pity INTEGER NOT NULL, owned TEXT NOT NULL, squad TEXT NOT NULL,
      rating INTEGER NOT NULL, peak INTEGER NOT NULL, season TEXT NOT NULL, season_duels INTEGER NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL, streak INTEGER NOT NULL, duels INTEGER NOT NULL, day INTEGER NOT NULL, goals TEXT NOT NULL, cpu INTEGER NOT NULL, key TEXT NOT NULL, reply TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS by_season ON players (season, rating); CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, at INTEGER NOT NULL, result TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS stakes (game TEXT NOT NULL, player TEXT NOT NULL, coins INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, player));
      CREATE TABLE IF NOT EXISTS purchases (tx TEXT PRIMARY KEY, player TEXT NOT NULL, product TEXT NOT NULL, at INTEGER NOT NULL, refunded INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS adviews (tx TEXT PRIMARY KEY, player TEXT NOT NULL, at INTEGER NOT NULL);`);
    const has = new Set(sql.exec<{ name: string }>('SELECT name FROM pragma_table_info(?)', 'players').toArray().map((c) => c.name)); for (const [k, type] of Object.entries(LATER)) if (!has.has(k)) sql.exec(`ALTER TABLE players ADD COLUMN ${k} ${type}`);
  }

  async join(name: unknown): Promise<{ token: string; profile: Profile }> {
    const id = hex(8), secret = hex(24), h = await hash(secret), t = this.now(), called = cleanName(name) ?? `PLAYER ${1000 + Math.floor(random() * 9000)}`;
    // `day` is yesterday, so that the first look at the profile counts as today's visit.
    const row: Partial<Row> = { id, secret: h, name: called, coins: START.coins, tickets: START.tickets, pity: 0, owned: JSON.stringify(STARTER_CARDS), squad: JSON.stringify(STARTERS), rating: START_RATING, peak: START_RATING, season: seasonOf(t), season_duels: 0, wins: 0, losses: 0, streak: 0, duels: 0, day: dayOf(t) - 1, goals: '[]', cpu: 0, key: '', reply: '', refill: 0, points: 0, taken: 0, piggy: 0, bought: '' }, k = Object.keys(row);
    this.sql.exec(`INSERT INTO players (${k.join(', ')}) VALUES (${k.map(() => '?').join(', ')})`, ...k.map((x) => row[x]!));
    return { token: `${id}.${secret}`, profile: this.profile(id)! };
  }
  async auth(token: unknown): Promise<string | null> {
    const m = typeof token === 'string' ? /^([0-9a-f]{16})\.([0-9a-f]{48})$/.exec(token) : null; if (!m) return null;
    const row = this.row(m[1]!); return row && row.secret === (await hash(m[2]!)) ? row.id : null;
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
      up.rating = newSeason(row.rating); up.peak = up.rating; up.season = season; up.season_duels = 0; up.points = 0; up.taken = 0; up.pass_taken = 0;
    }
    if (row.day !== day) { news.visit = REWARD.visit; up.coins = (up.coins ?? row.coins) + REWARD.visit; up.day = day; up.goals = JSON.stringify(goalsOf(day)); up.cpu = 0; up.bought = ''; up.ads = 0; up.ad_draws = 0; }
    const lost = this.sql.exec<{ game: string; coins: number }>('SELECT game, coins FROM stakes WHERE player = ? AND at < ?', id, t - LOST).toArray(); for (const s of lost) { this.sql.exec('DELETE FROM stakes WHERE game = ? AND player = ?', s.game, id); up.coins = (up.coins ?? row.coins) + s.coins; }
    if (Object.keys(up).length) this.set(id, up);
    return { row: { ...row, ...up } as Row, news };
  }
  profile(id: string): Profile | null {
    const f = this.fresh(id); if (!f) return null; const { row: r, news } = f;
    return { id: r.id, name: r.name, coins: r.coins, tickets: r.tickets, pity: r.pity, owned: JSON.parse(r.owned) as Owned, squad: JSON.parse(r.squad) as Squad, rating: r.rating, peak: r.peak, wins: r.wins, losses: r.losses, streak: r.streak, seasonDuels: r.season_duels, rookie: rookieLeft(r.duels), piggy: r.piggy, bought: r.bought.split(' ').filter(Boolean), goals: JSON.parse(r.goals) as DailyGoal[], cpuLeft: Math.max(0, REWARD.cpuMatches - r.cpu), now: this.now(), refillAt: r.refill, road: { points: r.points, taken: r.taken }, news,
      gems: r.gems, pass: r.pass >= r.season, passTaken: r.pass_taken, singles: r.singles, adsLeft: { coins: Math.max(0, AD.coins.perDay - r.ads), draw: Math.max(0, AD.draw.perDay - r.ad_draws) }, age: r.age as Age, spent: r.spent_month === r.season ? r.spent : 0 };
  }

  /** `key` names the wish: asking again with the same key repeats the answer and costs nothing. A free draw is used before anything is paid. */
  draw(id: string, n: unknown, key: unknown, pay?: unknown): DrawReply | 'coins' | 'bad' {
    const purse = payOf(pay);
    if ((n !== 1 && n !== 10) || typeof key !== 'string' || key.length < 8 || key.length > 64 || !purse) return 'bad';
    const { row } = this.fresh(id)!;
    if (row.key === key) return { cards: JSON.parse(row.reply) as DrawReply['cards'], profile: this.profile(id)! };
    const ten = n === 10 && row.tickets > 0, one = n === 1 && row.singles > 0, free = ten || one, price = free ? 0 : n === 10 ? PRICE.ten : PRICE.one; if (row[purse] < price) return 'coins';
    const r = draw({ pity: row.pity, owned: JSON.parse(row.owned) as Owned }, n, weekOf(this.now()), random), g = advanceGoals(JSON.parse(row.goals) as DailyGoal[], { draws: 1 }), from: Pay = free ? 'coins' : purse, cards = back(r.cards, from);
    this.set(id, { coins: row.coins + g.coins + (from === 'coins' ? r.coins - price : 0), gems: row.gems + (from === 'gems' ? r.coins - price : 0), tickets: row.tickets - (ten ? 1 : 0), singles: row.singles - (one ? 1 : 0), pity: r.pity, owned: JSON.stringify(r.owned), goals: JSON.stringify(g.goals), points: row.points + (g.coins / REWARD.goal) * POINTS.goal, key, reply: JSON.stringify(cards) });
    return { cards, profile: this.profile(id)! };
  }
  /** One level more for a card. `level` is the one it had when the wish was made: asking again after a lost answer costs nothing. */
  train(id: string, card: unknown, level: unknown, pay?: unknown): Profile | 'coins' | 'bad' {
    const purse = payOf(pay), { row } = this.fresh(id)!, owned = JSON.parse(row.owned) as Owned, c = typeof card === 'string' && Object.hasOwn(owned, card) ? cardOf(card) : undefined; if (!c || !purse) return 'bad';
    const has = owned[c.id]!; if (has !== level) return has - 1 === level ? this.profile(id)! : 'bad';
    const price = trainPrice(c, has); if (price === null) return 'bad'; if (row[purse] < price) return 'coins';
    this.set(id, { [purse]: row[purse] - price, owned: JSON.stringify({ ...owned, [c.id]: has + 1 }) }); return this.profile(id)!;
  }
  /** One of today's cards. It can be bought once, so a second wish for it is the first one again. */
  buy(id: string, card: unknown, pay?: unknown): CardReply | 'coins' | 'bad' {
    const purse = payOf(pay), { row } = this.fresh(id)!, item = shelfOf(dayOf(this.now())).find((x) => x.card.id === card), had = row.bought.split(' ').filter(Boolean), owned = JSON.parse(row.owned) as Owned; if (!item || !purse) return 'bad'; const { id: c } = item.card;
    if (had.includes(c)) return { card: { id: c, isNew: false, level: owned[c] ?? 1, coins: 0 }, coins: 0, profile: this.profile(id)! };
    if (row[purse] < item.price) return 'coins'; const g = gain(owned, c);
    this.set(id, { [purse]: row[purse] - item.price + g.drawn.coins, owned: JSON.stringify(g.owned), bought: [...had, c].join(' ') }); return { card: back([g.drawn], purse)[0]!, coins: 0, profile: this.profile(id)! };
  }
  /** Opens the piggy bank once it is full. */
  piggy(id: string): CardReply | 'bad' {
    const { row } = this.fresh(id)!; if (row.piggy < PIGGY.matches) return 'bad';
    const r = draw({ pity: row.pity, owned: JSON.parse(row.owned) as Owned }, 1, weekOf(this.now()), random, PIGGY.stars), coins = PIGGY.coins * PIGGY.matches;
    this.set(id, { coins: row.coins + coins + r.coins, pity: r.pity, owned: JSON.stringify(r.owned), piggy: 0 }); return { card: r.cards[0]!, coins, profile: this.profile(id)! };
  }
  /** Free coins, every few hours. False = not yet. */
  refill(id: string): boolean { const { row } = this.fresh(id)!, t = this.now(); if (row.refill > t) return false; this.set(id, { coins: row.coins + REFILL.coins, refill: t + REFILL.every }); return true; }
  /** Everything on the season's road that was reached and not taken yet, on the free track and on the pass's. */
  road(id: string): RoadReply { const { up, coins, tickets, gems, cards } = this.gifts(this.fresh(id)!.row); if (up) this.set(id, up); return { coins, tickets, gems, cards, profile: this.profile(id)! }; }
  private gifts(row: Row): { up: Partial<Row> | null; coins: number; tickets: number; gems: number; cards: Drawn[] } {
    const to = stepsAt(row.points), passTo = row.pass >= row.season ? to : 0, cards: Drawn[] = []; let coins = 0, tickets = 0, gems = 0, state = { pity: row.pity, owned: JSON.parse(row.owned) as Owned };
    const card = (stars: Rarity, pay: Pay) => { const r = draw(state, 1, weekOf(this.now()), random, stars); state = { pity: r.pity, owned: r.owned }; cards.push(...back(r.cards, pay)); if (pay === 'gems') gems += r.coins; else coins += r.coins; };
    for (const step of ROAD.slice(row.taken, to)) { coins += step.coins ?? 0; tickets += step.tickets ?? 0; if (step.card) card(step.card, 'coins'); }
    for (const stars of PASS.slice(row.pass_taken, passTo)) card(stars, 'gems');
    const moved = to > row.taken || passTo > row.pass_taken;
    return { up: moved ? { coins: row.coins + coins, gems: row.gems + gems, tickets: row.tickets + tickets, pity: state.pity, owned: JSON.stringify(state.owned), taken: Math.max(row.taken, to), pass_taken: Math.max(row.pass_taken, passTo) } : null, coins, tickets, gems, cards };
  }

  // ---- what money and videos bring
  /** Books purchases that the stores confirmed, each transaction once. Null = no such account. */
  grant(id: string, list: readonly { tx: string; product: string }[]): Profile | null {
    for (const { tx, product } of list) {
      const p = productOf(product), f = p && this.fresh(id); if (!p || !f) continue;
      if (this.sql.exec('SELECT tx FROM purchases WHERE tx = ?', tx).toArray().length) continue;
      const { row } = f, covers = p.id !== PASS_PRODUCT ? row.pass : row.pass >= row.season ? nextSeason(row.pass) : row.season;
      this.sql.exec('INSERT INTO purchases VALUES (?,?,?,?,0)', tx, id, p.id, this.now());
      this.set(id, { gems: row.gems + p.gems, pass: covers, spent: (row.spent_month === row.season ? row.spent : 0) + p.yen, spent_month: row.season });
    }
    return this.profile(id);
  }
  /** Money went back, so what it brought goes too. Heard before the purchase itself, it keeps that one from counting. */
  refundPurchase(tx: string): void {
    const known = this.sql.exec<{ player: string; product: string; refunded: number }>('SELECT player, product, refunded FROM purchases WHERE tx = ?', tx).toArray()[0];
    if (!known) { this.sql.exec('INSERT INTO purchases VALUES (?,?,?,?,1)', tx, '', '', this.now()); return; }
    if (known.refunded) return; this.sql.exec('UPDATE purchases SET refunded = 1 WHERE tx = ?', tx);
    const p = productOf(known.product), row = this.row(known.player); if (!p || !row) return;
    this.set(row.id, { gems: row.gems - p.gems, ...(p.id === PASS_PRODUCT && row.pass ? { pass: prevSeason(row.pass) } : {}) });
  }
  /** A video that AdMob says was watched to the end. */
  adReward(id: string, kind: unknown, tx: string): boolean {
    const k = adKind(kind), f = k && this.fresh(id); if (!k || !f || this.sql.exec('SELECT tx FROM adviews WHERE tx = ?', tx).toArray().length) return false;
    this.sql.exec('INSERT INTO adviews VALUES (?,?,?)', tx, id, this.now()); this.sql.exec('DELETE FROM adviews WHERE at < ?', this.now() - 7 * 86_400_000);
    const { row } = f; if ((k === 'coins' ? row.ads : row.ad_draws) >= AD[k].perDay) return false;
    this.set(id, k === 'coins' ? { coins: row.coins + AD.coins.value, ads: row.ads + 1 } : { singles: row.singles + AD.draw.value, ad_draws: row.ad_draws + 1 }); return true;
  }
  /** Once: whoever could change it at will would not have a limit. */
  setAge(id: string, band: unknown): boolean { const row = this.row(id); if (!row || row.age || (band !== 'u16' && band !== 'u18' && band !== 'adult')) return false; this.set(id, { age: band }); return true; }
  /** The account and everything in it, for good. Purchases stay on record so that they cannot count twice. */
  remove(id: string): void { this.sql.exec('DELETE FROM stakes WHERE player = ?', id); this.sql.exec('DELETE FROM adviews WHERE player = ?', id); this.sql.exec('DELETE FROM players WHERE id = ?', id); }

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
  rename(id: string, v: unknown): boolean { const n = cleanName(v); if (!n) return false; this.set(id, { name: n }); return true; }
  /** A finished match against the CPU on the device. It cannot be checked, so it pays little and only a few times a day. */
  cpuMatch(id: string): void { const { row } = this.fresh(id)!; if (row.cpu < REWARD.cpuMatches) this.set(id, { cpu: row.cpu + 1, coins: row.coins + REWARD.cpuMatch }); }

  info(id: string): PlayerInfo | null {
    const p = this.profile(id); if (!p) return null;
    return { id, name: p.name, rating: p.rating, squad: p.squad, levels: Object.fromEntries(membersOf(p.squad).map((c) => [c, p.owned[c] ?? 1])) };
  }
  /** Somebody else's team near this rating, for the CPU to play with. */
  neighbour(id: string, rating: number): PlayerInfo | null {
    const near = this.sql.exec<{ id: string }>('SELECT id FROM players WHERE id != ? AND duels > 0 ORDER BY ABS(rating - ?) LIMIT 8', id, rating).toArray();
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
    const t = this.now(); this.sql.exec('DELETE FROM stakes WHERE game = ?', match); this.sql.exec('INSERT INTO matches VALUES (?,?,?)', match, t, JSON.stringify(out)); this.sql.exec('DELETE FROM matches WHERE at < ?', t - 7 * 86_400_000);
    return out;
  }

  ranking(id: string): Ranking {
    const t = this.now(), season = seasonOf(t), me = this.fresh(id)!.row;
    const rows = this.sql.exec<Row>('SELECT * FROM players WHERE season = ? AND season_duels > 0 ORDER BY rating DESC, wins DESC, id LIMIT 100', season).toArray();
    const players = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players WHERE season = ? AND season_duels > 0', season).one().n;
    const above = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players WHERE season = ? AND season_duels > 0 AND (rating > ? OR (rating = ? AND (wins > ? OR (wins = ? AND id < ?))))', season, me.rating, me.rating, me.wins, me.wins, id).one().n;
    return { season, ends: seasonEnd(t), players, mine: me.season_duels > 0 ? above + 1 : null, rows: rows.map((r, i) => { const s = JSON.parse(r.squad) as Squad; return { rank: i + 1, name: r.name, rating: r.rating, keeper: s.keeper, ace: s.takers[0]!, wins: r.wins, me: r.id === id }; }) };
  }
}
