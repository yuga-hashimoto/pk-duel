/** Links to the game, opened in the app. On the web the same arrival is read from the address at the start. */
import { Capacitor } from '@capacitor/core';
import { INVITE, readArrival, type Arrival } from '../core/arrival';
import type { Vault } from './club';
import type { GameController } from './controller';
import { useGame } from './store';

type Game = Pick<GameController, 'seek' | 'startDaily'>;

/** What a link asks for, from the home screen. */
export function follow(c: Game, a: Arrival): void {
  if (a.dare) useGame.getState().set({ dare: a.dare });
  if (a.code) void c.seek({ mode: 'friend', code: a.code }); else if (a.daily && useGame.getState().settings.tutorialDone) c.startDaily();
}

/** Only our own server's start page with a reason to come. */
export function linkArrival(link: string, server: string): Arrival | null {
  let url: URL, ours: URL; try { url = new URL(link); ours = new URL(server); } catch { return null; }
  const a = readArrival(url.search);
  return url.origin === ours.origin && url.pathname === '/' && a.via ? a : null;
}

interface Used { url: string; at: number }
export class AppLinks {
  private game: Game | null = null; private waiting: Arrival | null = null;
  private launch: string | null = null; private early: string[] = [];
  constructor(private readonly server: string, private readonly vault: Vault, private readonly club: { via: Arrival['via'] }, private readonly platform = Capacitor.getPlatform()) {}

  /** Native only: the link that started the app, and those that come while it runs. */
  async listen(): Promise<void> {
    if (this.platform === 'web') return;
    try {
      const { App } = await import('@capacitor/app');
      await App.addListener('appUrlOpen', ({ url }) => this.opened(url));
      this.launch = (await App.getLaunchUrl())?.url ?? null;
    } catch (e) { console.warn('app links', e); }
  }
  opened(url: string): void { if (this.game) void this.take(url, false); else this.early.push(url); }

  /** The game is at home for the first time: takes what has come so far, then waits for home whenever it has to. */
  async ready(c: Game, launch = this.launch): Promise<void> {
    // The system also reports the starting link as an event: once is enough.
    const later = this.early.filter((u) => u !== launch); this.early = [];
    this.game = c;
    // quit() and others still work after they name the screen, and some go on to another one at once.
    useGame.subscribe((s, p) => { if (s.screen !== p.screen && s.screen === 'title') queueMicrotask(() => this.use()); });
    if (launch) await this.take(launch, this.platform === 'android');
    for (const u of later) await this.take(u, false);
  }

  /** `again`: Android hands the old starting link over once more when the app is reopened from the recent apps. */
  private async take(url: string, again: boolean): Promise<void> {
    const a = linkArrival(url, this.server); if (!a) return;
    const saved = await this.vault.load('links').catch(() => null), used = Array.isArray(saved) ? (saved as Used[]) : [];
    const before = used.find((x) => x.url === url), now = Date.now();
    if (again && before && now - before.at > INVITE) return;
    // Several are kept: the starting link stays the same however many came after it.
    if (!again || !before) await this.vault.save('links', [{ url, at: now }, ...used.filter((x) => x.url !== url)].slice(0, 20)).catch(() => undefined);
    this.club.via = a.via; this.waiting = a; this.use(); // the latest wins
  }
  private use(): void {
    const a = this.waiting;
    if (!a || !this.game || useGame.getState().screen !== 'title') return;
    this.waiting = null; follow(this.game, a);
  }
}
