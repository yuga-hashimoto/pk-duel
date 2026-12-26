import { PHOTO, type Provider } from '../src/core/social';

/** Sign-ins, photos, reports and blocks in the hub's SQLite. Who may do what is decided in `Accounts`. */
export class Social {
  constructor(private readonly sql: SqlStorage, private readonly now: () => number) {
    sql.exec(`CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, player TEXT NOT NULL, at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS sessions_of ON sessions (player);
      CREATE TABLE IF NOT EXISTS identities (provider TEXT NOT NULL, sub TEXT NOT NULL, player TEXT NOT NULL, refresh TEXT NOT NULL, PRIMARY KEY (provider, sub)); CREATE INDEX IF NOT EXISTS identities_of ON identities (player);
      CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, player TEXT NOT NULL, data BLOB NOT NULL, size INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS revoked (hash TEXT PRIMARY KEY, player TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS met (a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b));
      CREATE TABLE IF NOT EXISTS tries (player TEXT PRIMARY KEY, day INTEGER NOT NULL, n INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS reports (reporter TEXT NOT NULL, target TEXT NOT NULL, at INTEGER NOT NULL, counts INTEGER NOT NULL, PRIMARY KEY (reporter, target));
      CREATE TABLE IF NOT EXISTS blocks (player TEXT NOT NULL, target TEXT NOT NULL, PRIMARY KEY (player, target));`);
  }
  private all<T extends Record<string, SqlStorageValue>>(q: string, ...v: (string | number | ArrayBuffer)[]): T[] { return this.sql.exec<T>(q, ...v).toArray(); }

  addSession(player: string, hash: string): void { this.sql.exec('INSERT INTO sessions VALUES (?,?,?)', hash, player, this.now()); }
  hasSession(player: string, hash: string): boolean { return this.all('SELECT 1 AS x FROM sessions WHERE hash = ? AND player = ?', hash, player).length > 0; }
  dropSession(player: string, hash: string): void { if (!this.hasSession(player, hash)) return; this.sql.exec('DELETE FROM sessions WHERE hash = ? AND player = ?', hash, player); this.sql.exec('INSERT OR IGNORE INTO revoked VALUES (?,?)', hash, player); }
  /** A key that did work once and was signed out. */
  wasSignedOut(player: string, hash: string): boolean { return this.all('SELECT 1 AS x FROM revoked WHERE hash = ? AND player = ?', hash, player).length > 0; }

  /** Who has played whom, for a month: only they count against somebody's name and photo. */
  meet(a: string, b: string): void { const [x, y] = a < b ? [a, b] : [b, a]; this.sql.exec('INSERT OR REPLACE INTO met VALUES (?,?,?)', x, y, this.now()); this.sql.exec('DELETE FROM met WHERE at < ?', this.now() - 30 * 86_400_000); }
  met(a: string, b: string): boolean { const [x, y] = a < b ? [a, b] : [b, a]; return this.all('SELECT 1 AS x FROM met WHERE a = ? AND b = ?', x, y).length > 0; }

  identity(provider: Provider, sub: string): string | null { return this.all<{ player: string }>('SELECT player FROM identities WHERE provider = ? AND sub = ?', provider, sub)[0]?.player ?? null; }
  providers(player: string): Provider[] { return this.all<{ provider: Provider }>('SELECT provider FROM identities WHERE player = ? ORDER BY provider', player).map((r) => r.provider); }
  link(provider: Provider, sub: string, player: string): void { this.sql.exec('INSERT INTO identities VALUES (?,?,?,?)', provider, sub, player, ''); }
  /** The key with which Apple lets the sign-in be taken back when the account is deleted. */
  keepRefresh(provider: Provider, sub: string, refresh: string): void { this.sql.exec('UPDATE identities SET refresh = ? WHERE provider = ? AND sub = ?', refresh, provider, sub); }
  refreshKeys(player: string, provider: Provider): string[] { return this.all<{ refresh: string }>('SELECT refresh FROM identities WHERE player = ? AND provider = ?', player, provider).map((r) => r.refresh).filter(Boolean); }

