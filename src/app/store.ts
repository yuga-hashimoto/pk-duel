import { create } from 'zustand';
import type { ReasonCode } from '../core/session';
import type { Difficulty, GameMode, KickRecord, Outcome, Role, RunUp, Technique } from '../core/types';
import type { Key, Lang } from '../i18n';
import { DEFAULTS, type Settings } from '../storage/db';

export type Screen = 'boot' | 'title' | 'setup' | 'practice' | 'play' | 'result' | 'stats' | 'settings' | 'error';
export interface Hud {
  mode: GameMode; role: Role; difficulty: Difficulty; opponent: string;
  /** kicks so far: true = good for that side */
  you: readonly boolean[]; cpu: readonly boolean[]; kick: number; total: number;
  hint: Key | null; stake: Key | null; intro: boolean;
  outcome: Outcome | null; success: boolean; reason: ReasonCode | null; speed: number | null; reaction: number | null; timing: number | null;
  replay: boolean; notice: Key | null;
  tutorial: { step: number; done: boolean; watch: boolean } | null;
  /** the kick can still be chosen */
  choosing: boolean; technique: Technique; runUp: RunUp;
  /** keys or a gamepad are used: kicks are picked from the list instead of being flicked */
  keys: boolean;
  /** the player in goal may fake a step */
  canFeint: boolean;
  /** first meeting with this opponent: show the card */
  card: boolean;
}
export interface MatchResult { mode: GameMode; won: boolean | null; kicks: readonly KickRecord[]; you: readonly boolean[]; cpu: readonly boolean[] }

export const emptyHud: Hud = { mode: 'shooter', role: 'shooter', difficulty: 'amateur', opponent: '', you: [], cpu: [], kick: 1, total: 10, hint: null, stake: null, intro: false, outcome: null, success: false, reason: null, speed: null, reaction: null, timing: null, replay: false, notice: null, tutorial: null, choosing: false, technique: 'inside', runUp: 'normal', keys: false, canFeint: false, card: false };

interface State {
  screen: Screen; paused: boolean; lang: Lang; settings: Settings; persistent: boolean; setupMode: 'shootout' | 'shooter' | 'keeper'; opponent: string | null; hud: Hud; result: MatchResult | null; records: readonly KickRecord[]; canInstall: boolean;
  set: (p: Partial<Omit<State, 'set' | 'patchHud'>>) => void;
  patchHud: (p: Partial<Hud>) => void;
}
export const useGame = create<State>()((set) => ({
  screen: 'boot', paused: false, lang: 'ja', settings: DEFAULTS, persistent: true, setupMode: 'shootout', opponent: null, hud: emptyHud, result: null, records: [], canInstall: false,
  set: (p) => set(p), patchHud: (p) => set((s) => ({ hud: { ...s.hud, ...p } })),
}));
