import { CATALOG_HEADER, CATALOG_REVISION } from '../core/catalog';
import { create } from 'zustand';
import type { ApiError, CardReply, DrawReply, Profile, FriendList, Receipt, Ranking, RoadReply } from '../core/account';
import { STARTER_CARDS, STARTERS, validSquad, type Squad } from '../core/cards';
import type { Via } from '../core/arrival';
import { ODDS_SHOWN, ROOKIE } from '../core/economy';
import { START_RATING } from '../core/rating';
import type { AdKind, Age, Pay } from '../core/shop';
import type { AuthConfig, LoginReply } from '../core/social';
import type { Credential } from './signin';

/** `idle` before the first try; `old`: this app is too old for the server */
export type Net = 'idle' | 'connecting' | 'online' | 'offline' | 'old';
interface ClubState { net: Net; profile: Profile; /** when the profile arrived, by the clock of this device */ at: number; /** something to show once */ news: Profile['news'] | null; set: (p: Partial<Omit<ClubState, 'set'>>) => void }

/** The team everybody has, also without a connection. */
export const NEWCOMER: Profile = { id: '', name: '', coins: 0, tickets: 0, pity: 0, owned: STARTER_CARDS, squad: STARTERS, rating: START_RATING, peak: START_RATING, wins: 0, losses: 0, streak: 0, seasonDuels: 0, rookie: ROOKIE.matches, piggy: 0, bought: [], goals: [], avatar: '', linked: [], cpuLeft: 0, now: 0, refillAt: 0, road: { points: 0, taken: 0 }, news: {}, gems: 0, pass: false, passTaken: 0, singles: 0, adsLeft: { coins: 0, draw: 0 }, age: '', spent: 0 };
export const useClub = create<ClubState>()((set) => ({ net: 'idle', profile: NEWCOMER, at: 0, news: null, set: (p) => set(p) }));

/** The server's time, as far as this device can tell. */
export const serverNow = (): number => { const { profile, at } = useClub.getState(); return at ? profile.now + Date.now() - at : 0; };

export interface Vault { load(key: string): Promise<unknown>; save(key: string, v: unknown): Promise<void> }
export class ClubError extends Error { constructor(readonly why: ApiError) { super(why); } }

/** Where the server is. On the web the game and the server share an address; the apps are built with VITE_SERVER. */
export const SERVER: string = (import.meta.env.VITE_SERVER as string | undefined) ?? '';
export const socketUrl = (path: string, base = SERVER): string => new URL(path, base || location.href).href.replace(/^http/, 'ws');
const TIMEOUT = 9000;

/** Account, cards and coins. The server decides; the last known state is kept on the device so that the team is there offline. */
export class Club {
  token: string | null = null;
  private pendingSquad: Squad | null = null; private sendingSquad: Promise<void> | null = null;
  private verifiedToken: string | null = null;
  private joining: Promise<boolean> | null = null;
  /** something is sold on this device: purchases are read at every sign-in, so none gets lost */
  sells = false;
  /** the kind of link that brought this visitor; said once, when the account is made */
  via: Via | null = null;
  constructor(private readonly vault: Vault, private readonly fetcher: typeof fetch = (...a) => fetch(...a)) {}

  async open(): Promise<void> {
    const [token, saved] = await Promise.all([this.vault.load('token'), this.vault.load('club')]);
    if (typeof token === 'string') this.token = token;
    const cached = saved as (Profile & { pendingSquad?: boolean }) | undefined;
    if (cached && typeof cached === 'object' && cached.owned && validSquad(cached.squad, cached.owned)) {
      const {pendingSquad,...p}=cached;
      this.pendingSquad=pendingSquad===true?p.squad:null;
      useClub.getState().set({ profile: { ...NEWCOMER, ...p, news: {} } });
    }
  }