  /** One photo per player: the one before is gone at once. */
  putPhoto(player: string, version: string, data: Uint8Array): void { this.dropPhoto(player); this.sql.exec('INSERT INTO photos VALUES (?,?,?,?)', version, player, data.slice().buffer, data.length); }
  photo(version: string): { player: string; data: Uint8Array } | null { const r = this.all<{ player: string; data: ArrayBuffer }>('SELECT player, data FROM photos WHERE id = ?', version)[0]; return r ? { player: r.player, data: new Uint8Array(r.data) } : null; }
  /** Room left for one more. */
  fits(bytes: number): boolean { return this.all<{ n: number }>('SELECT COALESCE(SUM(size), 0) AS n FROM photos')[0]!.n + bytes <= PHOTO.totalBytes; }
  dropPhoto(player: string): void { this.sql.exec('DELETE FROM photos WHERE player = ?', player); }
  /** False when today's tries are used up. */
  countTry(player: string, day: number): boolean {
    const r = this.all<{ day: number; n: number }>('SELECT day, n FROM tries WHERE player = ?', player)[0], n = r && r.day === day ? r.n : 0;
    if (n >= PHOTO.perDay || this.all<{ n: number }>('SELECT COALESCE(SUM(n), 0) AS n FROM tries WHERE day = ?', day)[0]!.n >= PHOTO.perDayAll) return false;
    this.sql.exec('INSERT OR REPLACE INTO tries VALUES (?,?,?)', player, day, n + 1); return true;
  }

  /** `counts`: whether this reporter counts towards taking name and photo away. Returns how many do. */
  report(reporter: string, target: string, counts: boolean): number {
    this.sql.exec('INSERT OR IGNORE INTO reports VALUES (?,?,?,?)', reporter, target, this.now(), counts ? 1 : 0); this.block(reporter, target);
    return this.all<{ n: number }>('SELECT COUNT(*) AS n FROM reports WHERE target = ? AND counts = 1', target)[0]!.n;
  }
  forgive(target: string): void { this.sql.exec('DELETE FROM reports WHERE target = ?', target); }
  reported(): { target: string; n: number; last: number }[] { return this.all<{ target: string; n: number; last: number }>('SELECT target, COUNT(*) AS n, MAX(at) AS last FROM reports GROUP BY target ORDER BY last DESC LIMIT 100'); }

  block(player: string, target: string): void { this.sql.exec('INSERT OR IGNORE INTO blocks VALUES (?,?)', player, target); }
  unblock(player: string): void { this.sql.exec('DELETE FROM blocks WHERE player = ?', player); }
  /** True when either of them blocked the other. */
  blocks(a: string, b: string): boolean { return this.all('SELECT 1 AS x FROM blocks WHERE (player = ? AND target = ?) OR (player = ? AND target = ?) LIMIT 1', a, b, b, a).length > 0; }
  blockedBy(player: string): Set<string> { return new Set(this.all<{ target: string }>('SELECT target FROM blocks WHERE player = ?', player).map((r) => r.target)); }
  blockedCount(player: string): number { return this.all<{ n: number }>('SELECT COUNT(*) AS n FROM blocks WHERE player = ?', player)[0]!.n; }

  erase(player: string): void {
    this.sql.exec('DELETE FROM met WHERE a = ? OR b = ?', player, player);
    for (const t of ['sessions', 'revoked', 'identities', 'photos', 'tries']) this.sql.exec(`DELETE FROM ${t} WHERE player = ?`, player);
    this.sql.exec('DELETE FROM reports WHERE reporter = ? OR target = ?', player, player); this.sql.exec('DELETE FROM blocks WHERE player = ? OR target = ?', player, player);
  }
}
