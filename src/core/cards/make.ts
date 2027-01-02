/**
 * How a card is written down. Apart from the lists of cards, so that every file of players can use it without an import cycle.
 */
import type { KeeperCelebration, StanceName } from '../motion/keeperMotion';
import type { FormId } from '../motion/forms';
import type { Celebration } from '../motion/shooterMotion';
import { faced, type HairStyle, type KickMix, type Kit, type Look, type Pattern, type ShooterProfile, type Strategy, type Text } from '../roster';
import type { Foot, Technique } from '../types';
import type { Art, Finish, Fx, Gear } from './art';
import type { Figures } from './skills';
import type { KeeperCard, Rarity, TakerCard } from './types';

export const text = (ja: string, en: string): Text => ({ ja, en });
export const kit = (shirt: string, accent: string, pattern: Pattern, shorts: string, socks: string, boots: string, gloves?: string): Kit => ({ shirt, accent, pattern, shorts, socks, boots, ...(gloves ? { gloves } : {}) });
export const look = (skin: string, hair = '#17120f', style: HairStyle = 'crop', beard = 0, build = 0.5, more?: Partial<Look>): Look => ({ skin, hair, style, beard, build, ...more });
export const unit = (v: number) => Math.min(1, Math.max(0, (v - 50) / 49));

type Zones = ShooterProfile['zones'];
export const LOW: Zones = [0.42, 0.06, 0.34, 0.08, 0.03, 0.07], HIGH: Zones = [0.2, 0.06, 0.16, 0.28, 0.09, 0.21], WIDE: Zones = [0.34, 0.03, 0.27, 0.18, 0.03, 0.15];

interface TakerDef {
  id: string; r: Rarity; name: Text; no: number; foot?: Foot; cm: number; look: Look; kit: Kit; gear: readonly Gear[]; finish?: Finish; headless?: boolean; fx?: Fx;
  /** pace, accuracy, curve, tricks, timing, nerve */
  fig: Figures; sig: Technique; form: FormId; kicks: KickMix; zones?: Zones; waits?: number; duration?: number; bounce?: number; joy: Celebration;
  tag: Text; note: Text; hint: Text;
}
const ANGLE: Readonly<Record<Technique, number>> = { inside: 0.5, instep: 0.38, curl: 0.72, outside: 0.38, knuckle: 0.32, low: 0.36, panenka: 0.46 };
export function taker(d: TakerDef): TakerCard {
  const f = d.fig, art: Art = { kit: d.kit, gear: d.gear, ...(d.finish ? { finish: d.finish } : {}), ...(d.headless ? { headless: true } : {}), ...(d.fx ? { fx: d.fx } : {}) };
  return {
    kind: 'taker', id: d.id, rarity: d.r, figures: f, signature: d.sig, fx: d.fx ?? 'none',
    profile: faced({
      id: d.id, name: d.name, club: 'wonder', number: d.no, look: d.headless ? { ...d.look, features: { under: 0 } } : d.look, foot: d.foot ?? 'right', height: d.cm / 183, power: unit(f[0]), accuracy: unit(f[1]), trickery: unit(f[3]), composure: unit(f[5]),
      zones: d.zones ?? WIDE, kicks: d.kicks, form: d.form, waits: d.waits ?? 0.2, duration: d.duration ?? 2.1, angle: ANGLE[d.sig], bounce: d.bounce ?? 0.5, celebration: d.joy, tag: d.tag, note: d.note, hint: d.hint, art,
    }),
  };
}
interface KeeperDef {
  id: string; r: Rarity; name: Text; no: number; cm: number; look: Look; kit: Kit; gear: readonly Gear[]; finish?: Finish; headless?: boolean; fx?: Fx;
  /** reflexes, spring, reach, hands, tricks, nerve */
  fig: Figures; plan: Readonly<Record<Strategy, number>>; stance: StanceName; feints?: readonly [number, number, number, number]; offset?: number; study?: number; patience?: number; bias?: number; joy: KeeperCelebration;
  tag: Text; note: Text; hint: Text;
}
export function keeper(d: KeeperDef): KeeperCard {
  const f = d.fig, q = (i: number) => unit(f[i]!), art: Art = { kit: d.kit, gear: d.gear, ...(d.finish ? { finish: d.finish } : {}), ...(d.headless ? { headless: true } : {}), ...(d.fx ? { fx: d.fx } : {}) };
  return {
    kind: 'keeper', id: d.id, rarity: d.r, figures: f, fx: d.fx ?? 'none',
    profile: faced({
      id: d.id, name: d.name, club: 'wonder', number: d.no, look: d.headless ? { ...d.look, features: { under: 0 } } : d.look, height: d.cm / 183, reach: 0.97 + 0.07 * q(2), spring: 0.92 + 0.24 * q(1), trickery: q(4), strategy: d.plan, stance: d.stance, feints: d.feints ?? [1, 1, 0.7, 0.5],
      offset: d.offset ?? 0, quick: 1.2 - 0.5 * q(0), study: d.study ?? 1, patience: d.patience ?? 0.6, bias: d.bias ?? 0, celebration: d.joy, tag: d.tag, note: d.note, hint: d.hint, art,
    }),
  };
}
export const READ = { early: 0.15, read: 0.75, late: 0.1, hold: 0 }, EARLY = { early: 0.8, read: 0.2, late: 0, hold: 0 }, STAY = { early: 0.1, read: 0.35, late: 0.05, hold: 0.5 }, LATE = { early: 0, read: 0.35, late: 0.65, hold: 0 }, MIX = { early: 0.35, read: 0.5, late: 0.1, hold: 0.05 };
