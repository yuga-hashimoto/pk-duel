import type { KeeperSkill, ShooterSkill } from '../cards/skills';
import { RUN_UPS } from '../kick';
import { KEEPERS, SHOOTERS, type KeeperProfile, type ShooterProfile } from '../roster';
import { idleInput, KickSim, type Input } from '../session';
import type { Habits } from '../stats';
import type { Foot, Role, RunUp, Shot, Vec2 } from '../types';
import type { PkWorld } from '../world';
import { BODY, cpuConfig, DUEL, paceAt, Timeline } from './timeline';

/** Everything a player can do during a kick, as it travels over the network. */
export type Move = { k: 'shot'; shot: Shot } | { k: 'dive'; x: number; y: number } | { k: 'feint'; dir: -1 | 1 } | { k: 'look'; dir: -1 | 1 };
export interface Stamped { step: number; move: Move }
export interface DuelSetup {
  seed: number; pressure: number; foot: Foot; runUp: RunUp; skill: { shooter: ShooterSkill; keeper: KeeperSkill }; habits: Habits;
  /** which side is driven by the CPU; its choices are part of the simulation */
  cpu: Role | null;
  /** 0..1 how good the CPU is */
  level?: number;
  /** CPU personalities */
  shooter?: ShooterProfile; keeper?: KeeperProfile;
}

export const ROLE_OF: Readonly<Record<Move['k'], Role>> = { shot: 'shooter', look: 'shooter', dive: 'keeper', feint: 'keeper' };

/**
 * One kick between two players that may hear of each other's moves late.
 * A move that belongs to the past replays the kick from its first step, so the order of arrival never matters.
 */
export class DuelKick {
  sim: KickSim;
  readonly line: Timeline;
  step = 0;
  /** counts the replays, so that the picture can blend over the correction */
  corrections = 0;
  private readonly moves: Stamped[] = [];

  /** `idle`: both stand and wait; the kick itself is a new object once the server has set the start */
  constructor(private readonly world: PkWorld, readonly setup: DuelSetup, private readonly idle = false) {
    this.sim = this.make();
    this.line = new Timeline(this.sim.t);
  }

  private make(): KickSim {
    const { seed, pressure, foot, runUp, skill, habits, cpu, level = 0.5, shooter = SHOOTERS[0]!, keeper = KEEPERS[0]! } = this.setup;
    const sim = new KickSim({ world: this.world, cfg: cpu === null ? DUEL : cpuConfig(level), seed, habits, pressure, shooter, keeper, human: cpu === null ? 'both' : cpu === 'keeper' ? 'shooter' : 'keeper', playerFoot: foot, runUp, hold: true,
      skill: { shooter: skill.shooter, keeper: { ...skill.keeper, load: skill.keeper.load + BODY.load, spring: skill.keeper.spring * BODY.spring } } });
    if (!this.idle) sim.begin();
    return sim;
  }

  /** Records a move. Returns true when the past had to be replayed. */
  add(m: Stamped): boolean {
    this.moves.push(m); this.moves.sort((a, b) => a.step - b.step || a.move.k.localeCompare(b.move.k));
    if (m.step >= this.step) return false;
    const now = this.step; this.world.reset(); this.sim = this.make(); this.step = 0; this.corrections++;
    this.advance(now);
    return true;
  }

  advance(to: number, each?: (sim: KickSim) => void, before?: (sim: KickSim) => void): void {
    while (this.step < to) { before?.(this.sim); this.sim.rate = this.idle ? 1 : paceAt(this.sim.t); this.sim.step(this.inputAt(this.step)); this.step++; each?.(this.sim); }
  }
  /** The list the server settled on replaces what was heard on the way. */
  settle(moves: readonly Stamped[]): boolean {
    if (JSON.stringify(moves) === JSON.stringify(this.moves)) return false;
    const now = this.step; this.moves.splice(0, this.moves.length, ...moves); this.world.reset(); this.sim = this.make(); this.step = 0; this.corrections++; this.advance(now);
    return true;
  }
  get log(): readonly Stamped[] { return this.moves; }
  /** Runs to the verdict. */
  finish(each?: (sim: KickSim) => void, limit = 1600): void { for (let i = 0; !this.sim.result && i < limit; i++) this.advance(this.step + 1, each); }

  private inputAt(step: number): Input {
    const out = idleInput(); let dive: Vec2 | null = null;
    for (const { step: s, move: m } of this.moves) {
      if (s !== step) continue;
      if (m.k === 'shot') out.shot ??= m.shot; else if (m.k === 'dive') dive ??= { x: m.x, y: m.y }; else if (m.k === 'feint') out.feint = m.dir; else out.look = m.dir;
    }
    out.dive = dive;
    return out;
  }
}
export const startOf = (runUp: RunUp): number => -RUN_UPS[runUp].duration;
