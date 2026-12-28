import { INVITE } from '../src/core/arrival';

/** Open invitations. They are on disk because a host who switches to a chat app to send the link loses the line, and the hub may sleep meanwhile. */
export class Invites {
  constructor(private readonly sql: SqlStorage, private readonly now: () => number) {
    sql.exec('CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, host TEXT NOT NULL, until INTEGER NOT NULL)');
  }
  private sweep(): void { this.sql.exec('DELETE FROM invites WHERE until <= ?', this.now()); }
  /** Whose invitation this is, if it is still open. */
  host(code: string): string | null { this.sweep(); return this.sql.exec<{ host: string }>('SELECT host FROM invites WHERE code = ?', code).toArray()[0]?.host ?? null; }
  /** The invitation of this player: the one already sent if it is open, else a new one. Everybody has one at most. */
  open(host: string, fresh: () => string): { code: string; left: number } {
    this.sweep(); const t = this.now(), had = this.sql.exec<{ code: string; until: number }>('SELECT code, until FROM invites WHERE host = ?', host).toArray()[0];
    if (had) return { code: had.code, left: had.until - t };
    let code = fresh(); while (this.host(code)) code = fresh();
    this.sql.exec('INSERT INTO invites VALUES (?,?,?)', code, host, t + INVITE); return { code, left: INVITE };
  }
  close(code: string): void { this.sql.exec('DELETE FROM invites WHERE code = ?', code); }
  forget(host: string): void { this.sql.exec('DELETE FROM invites WHERE host = ?', host); }
}
