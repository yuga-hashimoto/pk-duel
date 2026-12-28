import type { Via } from '../src/core/arrival';

const DAY = 86_400_000;
/** Days after the first one at which a return is counted. */
const RETURNS = [1, 7, 30];
export interface MetricsRow { day: string; [name: string]: number | string }

/** How the game is doing, as sums per day (Japanese time). Nothing here says who it was. */
export class Metrics {
  constructor(private readonly sql: SqlStorage) {
    sql.exec('CREATE TABLE IF NOT EXISTS metrics (day INTEGER NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, name))');
  }
  add(day: number, name: string, n = 1): void { this.sql.exec('INSERT INTO metrics VALUES (?,?,?) ON CONFLICT(day,name) DO UPDATE SET n = n + excluded.n', day, name, n); }
  joined(day: number, via: Via | null): void { this.add(day, 'join'); if (via) this.add(day, `join:${via}`); }
  /** The first look of a day. Returns are booked on the day the player joined, next to `join`: d1 / join is the share that came back. `born` 0 = joined before this was counted. */
  visited(day: number, born: number): void {
    this.add(day, 'active');
    if (born && RETURNS.includes(day - born)) this.add(born, `d${day - born}`);
  }
  /** The last days, newest first; days without anybody are left out. */
  rows(today: number, days: unknown): MetricsRow[] {
    const n = Math.min(400, Math.max(1, Math.floor(Number(days)) || 30)), out = new Map<number, MetricsRow>();
    for (const r of this.sql.exec<{ day: number; name: string; n: number }>('SELECT day, name, n FROM metrics WHERE day > ? ORDER BY day DESC, name', today - n).toArray()) {
      const row = out.get(r.day) ?? { day: new Date(r.day * DAY).toISOString().slice(0, 10) }; row[r.name] = r.n; out.set(r.day, row);
    }
    return [...out.values()];
  }
}
