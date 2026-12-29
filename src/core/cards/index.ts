import { flairOf } from '../motion/forms';
import { clubOf, KEEPERS, SHOOTERS, type KeeperProfile, type Kit, type ShooterProfile } from '../roster';
import { GOALIES as FIRST_GOALIES } from './keepers';
import { GOALIES_MORE } from './more/keepers';
import { TAKERS_1 } from './more/takers1';
import { TAKERS_2 } from './more/takers2';
import { TAKERS_3 } from './more/takers3';
import { TAKERS_4 } from './more/takers4';
import { TAKERS_5 } from './more/takers5';
import { atLevel, keeperSkill, overall, shooterSkill, type Figures, type KeeperSkill, type ShooterSkill } from './skills';
import { TAKERS as FIRST_TAKERS } from './takers';
import type { Card, KeeperCard, Rarity, TakerCard } from './types';
import { WOMEN_KEEPERS, WOMEN_TAKERS } from './women';
import {DIVING_HEADER_TAKER} from './divingHeader';

export * from './types';
export { atLevel, KEEPER_FIGURES, MAX_FIGURE, MAX_LEVEL, overall, PER_LEVEL, TAKER_FIGURES } from './skills';
/** New cards only ever go to the end: today's cards and the featured one are found by position. */
const ORIGINAL_TAKERS:readonly TakerCard[] = [...FIRST_TAKERS,...TAKERS_1,...TAKERS_2,...TAKERS_3,...TAKERS_4,...TAKERS_5];
const ORIGINAL_KEEPERS:readonly KeeperCard[] = [...FIRST_GOALIES,...GOALIES_MORE];
export const TAKERS: readonly TakerCard[] = [...ORIGINAL_TAKERS,...WOMEN_TAKERS,DIVING_HEADER_TAKER];
export const GOALIES: readonly KeeperCard[] = [...ORIGINAL_KEEPERS,...WOMEN_KEEPERS];
export const CARDS: readonly Card[] = [...ORIGINAL_TAKERS,...ORIGINAL_KEEPERS,...WOMEN_TAKERS,...WOMEN_KEEPERS,DIVING_HEADER_TAKER];

const BY_ID = new Map(CARDS.map((c) => [c.id, c]));
export const cardOf = (id: string): Card | undefined => BY_ID.get(id);
export const ofRarity = (r: Rarity): readonly Card[] => CARDS.filter((c) => c.rarity === r);

/** One keeper and five takers in the order in which they kick. */
export interface Squad { readonly keeper: string; readonly takers: readonly string[] }
export const TAKERS_IN_SQUAD = 5;
export const STARTERS: Squad = { keeper: 'mizuno', takers: ['draven', 'sato', 'han', 'pochi', 'manabu'] };
export const membersOf = (s: Squad): readonly string[] => [s.keeper, ...s.takers];
/** Levels of the cards somebody owns; missing = not owned. */
export type Owned = Readonly<Record<string, number>>;
export const STARTER_CARDS: Owned = Object.fromEntries(membersOf(STARTERS).map((id) => [id, 1]));

/** A squad is playable when it holds five different takers and a keeper that all belong to the owner. */
export function validSquad(v: unknown, owned: Owned): v is Squad {
  const s = v as Squad;
  if (!s || typeof s !== 'object' || typeof s.keeper !== 'string' || !Array.isArray(s.takers) || s.takers.length !== TAKERS_IN_SQUAD || new Set(s.takers).size !== TAKERS_IN_SQUAD) return false;
  return Object.hasOwn(owned, s.keeper) && cardOf(s.keeper)?.kind === 'keeper' && s.takers.every((id) => typeof id === 'string' && Object.hasOwn(owned, id) && cardOf(id)?.kind === 'taker');
}

export const figuresOf = (c: Card, level: number): Figures => atLevel(c.figures, level);
export const strengthOf = (c: Card, level: number): number => overall(figuresOf(c, level));
export const squadStrength = (s: Squad, owned: Owned): number => Math.round(membersOf(s).reduce((sum, id) => sum + strengthOf(cardOf(id)!, owned[id] ?? 1), 0) / 6);
export const takerSkill = (c: TakerCard, level: number): ShooterSkill => shooterSkill(figuresOf(c, level), { signature: c.signature, form: c.profile.form, flair: flairOf(c.id), height: c.profile.height, bounce: c.profile.bounce, celebration: c.profile.celebration });
/** A keeper's size is part of the look; for a person playing it counts for less than the figure `reach`. */
export const goalieSkill = (c: KeeperCard, level: number): KeeperSkill => keeperSkill(figuresOf(c, level), { height: 1.03 + (c.profile.height - 1.03) * 0.5, stance: c.profile.stance, celebration: c.profile.celebration });

export const takerProfile = (id: string): ShooterProfile => { const c = cardOf(id); return c?.kind === 'taker' ? c.profile : SHOOTERS[0]!; };
export const goalieProfile = (id: string): KeeperProfile => { const c = cardOf(id); return c?.kind === 'keeper' ? c.profile : KEEPERS[0]!; };
export const kitOf = (c: Card): Kit => c.profile.art?.kit ?? (c.kind === 'keeper' ? clubOf(c.profile.club).keeper : clubOf(c.profile.club).outfield);
