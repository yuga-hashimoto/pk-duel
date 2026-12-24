import type { KeeperProfile, ShooterProfile } from '../roster';
import type { Technique } from '../types';
import type { Fx } from './art';
import type { Figures } from './skills';

export type Rarity = 1 | 2 | 3 | 4 | 5;
interface Base { id: string; rarity: Rarity; figures: Figures; fx: Fx }
export interface TakerCard extends Base { kind: 'taker'; profile: ShooterProfile; signature: Technique }
export interface KeeperCard extends Base { kind: 'keeper'; profile: KeeperProfile }
export type Card = TakerCard | KeeperCard;