  private async call<T>(path: string, body?: object): Promise<T> {
    let res: Response;
    try { res = await this.fetcher(`${SERVER}/api/${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', [CATALOG_HEADER]: CATALOG_REVISION, ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(TIMEOUT) }); } catch { throw this.lost(); }
    let v: unknown; try { v = await res.json(); } catch { throw this.lost(); } // some other web server answered
    if (!res.ok) {
      const why=(v as {error?:ApiError}).error??'busy';
      if(why==='old'){
        // The cached team is still valid for local CPU play, but a stale
        // online session must not continue issuing catalog-dependent actions.
        this.verifiedToken=null;useClub.getState().set({net:'old'});
      }
      throw new ClubError(why);
    }
    return v as T;
  }
  private lost(): ClubError { useClub.getState().set({ net: 'offline' }); return new ClubError('offline'); }
  private saveProfile(p:Profile):Promise<void>{
    // Keep the pending marker in the same durable snapshot as the edited squad.
    return this.vault.save('club',{...p,news:{},...(this.pendingSquad?{pendingSquad:true}:{})});
  }
  private async keep(p: Profile): Promise<Profile> {
    const { news, ...rest } = p, g = useClub.getState();
    // Profile refreshes may arrive while a local edit is waiting to be sent.
    // Only preserve a valid squad on the same account (or the first guest join).
    if(this.pendingSquad&&((g.profile.id&&g.profile.id!==p.id)||!validSquad(this.pendingSquad,p.owned)))this.pendingSquad=null;
    const profile={...NEWCOMER,...rest,news:{},squad:this.pendingSquad??p.squad};
    this.verifiedToken=this.token;
    g.set({ net:'online',at:Date.now(),profile,...(news.visit||news.season?{news}:{}) });
    await this.saveProfile(profile);return p;
  }

  /** Signs in, or silently makes an account on the first visit. False = no connection. */
  connect(): Promise<boolean> { return (this.joining ??= this.enter().then(async (ok) => { if (ok && this.sells) await this.sync(); return ok&&useClub.getState().net!=='old'; }).finally(() => { this.joining = null; })); }
  private async enter(): Promise<boolean> {
    const g = useClub.getState(); if (g.net !== 'online') g.set({ net: 'connecting' });
    try {
      if (this.token) { await this.keep(await this.call<Profile>('me')); await this.flushSquad(); return true; }
      const r = await this.call<{ token: string; profile: Profile }>('join', { name: g.profile.name, ...(this.via ? { via: this.via } : {}) }); this.token = r.token;
      // Queue the token write first, then display the successful server profile
      // without waiting for the local transaction. Connect still awaits both writes.
      const tokenWrite=this.vault.save('token',r.token);
      await Promise.all([tokenWrite,this.keep(r.profile)]);await this.flushSquad();return true;
    } catch (e) {
      // The account was deleted, on this device or another: its key opens nothing any more.
      if (e instanceof ClubError && e.why === 'gone') { await this.forget(); return this.enter(); } if (!(e instanceof ClubError) || (e.why !== 'offline' && e.why !== 'old')) { console.warn('sign-in failed', e); useClub.getState().set({ net: 'offline' }); } return false; }
  }
  async draw(n: 1 | 10, key: string, pay: Pay = 'coins'): Promise<DrawReply> { const r = await this.call<DrawReply>('draw', { n, key, pay, odds: ODDS_SHOWN }); await this.keep(r.profile); return r; }
  /** One level more for a card, for coins or gems. */
  async train(card: string, pay: Pay = 'coins'): Promise<Profile> { return this.keep(await this.call<Profile>('train', { card, pay, level: useClub.getState().profile.owned[card] })); }
  /** One of today's cards. */
  async buy(card: string, pay: Pay = 'coins'): Promise<CardReply> { const r = await this.call<CardReply>('buy', { card, pay }); await this.keep(r.profile); return r; }
  /** Has the server read what was bought. False = it could not be asked; the next sign-in tries again. */
  async sync(): Promise<boolean> { if (!this.token) return false; try { await this.keep(await this.call<Profile>('sync', {})); return true; } catch { return false; } }
  /** The server books a video when AdMob tells it, which can take a moment. */
  async awaitAd(kind: AdKind, before: number, tries = 10, wait = 1500): Promise<boolean> {
    for (let i = 0; i < tries; i++) {
      await new Promise((r) => setTimeout(r, wait));
      try { if ((await this.keep(await this.call<Profile>('me'))).adsLeft[kind] < before) return true; } catch { /* asked again */ }
    }
    return false;
  }
  async setAge(band: Age): Promise<boolean> { try { await this.keep(await this.call<Profile>('age', { band })); return true; } catch { return false; } }
  async piggy(): Promise<CardReply> { const r = await this.call<CardReply>('piggy', { odds: ODDS_SHOWN }); await this.keep(r.profile); return r; }
  /** Shown at once; sent now or with the next connection. */
  async squad(s: Squad): Promise<void> {
    const g=useClub.getState(),profile={...g.profile,squad:s};
    this.pendingSquad=s;g.set({profile});await this.saveProfile(profile);
    // A fresh/reconnecting account must be confirmed before sending a cached edit.
    if(this.joining)await this.joining;
    await this.flushSquad();
  }
  /** Serialize squad writes; coalesce further changes and never paint an older reply over a newer edit. */
  private flushSquad():Promise<void>{
    if(!this.token||this.verifiedToken!==this.token||!this.pendingSquad||useClub.getState().net==='old')return Promise.resolve();
    if(this.sendingSquad)return this.sendingSquad;
    return this.sendingSquad=this.sendSquad().finally(()=>{this.sendingSquad=null;});
  }
  private async sendSquad():Promise<void>{
    const token=this.token;
    while(token&&token===this.token&&this.pendingSquad){
      const sent=this.pendingSquad;
      try{
        const p=await this.call<Profile>('squad',{squad:sent});
        if(token!==this.token)return;
        if(this.pendingSquad===sent)this.pendingSquad=null;
        await this.keep(p);
      }catch(e){
        if(token!==this.token)return;
        // An explicit rejection is authoritative only for the edit just sent.
        if(e instanceof ClubError&&e.why==='bad'){
          if(this.pendingSquad!==sent)continue;
          this.pendingSquad=null;
          try{const p=await this.call<Profile>('me');if(token===this.token){await this.keep(p);continue;}}
          catch{if(token===this.token)await this.saveProfile(useClub.getState().profile);}
        }
        return; // connection failure: preserve the pending marker for another connection
      }
    }
  }
  async rename(name: string): Promise<void> { await this.keep(await this.call<Profile>('name', { name })); }
  async cpuMatch(): Promise<void> { if (this.token) try { await this.keep(await this.call<Profile>('cpu', {})); } catch { /* the coins of one match against the CPU */ } }
  /** Free coins. False = not yet, or no connection. */
  async refill(): Promise<boolean> { const was = useClub.getState().profile.coins; try { return (await this.keep(await this.call<Profile>('refill', {}))).coins > was; } catch { return false; } }
  async road(): Promise<RoadReply> { const r = await this.call<RoadReply>('road', { odds: ODDS_SHOWN }); await this.keep(r.profile); return r; }
  friends():Promise<FriendList> { return this.call('friends'); }
  friendAction(id:string,action:string):Promise<FriendList> { return this.call('friends',{id,action}); }
  declineInvite(id:string):Promise<FriendList> { return this.call('declineInvite',{id}); }
  visibility(visible:boolean):Promise<FriendList> { return this.call('presence',{visible}); }
  weekly(): Promise<{week:number;ends:number;mine:number|null;rank:number|null;rows:{name:string;score:number}[]}> { return this.call('weekly'); }
  receipts(): Promise<Receipt[]> { return this.call<Receipt[]>('receipts'); }
  ranking(): Promise<Ranking> { return this.call<Ranking>('ranking'); }
  // ---- profile
  async setAvatar(avatar: string): Promise<void> { await this.keep(await this.call<Profile>('avatar', { avatar })); }
  /** `data`: a small square JPEG in base64, see app/photo.ts. */
  async uploadPhoto(data: string): Promise<void> { await this.keep(await this.call<Profile>('photo', { data })); }
  async report(target: string): Promise<void> { await this.keep(await this.call<Profile>('report', { target })); }
  async block(target: string): Promise<void> { await this.keep(await this.call<Profile>('block', { target })); }

  // ---- Google and Apple
  authConfig(): Promise<AuthConfig> { return this.call<AuthConfig>('config'); }
  async nonce(): Promise<string> { return (await this.call<{ nonce: string }>('nonce')).nonce; }
  /** `switching`: the player agreed to leave what is on this device. Throws `switch` when that has to be asked first. */
  async signIn(c: Credential, switching: boolean): Promise<void> {
    // What was just bought is booked before this account may be left behind.
    if (this.sells) await this.sync();
    const r = await this.call<LoginReply>('login', { ...c, switching });
    if (r.token) { this.token = r.token; this.pendingSquad = null; await this.vault.save('token', r.token); }
    await this.keep(r.profile);
    if (this.sells && r.token) await this.sync();
  }
  async signOut(): Promise<void> { await this.call('logout', {}); await this.forget(); await this.connect(); }
  async deleteAccount(): Promise<void> { await this.call('delete', { sure: true }); await this.forget(); await this.connect(); }
  /** This device has no account any more. */
  private async forget(): Promise<void> { this.token = null; this.pendingSquad = null; this.verifiedToken=null; useClub.getState().set({ profile: NEWCOMER, news: null }); await this.vault.save('token', null); await this.vault.save('club', NEWCOMER); }

  /** Moves an account to this device. */
  async adopt(token: string): Promise<boolean> {
    const was = this.token; this.token = token.trim();
    try { const p=await this.call<Profile>('me');this.pendingSquad=null;await this.keep(p);await this.vault.save('token',this.token);return true; } catch { this.token=was;return false; }
  }
}

