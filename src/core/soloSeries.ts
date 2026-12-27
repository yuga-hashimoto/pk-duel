import type {Difficulty,Role,KickRecord} from './types';
import {cardOf} from './cards';
export const SOLO_LENGTHS=[3,5,10] as const;
export type SoloLength=typeof SOLO_LENGTHS[number];

/** Old saves, other match formats and invalid values keep the original ten-kick series. */
export const soloLength=(value:unknown):SoloLength=>value===3||value===5||value===10?value:10;
export const soloSeriesGood=(kicks:readonly boolean[]):boolean=>kicks.length>0&&kicks.filter(Boolean).length>=Math.ceil(kicks.length/2);


interface SoloSwitchSource {mode:'shootout'|Role;difficulty:Difficulty;soloLength?:SoloLength;opponent?:string|null;daily?:number;cup?:number;survival?:boolean;suddenOnly?:boolean}
export interface SoloSwitchConfig {mode:Role;difficulty:Difficulty;opponent:null;soloLength:SoloLength}
/** A new unranked series in the other role; never reuse a role-specific rival or special challenge rules. */
export function switchSoloConfig(cfg:SoloSwitchSource):SoloSwitchConfig|null {
  if(cfg.mode==='shootout'||cfg.daily!==undefined||cfg.cup!==undefined||cfg.survival||cfg.suddenOnly)return null;
  return {mode:cfg.mode==='shooter'?'keeper':'shooter',difficulty:cfg.difficulty,opponent:null,soloLength:soloLength(cfg.soloLength)};
}

export interface SoloRematch {opponents:readonly string[];previous:number}
type RematchKick=Pick<KickRecord,'role'|'mode'|'difficulty'|'opponentId'|'success'>;
/** Repeat the actual opponent order of a completed normal series, with fresh kicks.
 * Never let special challenges, incomplete series, or newly ineligible cards inherit this lineup. */
export function soloRematch(cfg:SoloSwitchSource,kicks:readonly RematchKick[],own:readonly string[]):SoloRematch|null{
  if(!switchSoloConfig(cfg)||kicks.length!==soloLength(cfg.soloLength))return null;
  const inTeam=new Set(own),kind=cfg.mode==='shooter'?'keeper':'taker';
  if(kicks.some(k=>k.role!==cfg.mode||k.mode!==cfg.mode||k.difficulty!==cfg.difficulty||typeof k.success!=='boolean'
    ||inTeam.has(k.opponentId)||cardOf(k.opponentId)?.kind!==kind||(cfg.opponent!=null&&cfg.opponent!==k.opponentId)))return null;
  return {opponents:kicks.map(k=>k.opponentId),previous:kicks.filter(k=>k.success).length};
}
