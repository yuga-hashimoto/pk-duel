import { cleanName, type DrawReply, type Profile, type Ranking } from '../src/core/account';
import { membersOf, STARTER_CARDS, STARTERS, validSquad, type Owned, type Squad } from '../src/core/cards';
import type { MatchReport } from '../src/core/duel/room';
import { other, type PlayerInfo, type Reward, type Seat } from '../src/core/duel/protocol';
import { advanceGoals, dayOf, draw, goalsOf, PRICE, REWARD, seasonEnd, seasonOf, START, weekOf, type DailyGoal, type GoalKind } from '../src/core/economy';
import { change, newSeason, START_RATING, tierOf } from '../src/core/rating';

interface Row extends Record<string, SqlStorageValue> {
  id: string; secret: string; name: string; coins: number; tickets: number; pity: number; owned: string; squad: string; rating: number; peak: number; season: string; season_duels: number;
  wins: number; losses: number; streak: number; duels: number; day: number; goals: string; cpu: number; key: string; reply: string;
}
export const random = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
export const hex = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const hash = async (s: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Accounts in SQLite. Every method that changes something is synchronous, so two requests can never interleave inside it. */
export class Accounts {
  constructor(private readonly sql: SqlStorage, private readonly now: () => number = Date.now) {
    sql.exec(`CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, secret TEXT NOT NULL, name TEXT NOT NULL, coins INTEGER NOT NULL, tickets INTEGER NOT NULL, pity INTEGER NOT NULL, owned TEXT NOT NULL, squad TEXT NOT NULL,
      rating INTEGER NOT NULL, peak INTEGER NOT NULL, season TEXT NOT NULL, season_duels INTEGER NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL, streak INTEGER NOT NULL, duels INTEGER NOT NULL, day INTEGER NOT NULL, goals TEXT NOT NULL, cpu INTEGER NOT NULL, key TEXT NOT NULL, reply TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS by_season ON players (season, rating); CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, at INTEGER NOT NULL, result TEXT NOT NULL);`);
  }

  async join(name: unknown): Promise<{ token: string; profile: Profile }> {
    const id = hex(8), secret = hex(24), h = await hash(secret), t = this.now(), called = cleanName(name) ?? `PLAYER ${1000 + Math.floor(random() * 9000)}`;
    // `day` is yesterday, so that the first look at the profile counts as today's visit.
    const row: Partial<Row> = { id, secret: h, name: called, coins: START.coins, tickets: START.tickets, pity: 0, owned: JSON.stringify(STARTER_CARDS), squad: JSON.stringify(STARTERS), rating: START_RATING, peak: START_RATING, season: seasonOf(t), season_duels: 0, wins: 0, losses: 0, streak: 0, duels: 0, day: dayOf(t) - 1, goals: '[]', cpu: 0, key: '', reply: '' }, k = Object.keys(row);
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
      if (row.season_duels > 0) { const tier = tierOf(row.rating); news.season = { id: row.season, tier: tier.id, prize: tier.prize }; up.coins = row.coins + tier.prize; }
      up.rating = newSeason(row.rating); up.peak = up.rating; up.season = season; up.season_duels = 0;
    }
    if (row.day !== day) { news.visit = REWARD.visit; up.coins = (up.coins ?? row.coins) + REWARD.visit; up.day = day; up.goals = JSON.stringify(goalsOf(day)); up.cpu = 0; }
    if (Object.keys(up).length) this.set(id, up);
    return { row: { ...row, ...up } as Row, news };
  }
  profile(id: string): Profile | null {
    const f = this.fresh(id); if (!f) return null; const { row: r, news } = f;
    return { id: r.id, name: r.name, coins: r.coins, tickets: r.tickets, pity: r.pity, owned: JSON.parse(r.owned) as Owned, squad: JSON.parse(r.squad) as Squad, rating: r.rating, peak: r.peak, wins: r.wins, losses: r.losses, streak: r.streak, seasonDuels: r.season_duels, goals: JSON.parse(r.goals) as DailyGoal[], cpuLeft: Math.max(0, REWARD.cpuMatches - r.cpu), now: this.now(), news };
  }

  /** `key` names the wish: asking again with the same key repeats the answer and costs nothing. */
  draw(id: string, n: unknown, key: unknown): DrawReply | 'coins' | 'bad' {
    if ((n !== 1 && n !== 10) || typeof key !== 'string' || key.length < 8 || key.length > 64) return 'bad';
    const { row } = this.fresh(id)!;
    if (row.key === key) return { cards: JSON.parse(row.reply) as DrawReply['cards'], profile: this.profile(id)! };
    const free = n === 10 && row.tickets > 0, price = free ? 0 : n === 10 ? PRICE.ten : PRICE.one; if (row.coins < price) return 'coins';
    const r = draw({ pity: row.pity, owned: JSON.parse(row.owned) as Owned }, n, weekOf(this.now()), random), g = advanceGoals(JSON.parse(row.goals) as DailyGoal[], { draws: 1 });
    this.set(id, { coins: row.coins - price + r.coins + g.coins, tickets: row.tickets - (free ? 1 : 0), pity: r.pity, owned: JSON.stringify(r.owned), goals: JSON.stringify(g.goals), key, reply: JSON.stringify(r.cards) });
    return { cards: r.cards, profile: this.profile(id)! };
  }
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

  /** Books a finished match once, however often it is reported. */
  settle(match: string, players: readonly [PlayerInfo, PlayerInfo], report: MatchReport, o: { cpu: Seat | null; friendly: boolean }): [Reward | null, Reward | null] {
    const known = this.sql.exec<{ result: string }>('SELECT result FROM matches WHERE id = ?', match).toArray()[0]; if (known) return JSON.parse(known.result) as [Reward | null, Reward | null];
    const out: [Reward | null, Reward | null] = [null, null];
    if (!o.friendly) for (const s of [0, 1] as const) {
      if (s === o.cpu) continue;
      const f = this.fresh(players[s].id); if (!f) continue; const { row } = f, won = report.winner === s, mine = report.tally[s], cpu = o.cpu !== null;
      const done: Partial<Record<GoalKind, number>> = { duels: report.kicks > 0 || won ? 1 : 0, wins: won ? 1 : 0, goals: mine.goals, saves: mine.saves, signature: mine.signature }, g = advanceGoals(JSON.parse(row.goals) as DailyGoal[], done);
      // Whoever walks out gets nothing.
      const left = !won && report.reason === 'left', pay = left ? 0 : Math.round((won ? REWARD.win : REWARD.loss) * (cpu ? REWARD.cpuShare : 1)), coins = pay + g.coins, delta = change(row.rating, players[other(s)].rating, won, row.duels, cpu), rating = row.rating + delta;
      this.set(row.id, { coins: row.coins + coins, rating, peak: Math.max(row.peak, rating), wins: row.wins + (won ? 1 : 0), losses: row.losses + (won ? 0 : 1), streak: won ? Math.max(0, row.streak) + 1 : 0, duels: row.duels + 1, season_duels: row.season_duels + 1, goals: JSON.stringify(g.goals) });
      out[s] = { coins, rating, delta };
    }
    const t = this.now(); this.sql.exec('INSERT INTO matches VALUES (?,?,?)', match, t, JSON.stringify(out)); this.sql.exec('DELETE FROM matches WHERE at < ?', t - 7 * 86_400_000);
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
