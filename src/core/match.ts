export type Team = 'you' | 'cpu';
export interface Shootout { readonly first: Team; readonly kicks: readonly { team: Team; scored: boolean }[]; readonly suddenOnly?: true }
export const KICKS_EACH = 5;

export const createShootout = (first: Team): Shootout => ({ first, kicks: [] });
/** Genuine sudden death practice: start at zero, no invented previous kicks. */
export const createSuddenDeath = (first: Team): Shootout => ({first,kicks:[],suddenOnly:true});
const other = (t: Team): Team => (t === 'you' ? 'cpu' : 'you');
export const kicksOf = (s: Shootout, t: Team) => s.kicks.filter((k) => k.team === t).map((k) => k.scored);
export const goalsOf = (s: Shootout, t: Team) => kicksOf(s, t).filter(Boolean).length;

/** Winner as soon as it is mathematically settled (IFAB rules), otherwise null. */
export function winnerOf(s: Shootout): Team | null {
  const a = kicksOf(s, 'you').length, b = kicksOf(s, 'cpu').length, ga = goalsOf(s, 'you'), gb = goalsOf(s, 'cpu');
  if (s.suddenOnly || (a >= KICKS_EACH && b >= KICKS_EACH)) return a === b && ga !== gb ? (ga > gb ? 'you' : 'cpu') : null;
  const leftA = Math.max(0, KICKS_EACH - a), leftB = Math.max(0, KICKS_EACH - b);
  if (ga > gb + leftB) return 'you';
  if (gb > ga + leftA) return 'cpu';
  return null;
}
export const nextTeam = (s: Shootout): Team | null => (winnerOf(s) ? null : s.kicks.length % 2 === 0 ? s.first : other(s.first));
export const isSuddenDeath = (s: Shootout) => !!s.suddenOnly || s.kicks.length >= KICKS_EACH * 2;
export function recordKick(s: Shootout, scored: boolean): Shootout {
  const team = nextTeam(s);
  if (!team) throw new Error('shootout already decided');
  return { ...s, kicks: [...s.kicks, { team, scored }] };
}
/** What the next kick means: it can win, or the kicker is out if it misses. */
export function stakes(s: Shootout): 'win' | 'must' | null {
  const t = nextTeam(s);
  if (!t) return null;
  if (winnerOf(recordKick(s, true)) === t) return 'win';
  return winnerOf(recordKick(s, false)) === other(t) ? 'must' : null;
}
