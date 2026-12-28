/** Links that bring the next player: a daily dare or a friend's room code. Pure, shared with the server's link preview. */
export type Invite={kind:'dare';day:number;score:number}|{kind:'join';code:string};
/** Only chooses the language of the link preview. */
export type LinkLang='ja'|'en';
export const linkLang=(lang:string):LinkLang=>lang==='ja'?'ja':'en';

/** Anything that is not exactly in form is ignored. */
export function parseInvite(search:string):Invite|null{
  const q=new URLSearchParams(search),dare=/^(0|[1-9]\d{0,5})-([0-5])$/.exec(q.get('d')??''),code=q.get('join')??'';
  if(dare)return {kind:'dare',day:Number(dare[1]),score:Number(dare[2])};
  return /^\d{4}$/.test(code)?{kind:'join',code}:null;
}
export const inviteQuery=(invite:Invite,lang:LinkLang):string=>
  `?${invite.kind==='dare'?`d=${invite.day}-${invite.score}`:`join=${invite.code}`}&l=${lang}`;

/** The address links start with: where the web game is open, or the app's server. null: share no link. */
export function linkBase(native:boolean,server:string,at:{origin:string;pathname:string}):string|null{
  if(!native)return at.origin+at.pathname;
  return server?server.replace(/\/*$/,'/'):null;
}

/** The address without the invitation, every other query word left exactly as it was. */
export function stripInvite(at:{pathname:string;search:string;hash:string}):string{
  const rest=at.search.slice(1).split('&').filter(p=>p&&!/^(d|join|l)(=|$)/.test(p)).join('&');
  return at.pathname+(rest?`?${rest}`:'')+at.hash;
}
